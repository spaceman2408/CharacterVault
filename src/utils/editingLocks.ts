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

export async function openInEditor(ids: string[]): Promise<boolean> {
  if (!('locks' in navigator)) return false;
  const { held } = await navigator.locks.query();
  return !!held?.some(lock => ids.some(id => lock.name === PREFIX + id));
}
