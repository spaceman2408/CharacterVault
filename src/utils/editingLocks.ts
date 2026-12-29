import { useEffect } from 'react';

const PREFIX = 'cv.editing:';
let openHere = 0;

/** Marks a card or lorebook as open in an editor, visible to every Vault tab. */
export function useEditingLock(id: string | undefined) {
  useEffect(() => {
    if (!id) return;
    let closed = false;
    let release = () => {};
    openHere += 1;
    if ('locks' in navigator) {
      void navigator.locks.request(PREFIX + id, { mode: 'shared' }, () => new Promise<void>(resolve => {
        release = resolve;
        if (closed) resolve();
      }));
    }
    return () => {
      closed = true;
      openHere -= 1;
      release();
    };
  }, [id]);
}

export function editorOpenHere() {
  return openHere > 0;
}

let ownClient: Promise<string | undefined> | undefined;

/** Lock listings name the tab by an id a page cannot read directly, so take a lock and look for it. */
function ownClientId(): Promise<string | undefined> {
  const name = `cv.tab:${crypto.randomUUID()}`;
  return ownClient ??= new Promise((resolve, reject) => {
    navigator.locks.request(name, async () => {
      const { held } = await navigator.locks.query();
      resolve(held?.find(lock => lock.name === name)?.clientId);
    }).catch(reject);
  });
}

export async function openInAnotherTab(id: string): Promise<boolean> {
  if (!('locks' in navigator)) return false;
  const [own, { held }] = await Promise.all([ownClientId(), navigator.locks.query()]);
  return !!own && !!held?.some(lock => lock.name === PREFIX + id && lock.clientId !== own);
}

export async function openInEditor(ids: string[]): Promise<boolean> {
  if (!('locks' in navigator)) return false;
  const { held } = await navigator.locks.query();
  return !!held?.some(lock => ids.some(id => lock.name === PREFIX + id));
}
