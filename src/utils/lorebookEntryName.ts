import type { LorebookEntry } from '../db/characterTypes';

/**
 * What an entry is called everywhere: its title (`comment`, the field SillyTavern shows),
 * else its internal notes (`name`), else its first key. Empty when it has none of them.
 */
export function entryName(entry: Pick<LorebookEntry, 'name' | 'comment' | 'keys'>): string {
  return entry.comment?.trim() || entry.name?.trim() || entry.keys?.[0]?.trim() || '';
}
