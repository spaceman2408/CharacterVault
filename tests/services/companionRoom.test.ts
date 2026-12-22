import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { openRoom, pairingCode, type Room } from '../../src/services/companion/room';

type Message = { type?: string; text?: string; file?: File };
const secret = 'ab'.repeat(32);
const frames: Uint8Array[] = [];
let sockets: Relay[] = [];
const rooms: Room[] = [];

/** Stands in for the Worker in `relay/worker.js`. */
class Relay {
  static OPEN = 1;
  readyState = 0;
  bufferedAmount = 0;
  onopen?: () => void;
  onclose?: () => void;
  onmessage?: (event: { data: unknown }) => void;
  url: URL;
  constructor(url: URL) {
    this.url = url;
    queueMicrotask(() => {
      this.readyState = 1;
      sockets.push(this);
      this.onopen?.();
      this.announce();
    });
  }
  others() { return sockets.filter(socket => socket !== this && socket.url.pathname === this.url.pathname); }
  announce() {
    const all = sockets.filter(socket => socket.url.pathname === this.url.pathname);
    const count = (side: string) => all.filter(socket => socket.url.searchParams.get('side') === side).length;
    for (const socket of all) socket.onmessage?.({ data: JSON.stringify({ st: count('st'), vault: count('vault') }) });
  }
  send(data: Uint8Array<ArrayBuffer>) {
    frames.push(data);
    for (const socket of this.others()) socket.onmessage?.({ data: data.slice().buffer });
  }
  close() {
    if (this.readyState === 3) return;
    this.readyState = 3;
    sockets = sockets.filter(socket => socket !== this);
    this.onclose?.();
    this.announce();
  }
}

function open(side: 'st' | 'vault', key = secret) {
  const room = openRoom('https://vault.test/app/#/companion', key, side);
  const received: Message[] = [];
  room.onmessage = ({ data }) => received.push(data as Message);
  rooms.push(room);
  return { room, received };
}

beforeEach(() => {
  vi.stubGlobal('WebSocket', Relay);
  vi.stubGlobal('window', Object.assign(new EventTarget(), { setTimeout, setInterval }));
  vi.stubGlobal('document', Object.assign(new EventTarget(), { visibilityState: 'visible' }));
});

afterEach(() => {
  rooms.splice(0).forEach(room => room.close());
  sockets = [];
  frames.length = 0;
  vi.unstubAllGlobals();
});

it('delivers messages and files between the two sides without the relay seeing them', async () => {
  const st = open('st');
  const vault = open('vault');
  await vi.waitFor(() => expect(st.received).toContainEqual({ type: 'peer' }));
  const bytes = new Uint8Array(600_000).map((_, index) => index % 251);
  st.room.postMessage({ type: 'persona', text: 'Zoë ✨ secret', file: new File([bytes], 'zoë.png', { type: 'image/png' }) });
  await vi.waitFor(() => expect(vault.received.at(-1)?.type).toBe('persona'));
  const { text, file } = vault.received.at(-1)!;
  expect(text).toBe('Zoë ✨ secret');
  expect([file!.name, file!.type]).toEqual(['zoë.png', 'image/png']);
  expect(new Uint8Array(await file!.arrayBuffer())).toEqual(bytes);
  expect(frames).toHaveLength(3);
  expect(frames.every(frame => frame.length < 300_000 && !Buffer.from(frame).includes('secret'))).toBe(true);
  expect(sockets[0].url.href).toMatch(/^wss:\/\/vault\.test\/app\/companion-room\/[\da-f]{64}\?side=/);
  expect(sockets[0].url.href).not.toContain(secret);
});

it('ignores altered and reflected frames', async () => {
  vi.spyOn(console, 'warn').mockImplementation(() => {});
  const st = open('st');
  const vault = open('vault');
  await vi.waitFor(() => expect(st.received).toContainEqual({ type: 'peer' }));
  st.room.postMessage({ type: 'one' });
  await vi.waitFor(() => expect(vault.received.at(-1)?.type).toBe('one'));
  const [vaultSocket, stSocket] = ['vault', 'st'].map(side => sockets.find(socket => socket.url.searchParams.get('side') === side)!);
  const altered = frames[0].slice();
  altered[altered.length - 1] ^= 1;
  vaultSocket.onmessage?.({ data: altered.buffer });
  stSocket.onmessage?.({ data: frames[0].slice().buffer });
  st.room.postMessage({ type: 'two' });
  await vi.waitFor(() => expect(vault.received.at(-1)?.type).toBe('two'));
  expect(vault.received.filter(({ type }) => type === 'one')).toHaveLength(1);
  expect(st.received.some(({ type }) => type === 'one')).toBe(false);
});

it('keeps pairings apart and reports the other side leaving', async () => {
  const st = open('st');
  const stranger = open('vault', 'cd'.repeat(32));
  const vault = open('vault');
  await vi.waitFor(() => expect(st.received).toContainEqual({ type: 'peer' }));
  expect(stranger.received).toEqual([]);
  vault.room.close();
  await vi.waitFor(() => expect(st.received.at(-1)).toEqual({ type: 'pause' }));
});

it('gives both apps the same code for a secret', async () => {
  expect(await pairingCode(secret)).toMatch(/^\d{3} \d{3}$/);
  expect(await pairingCode(secret)).toBe(await pairingCode(secret));
  expect(await pairingCode(secret)).not.toBe(await pairingCode('cd'.repeat(32)));
});
