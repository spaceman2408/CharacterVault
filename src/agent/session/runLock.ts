import type { ChatThreadRef } from '../../services/ChatHistoryService';

const PREFIX = 'cv.agent-run:';
/** Runs per item in this tab. After New chat the old run can still be saving when the next one starts. */
const held = new Map<string, { runs: number; release: () => void }>();

let channel: BroadcastChannel | undefined;
const openChannel = () => channel ??= new BroadcastChannel('cv.agent-run');

const lockName = ({ ownerType, ownerId }: Pick<ChatThreadRef, 'ownerType' | 'ownerId'>) => `${PREFIX}${ownerType}:${ownerId}`;

/** Items a run changes from another item's chat. */
const borrowed = new Set<string>();
const borrowListeners = new Set<() => void>();
const borrowsChanged = () => borrowListeners.forEach((listener) => listener());

function releaseOne(name: string) {
  const lock = held.get(name);
  if (!lock) return;
  lock.runs -= 1;
  if (lock.runs > 0) return;
  held.delete(name);
  lock.release();
  openChannel().postMessage({ name, running: false });
}

/**
 * Claims an item for one run across all tabs. Null when another tab or another item's chat is working on it.
 * Answers at once where the browser has no locks, so a send there never waits.
 */
export function claimRun(thread: ChatThreadRef): Promise<(() => void) | null> | (() => void) {
  if (!thread.ownerId || !('locks' in navigator)) return () => undefined;
  const name = lockName(thread);
  if (borrowed.has(name)) return Promise.resolve(null);
  const releaseOnce = () => {
    let released = false;
    return () => {
      if (released) return;
      released = true;
      releaseOne(name);
    };
  };
  const own = held.get(name);
  if (own) {
    own.runs += 1;
    return releaseOnce();
  }
  return new Promise((resolve, reject) => {
    navigator.locks.request(name, { ifAvailable: true }, (lock) => {
      if (!lock) {
        resolve(null);
        return undefined;
      }
      return new Promise<void>((release) => {
        held.set(name, { runs: 1, release });
        openChannel().postMessage({ name, running: true });
        resolve(releaseOnce());
      });
    }).catch(reject);
  });
}

/** Claims an item for a run in another item's chat. Null when any run has it. */
export async function borrowItem(thread: ChatThreadRef): Promise<(() => void) | null> {
  const name = lockName(thread);
  if (held.has(name) || borrowed.has(name)) return null;
  const release = await claimRun(thread);
  if (!release) return null;
  borrowed.add(name);
  borrowsChanged();
  return () => {
    borrowed.delete(name);
    release();
    borrowsChanged();
  };
}

export function subscribeBorrowed(listener: () => void): () => void {
  borrowListeners.add(listener);
  return () => {
    borrowListeners.delete(listener);
  };
}

export function isBorrowed(thread: Pick<ChatThreadRef, 'ownerType' | 'ownerId'>): boolean {
  return borrowed.has(lockName(thread));
}

export async function workingInAnotherTab(thread: Pick<ChatThreadRef, 'ownerType' | 'ownerId'>): Promise<boolean> {
  if (!thread.ownerId || !('locks' in navigator)) return false;
  const name = lockName(thread);
  if (held.has(name)) return false;
  const { held: all } = await navigator.locks.query();
  return !!all?.some((lock) => lock.name === name);
}

/** Hears about runs that start and end in other tabs. A tab that crashes says nothing. */
export function watchOtherTabs(
  thread: Pick<ChatThreadRef, 'ownerType' | 'ownerId'>,
  listener: (running: boolean) => void,
): () => void {
  if (!thread.ownerId || !('locks' in navigator)) return () => undefined;
  const source = openChannel();
  const onMessage = ({ data }: MessageEvent<{ name: string; running: boolean }>) => {
    if (data.name === lockName(thread)) listener(data.running);
  };
  source.addEventListener('message', onMessage);
  return () => source.removeEventListener('message', onMessage);
}
