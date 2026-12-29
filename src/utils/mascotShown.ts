import { useSyncExternalStore } from 'react';
import { onBrowserSettingsRestored } from './browserSettings';

const KEY = 'cv.mascotHidden';

function load(): boolean {
  try {
    return localStorage.getItem(KEY) !== '1';
  } catch {
    return true;
  }
}

let shown = load();
const listeners = new Set<() => void>();

function show(next: boolean): void {
  shown = next;
  listeners.forEach((listener) => listener());
}

onBrowserSettingsRestored(() => show(load()));

export function setMascotShown(next: boolean): void {
  show(next);
  try {
    if (next) localStorage.removeItem(KEY);
    else localStorage.setItem(KEY, '1');
  } catch { /* Storage may be disabled. */ }
}

function handleStorage(event: StorageEvent): void {
  if (event.key === null || event.key === KEY) show(load());
}

function subscribe(listener: () => void): () => void {
  if (listeners.size === 0) window.addEventListener('storage', handleStorage);
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
    if (listeners.size === 0) window.removeEventListener('storage', handleStorage);
  };
}

/** Whether the mascot stays in the corner when no agent needs him. */
export function useMascotShown(): boolean {
  return useSyncExternalStore(subscribe, () => shown);
}
