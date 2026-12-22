import { useSyncExternalStore } from 'react';
import { openRoom, type Channel } from './room';

export interface CompanionInvitation {
  origin: string;
  session: string;
  /** Secret for the encrypted relay, present when SillyTavern is on another site. */
  key?: string;
}

export function parseInvitation(params: URLSearchParams): CompanionInvitation | null {
  const origin = params.get('origin');
  const session = params.get('session');
  const key = params.get('key');
  if (key !== null && !/^[\da-f]{64}$/.test(key)) return null;
  if (!origin || !session || !/^[\da-f]{8}-(?:[\da-f]{4}-){3}[\da-f]{12}$/i.test(session)) return null;
  try {
    const url = new URL(origin);
    const local = ['localhost', '127.0.0.1', '[::1]'].includes(url.hostname);
    if (url.origin !== origin || !(url.protocol === 'https:' || (local && url.protocol === 'http:'))) return null;
    return { origin, session, ...(key ? { key } : {}) };
  } catch {
    return null;
  }
}

export const MIN_COMPANION_VERSION = '2.2.0';

export function supportedVersion(version: unknown) {
  if (typeof version !== 'string' || !/^\d+\.\d+\.\d+/.test(version)) return false;
  const parts = version.split('.').map(Number);
  const min = MIN_COMPANION_VERSION.split('.').map(Number);
  const index = parts.findIndex((part, i) => part !== min[i]);
  return index === -1 || parts[index] > min[index];
}

type PushType = 'card' | 'persona' | 'lorebook';
type PushReceiver = (payload: unknown, profile: string) => Promise<{ name?: string; status?: string }>;
const receivers = new Map<unknown, PushReceiver>();

/** Handles what SillyTavern sends on its own; the returned fields go back in the result. */
export function receivePushes(type: PushType, receiver: PushReceiver) {
  receivers.set(type, receiver);
}

export type TransferMethod = 'personas.list' | 'personas.get' | 'personas.save' | 'character.get' | 'character.add'
  | 'lorebooks.list' | 'lorebooks.get' | 'lorebooks.save';
export interface Connection {
  origin: string;
  profile: string;
  vaultFast: boolean;
  tavernFast: boolean;
  reconnecting?: boolean;
  version?: string;
  setFast: (enabled: boolean) => void;
  request: (method: TransferMethod, payload?: unknown) => Promise<unknown>;
  disconnect: () => void;
}

export function fastTransfers(connection: Connection) {
  return connection.vaultFast === true && connection.tavernFast === true;
}

function preferenceKey(profile: string) {
  return 'cv.fastTransfers:' + profile;
}

function readPreference(profile: string) {
  try {
    return localStorage.getItem(preferenceKey(profile)) === 'true';
  } catch {
    return false;
  }
}

let connection: Connection | null = null;
const listeners = new Set<() => void>();

function publish(next: Connection | null) {
  connection = next;
  listeners.forEach(listener => listener());
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}

export function getCompanion() {
  return connection;
}

export function useCompanion() {
  return useSyncExternalStore(subscribe, () => connection);
}

const outdatedKey = 'cv.companion.outdated';
let outdated = readOutdated();

function readOutdated() {
  try {
    return localStorage.getItem(outdatedKey) === 'true';
  } catch {
    return false;
  }
}

/** Refusing an old extension forgets the pairing, so remember why until a supported one connects. */
export function setCompanionOutdated(value: boolean) {
  if (outdated === value) return;
  outdated = value;
  try {
    if (value) localStorage.setItem(outdatedKey, 'true');
    else localStorage.removeItem(outdatedKey);
  } catch { /* Storage may be disabled. */ }
  listeners.forEach(listener => listener());
}

export function useCompanionOutdated() {
  return useSyncExternalStore(subscribe, () => outdated);
}

const storageKey = 'cv.companion.pair';
const cardKey = 'cv.companion.card';

export function restoreCompanion() {
  try {
    const saved = JSON.parse(localStorage.getItem(storageKey) ?? 'null');
    if (!saved || window.parent !== window || location.hash.startsWith('#/companion?')) return;
    const invitation = parseInvitation(new URLSearchParams(saved));
    if (!invitation || typeof saved.profile !== 'string' || !saved.profile.startsWith(invitation.origin + '/')) {
      localStorage.removeItem(storageKey);
      return;
    }
    return connectCompanion(invitation, new AbortController().signal, saved.profile).catch(() => undefined);
  } catch {
    return;
  }
}

export function connectCompanion({ origin, session, key }: CompanionInvitation, signal: AbortSignal, profile?: string): Promise<void> {
  return new Promise((resolve, reject) => {
    if (connection || signal.aborted || window.parent !== window) throw new Error('Open a fresh connection in SillyTavern.');
    const room = key ? openRoom(document.baseURI, key, 'vault') : null;
    let channel: Channel = room ?? new BroadcastChannel('cv:' + session);
    let linked = false;
    let closed = false;
    function refreshPreference() {
      if (linked && !closed && connection) publish({ ...connection, vaultFast: readPreference(connection.profile) });
    }

    function setFast(enabled: boolean) {
      if (closed || !connection) return;
      const key = preferenceKey(connection.profile);
      if (enabled) localStorage.setItem(key, 'true');
      else localStorage.removeItem(key);
      refreshPreference();
    }
    let pending: { id: string; keepWaiting: () => void; finish: (result: unknown, error?: string) => void } | undefined;
    const saved = profile ? localStorage.getItem(storageKey) : null;
    const timer = profile ? undefined : window.setTimeout(() => close(room && !room.reached
      ? 'Could not reach the Companion relay. A self-hosted Vault needs the same hostname as SillyTavern.'
      : 'No response. Connect again from SillyTavern.'), 15000);

    function replaced(event: StorageEvent) {
      if (event.key === storageKey && event.newValue !== saved) close('Paired again elsewhere.', false);
    }

    function close(reason: string, forget = true) {
      if (closed) return;
      closed = true;
      clearTimeout(timer);
      window.removeEventListener('pagehide', pause);
      window.removeEventListener('storage', replaced);
      if (profile && forget) {
        try { localStorage.removeItem(storageKey); } catch { /* Storage may be disabled. */ }
      }
      window.removeEventListener('storage', refreshPreference);
      signal.removeEventListener('abort', disconnect);
      pending?.finish(null, reason);
      if (linked) publish(null);
      else reject(new Error(reason));
      channel.close();
    }

    function pause() {
      if (!profile) return disconnect();
      channel.postMessage({ type: 'pause', vault: true });
      channel.close();
    }

    function disconnect() {
      if (closed) return;
      channel.postMessage({ type: 'disconnect' });
      close('Disconnected from SillyTavern.');
    }

    function request(method: TransferMethod, payload?: unknown) {
      return new Promise<unknown>((accept, fail) => {
        if (connection?.reconnecting) throw new Error('Wait for SillyTavern to finish reconnecting.');
        if (closed || !linked || pending) throw new Error('Reconnect or finish the pending transfer first.');
        const id = crypto.randomUUID();
        const wait = () => window.setTimeout(() => close('Transfer timed out. Check SillyTavern before retrying.', false), 120000);
        let timeout = wait();
        pending = {
          id,
          keepWaiting() {
            clearTimeout(timeout);
            timeout = wait();
          },
          finish(result, error) {
            clearTimeout(timeout);
            pending = undefined;
            if (error) fail(new Error(error));
            else accept(result);
          },
        };
        try {
          const fast = !!connection && fastTransfers(connection) && readPreference(connection.profile);
          channel.postMessage({ id, method, payload, fastTransfers: fast });
        } catch {
          pending.finish(null, 'This browser could not send the transfer.');
        }
      });
    }

    // Every Vault tab hears the push; the lock and the recorded ID let exactly one import it.
    async function receivePush(receiver: PushReceiver, id: string, payload: unknown) {
      const claim = async () => {
        if (closed || !connection || localStorage.getItem(cardKey) === id) return;
        localStorage.setItem(cardKey, id);
        try {
          channel.postMessage({ type: 'card-result', id, ...await receiver(payload, connection.profile) });
        } catch (error) {
          channel.postMessage({ type: 'card-result', id, error: error instanceof Error ? error.message : 'Import failed.' });
        }
      };
      if (navigator.locks) await navigator.locks.request(cardKey, { ifAvailable: true }, lock => lock ? claim() : undefined);
      else await claim();
    }

    const hello = () => ({ type: 'cv-connect', session });
    channel.onmessage = function receive({ data }: MessageEvent) {
      if (!data || closed) return;
      if (data.type === 'disconnect') return close('SillyTavern disconnected.');
      if (data.type === 'progress') return pending?.keepWaiting();
      if (data.type === 'peer') return channel.postMessage(hello());
      if (data.type === 'pause' && data.vault) {
        if (linked) channel.postMessage(hello());
        return;
      }
      if (profile && data.type === 'pause') {
        if (connection) publish({ ...connection, reconnecting: true });
        pending?.finish(null, 'SillyTavern closed. Check the transfer before retrying.');
        return;
      }
      if (data.type === 'relay-ready' && data.origin === origin) return channel.postMessage(hello());
      if (!linked || data.type === 'ready') {
        if (data.origin !== origin) return;
        if (data.type !== 'ready' || typeof data.profile !== 'string' || !data.profile.startsWith(origin + '/')) return;
        if (!supportedVersion(data.version)) {
          const reason = `Update CharacterVault Companion in SillyTavern to ${MIN_COMPANION_VERSION} or newer.`;
          channel.postMessage({ type: 'disconnect', reason });
          setCompanionOutdated(true);
          return close(reason);
        }
        setCompanionOutdated(false);
        if (profile && (data.profile !== profile || data.resume !== session)) return disconnect();
        if (!profile && typeof data.resume === 'string' && (room || data.resume !== session)) {
          session = data.resume;
          if (!room) {
            channel.close();
            channel = new BroadcastChannel('cv:' + session);
            channel.onmessage = receive;
          }
          try {
            localStorage.setItem(storageKey, JSON.stringify({ origin, session, profile: data.profile, key }));
            profile = data.profile;
          } catch { /* Allow transfers without resuming on reload. */ }
        }
        clearTimeout(timer);
        signal.removeEventListener('abort', disconnect);
        if (!linked) window.addEventListener('storage', refreshPreference);
        linked = true;
        publish({
          origin, profile: data.profile, request, disconnect, setFast, version: data.version,
          vaultFast: readPreference(data.profile), tavernFast: data.fastTransfers === true,
        });
        resolve();
      } else if (receivers.has(data.type) && typeof data.id === 'string') {
        void receivePush(receivers.get(data.type)!, data.id, data.payload);
      } else if (data.type === 'preferences' && connection) {
        publish({ ...connection, tavernFast: data.fastTransfers === true });
      } else if (pending && data.id === pending.id) {
        pending.finish(data.result, typeof data.error === 'string' ? data.error : undefined);
      }
    };
    window.addEventListener('pagehide', pause);
    signal.addEventListener('abort', disconnect);
    if (profile) {
      window.addEventListener('storage', replaced);
      linked = true;
      window.addEventListener('storage', refreshPreference);
      publish({
        origin, profile, request, disconnect, setFast, reconnecting: true,
        vaultFast: readPreference(profile), tavernFast: false,
      });
      resolve();
    }
    channel.postMessage(hello());
  });
}
