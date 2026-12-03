import type { CharacterBook } from '../db/characterTypes';

/**
 * Linked-lorebook syncs that a closed or reloaded tab may have cut short.
 * localStorage is written synchronously, so a mark made on page hide survives
 * unload; the next load finishes the sync and clears it.
 */
const VAULT_KEY = 'charactervault.pendingVaultSync';
const CARD_KEY = 'charactervault.pendingCardSync';

function read<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

function write(key: string, value: unknown, empty: boolean): void {
  try {
    if (empty) localStorage.removeItem(key);
    else localStorage.setItem(key, JSON.stringify(value));
  } catch (error) {
    console.error('Failed to record pending lorebook sync:', error);
  }
}

export function pendingVaultSyncIds(): string[] {
  const ids = read<unknown>(VAULT_KEY, []);
  return Array.isArray(ids) ? ids.filter((id): id is string => typeof id === 'string') : [];
}

export function markVaultSyncPending(lorebookId: string): void {
  const ids = pendingVaultSyncIds();
  if (!ids.includes(lorebookId)) write(VAULT_KEY, [...ids, lorebookId], false);
}

export function clearVaultSyncPending(lorebookId: string): void {
  const ids = pendingVaultSyncIds().filter((id) => id !== lorebookId);
  write(VAULT_KEY, ids, ids.length === 0);
}

/** Card id → its embedded book as of the last finished sync. */
export function pendingCardSyncs(): Record<string, CharacterBook> {
  const cards = read<unknown>(CARD_KEY, {});
  return cards && typeof cards === 'object' && !Array.isArray(cards)
    ? (cards as Record<string, CharacterBook>)
    : {};
}

export function markCardSyncPending(characterId: string, previous: CharacterBook): void {
  write(CARD_KEY, { ...pendingCardSyncs(), [characterId]: previous }, false);
}

export function clearCardSyncPending(characterId: string): void {
  const cards = pendingCardSyncs();
  if (!(characterId in cards)) return;
  delete cards[characterId];
  write(CARD_KEY, cards, Object.keys(cards).length === 0);
}
