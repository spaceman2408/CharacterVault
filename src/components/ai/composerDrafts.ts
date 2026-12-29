import { useCallback, useSyncExternalStore } from 'react';

/** Unsent text by chat, so leaving a chat or switching panels does not lose it. Lasts as long as the page. */
const drafts = new Map<string, string>();
const listeners = new Set<() => void>();

const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
};

export const composerKey = (panel: string, ownerType: string, ownerId: string) => `${panel}:${ownerType}:${ownerId}`;

export const composerDraft = (key: string) => drafts.get(key) ?? '';

export function setComposerDraft(key: string, text: string): void {
  if (text) drafts.set(key, text);
  else drafts.delete(key);
  listeners.forEach((listener) => listener());
}

/** Puts a message that could not be sent in the chat's box, after anything already typed there. */
export function returnToComposer(key: string, message: string): void {
  setComposerDraft(key, [composerDraft(key).trimEnd(), message].filter(Boolean).join('\n\n'));
}

export function useComposerDraft(key: string): [string, (text: string) => void] {
  const text = useSyncExternalStore(subscribe, () => composerDraft(key));
  return [text, useCallback((next: string) => setComposerDraft(key, next), [key])];
}
