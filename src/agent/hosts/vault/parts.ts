import type { LorebookEntry } from '../../../db/characterTypes';
import { CHARACTER_AGENT_FIELD_IDS, fieldLabel, type CharacterAgentFieldId } from '../character/fields';
import { findEntryById, findEntryByName } from '../lorebook/tools';
import type { VaultItem } from './source';

export type ItemPart =
  | { kind: 'field'; id: CharacterAgentFieldId }
  | { kind: 'persona'; id: 'name' | 'title' | 'description' }
  | { kind: 'book'; id: 'name' | 'description' }
  | { kind: 'greeting'; index: string }
  | { kind: 'entry'; entry: LorebookEntry }
  | { kind: 'new-greeting' }
  | { kind: 'new-entry' };

/** One part of an item, named the way `read_item` names it. */
export function parsePart(item: VaultItem, raw: string): ItemPart | undefined {
  const key = raw.trim().toLowerCase();
  if (item.type === 'persona') {
    return key === 'name' || key === 'title' || key === 'description' ? { kind: 'persona', id: key } : undefined;
  }
  if (key === 'new entry') return { kind: 'new-entry' };
  const numbered = /^(greeting|entry)?\s*#?(\d+)$/.exec(key);
  if (item.type === 'lorebook') {
    if (key === 'name' || key === 'description') return { kind: 'book', id: key };
  } else {
    if (key === 'new greeting') return { kind: 'new-greeting' };
    const field = CHARACTER_AGENT_FIELD_IDS.find((id) => id === key || fieldLabel(id).toLowerCase() === key);
    if (field) return { kind: 'field', id: field };
    if (numbered?.[1] === 'greeting') return { kind: 'greeting', index: numbered[2] };
    if (numbered && !numbered[1]) return undefined;
  }
  const entry = numbered?.[1] !== 'greeting' && numbered
    ? findEntryById(item.book.entries, Number(numbered[2]))
    : findEntryByName(item.book.entries, raw.trim().replace(/^entry\s+/i, ''));
  return entry && { kind: 'entry', entry };
}
