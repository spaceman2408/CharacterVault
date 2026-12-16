import type { LorebookEntry } from '../../../db/characterTypes';

/**
 * What the agent calls an entry and finds it by: its name, else its title (`comment`,
 * often the only one filled in), else its first key. Display only; nothing is copied
 * between the fields, so SillyTavern export is unchanged.
 */
export function entryName(entry: Pick<LorebookEntry, 'name' | 'comment' | 'keys'>): string {
  return entry.name?.trim() || entry.comment?.trim() || entry.keys?.[0] || '';
}
