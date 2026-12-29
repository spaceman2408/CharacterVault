/**
 * An encrypted stand-in for the BroadcastChannel, for when SillyTavern and the Vault are different sites.
 * The SillyTavern extension's `room.js` must stay compatible with it.
 */
type Side = 'st' | 'vault';
type Bytes = Uint8Array<ArrayBuffer>;

export interface Channel {
  onmessage: ((event: MessageEvent) => void) | null;
  postMessage: (message: unknown) => void;
  close: () => void;
}

export interface Room extends Channel {
  /** Whether the relay ever answered. */
  reached: boolean;
}

const SIDES: Side[] = ['st', 'vault'];
const CHUNK = 250_000;
const MAX_CHUNKS = 400;
const HEAD = 25;
const IV = 12;

const toHex = (bytes: Bytes) => Array.from(bytes, byte => byte.toString(16).padStart(2, '0')).join('');

async function derive(secret: string, purpose: string): Promise<Bytes> {
  const raw = Uint8Array.from(secret.match(/../g)!, pair => parseInt(pair, 16));
  const base = await crypto.subtle.importKey('raw', raw, 'HKDF', false, ['deriveBits']);
  return new Uint8Array(await crypto.subtle.deriveBits({
    name: 'HKDF', hash: 'SHA-256', salt: new Uint8Array(32), info: new TextEncoder().encode('charactervault ' + purpose),
  }, base, 256));
}

/** Shown in both apps, so a link from someone else is noticed before approving it. */
export async function pairingCode(secret: string): Promise<string> {
  const number = new DataView((await derive(secret, 'code')).buffer).getUint32(0) % 1_000_000;
  return String(number).padStart(6, '0').replace(/^(...)/, '$1 ');
}

async function pack(value: unknown): Promise<Bytes> {
  const blobs: Blob[] = [];
  const json = JSON.stringify(value, (_, item) => item instanceof Blob ? { $blob: blobs.push(item) - 1 } : item);
  const files = blobs.map(blob => ({ size: blob.size, type: blob.type, ...(blob instanceof File ? { name: blob.name } : {}) }));
  const head = new TextEncoder().encode(JSON.stringify({ json, files }));
  const length = new DataView(new ArrayBuffer(4));
  length.setUint32(0, head.length);
  return new Uint8Array(await new Blob([length.buffer, head, ...blobs]).arrayBuffer());
}

function unpack(bytes: Bytes): unknown {
  let at = 4 + new DataView(bytes.buffer).getUint32(0);
  const { json, files } = JSON.parse(new TextDecoder().decode(bytes.subarray(4, at))) as {
    json: string; files: { size: number; type: string; name?: string }[];
  };
  const blobs = files.map(({ size, type, name }) => {
    const data = bytes.subarray(at, at += size);
    return name === undefined ? new Blob([data], { type }) : new File([data], name, { type });
  });
  return JSON.parse(json, (_, item) => (item && typeof item === 'object' && blobs[item.$blob]) || item);
}

export function openRoom(vaultUrl: string, secret: string, side: Side): Room {
  const other = side === 'st' ? 'vault' : 'st';
  const keys = Promise.all([
    derive(secret, 'room').then(toHex),
    derive(secret, 'key').then(raw => crypto.subtle.importKey('raw', raw, 'AES-GCM', false, ['encrypt', 'decrypt'])),
  ]);
  const partial = new Map<string, ArrayBuffer[]>();
  let socket: WebSocket | undefined;
  let closed = false;
  let present = false;
  let retries = 0;
  let retry: number | undefined;
  let pong: number | undefined;
  let sending = Promise.resolve();
  let receiving = Promise.resolve();

  const emit = (data: unknown) => { if (!closed) room.onmessage?.({ data } as MessageEvent); };

  function setPresent(next: boolean) {
    if (present === next) return;
    present = next;
    if (!next) partial.clear();
    emit({ type: next ? 'peer' : 'pause' });
  }

  async function connect() {
    const [id] = await keys;
    if (closed) return;
    const url = new URL(`companion-room/${id}?side=${side}`, vaultUrl);
    url.protocol = url.protocol === 'https:' ? 'wss:' : 'ws:';
    url.hash = '';
    const current = socket = new WebSocket(url);
    current.binaryType = 'arraybuffer';
    current.onopen = () => { retries = 0; room.reached = true; };
    current.onmessage = ({ data }) => {
      clearTimeout(pong);
      if (data === 'pong') return;
      receiving = receiving.then(() => typeof data === 'string' ? setPresent(JSON.parse(data)[other] > 0) : receive(data))
        .catch(() => console.warn('Ignored an unreadable Companion message.'));
    };
    current.onclose = () => {
      if (socket !== current) return;
      socket = undefined;
      receiving = receiving.then(() => setPresent(false));
      if (!closed) retry = window.setTimeout(() => void connect(), Math.min(60_000, 500 * 2 ** retries++) * (0.75 + Math.random() / 2));
    };
  }

  async function receive(frame: ArrayBuffer) {
    const head = new Uint8Array(frame, 0, HEAD);
    const view = new DataView(frame);
    const total = view.getUint32(21);
    const index = view.getUint32(17);
    if (!SIDES[head[0]] || (side === 'st' && head[0] === 0) || total > MAX_CHUNKS || index >= total) throw new Error('Invalid frame.');
    const [, key] = await keys;
    const data = await crypto.subtle.decrypt(
      { name: 'AES-GCM', iv: new Uint8Array(frame, HEAD, IV), additionalData: head }, key, new Uint8Array(frame, HEAD + IV));
    const id = toHex(head.slice(1, 17));
    const parts = partial.get(id) ?? [];
    parts[index] = data;
    partial.set(id, parts);
    emit({ type: 'progress' });
    if (Object.keys(parts).length < total) return;
    partial.delete(id);
    emit(unpack(new Uint8Array(await new Blob(parts).arrayBuffer())));
  }

  async function send(message: unknown) {
    const target = socket;
    if (target?.readyState !== WebSocket.OPEN) return;
    const [, key] = await keys;
    const bytes = await pack(message);
    const id = crypto.getRandomValues(new Uint8Array(16));
    const total = Math.ceil(bytes.length / CHUNK);
    if (total > MAX_CHUNKS) throw new Error('Too large to transfer.');
    for (let index = 0; index < total; index++) {
      const head = new Uint8Array(HEAD);
      head[0] = SIDES.indexOf(side);
      head.set(id, 1);
      new DataView(head.buffer).setUint32(17, index);
      new DataView(head.buffer).setUint32(21, total);
      const iv = crypto.getRandomValues(new Uint8Array(IV));
      const body = await crypto.subtle.encrypt({ name: 'AES-GCM', iv, additionalData: head }, key, bytes.subarray(index * CHUNK, (index + 1) * CHUNK));
      const frame = new Uint8Array(HEAD + IV + body.byteLength);
      frame.set(head);
      frame.set(iv, HEAD);
      frame.set(new Uint8Array(body), HEAD + IV);
      while (target.bufferedAmount > 4 * CHUNK) await new Promise(resolve => setTimeout(resolve, 20));
      if (target.readyState !== WebSocket.OPEN) return;
      target.send(frame);
      if (total > 1) emit({ type: 'progress' });
    }
  }

  // Phones drop sockets without telling the page, so check when it comes back and while it is on screen.
  function check() {
    if (document.visibilityState !== 'visible') return;
    if (!socket) {
      clearTimeout(retry);
      void connect();
    } else if (socket.readyState === WebSocket.OPEN) {
      const checked = socket;
      checked.send('ping');
      clearTimeout(pong);
      pong = window.setTimeout(() => {
        checked.onclose?.(new CloseEvent('close'));
        checked.close();
      }, 8000);
    }
  }
  const interval = window.setInterval(check, 45_000);
  document.addEventListener('visibilitychange', check);
  window.addEventListener('online', check);

  const room: Room = {
    onmessage: null,
    reached: false,
    postMessage(message) {
      sending = sending.then(() => send(message)).catch(error => console.error('Companion transfer failed:', error));
    },
    close() {
      closed = true;
      clearInterval(interval);
      clearTimeout(retry);
      clearTimeout(pong);
      document.removeEventListener('visibilitychange', check);
      window.removeEventListener('online', check);
      void sending.then(() => socket?.close());
    },
  };
  void connect();
  return room;
}
