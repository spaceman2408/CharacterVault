import type { CharacterListItem, VaultChat } from '../../db/characterTypes';
import { filterVaultItems, matchesNameOrTags } from '../../components/vault/vaultLibrary';
import { labeledName } from '../../utils/vaultLabel';

export interface ChatCharacter {
  item: CharacterListItem;
  /** Unset when they have no chats. */
  chattedAt?: string;
}

/** Most recently chatted first, then everyone else by name. */
export function chatCharacters(
  items: CharacterListItem[],
  chats: readonly Pick<VaultChat, 'characterId' | 'updatedAt'>[],
  query: string,
): ChatCharacter[] {
  const latest = new Map<string, string>();
  for (const { characterId, updatedAt } of chats) {
    if (updatedAt > (latest.get(characterId) ?? '')) latest.set(characterId, updatedAt);
  }
  return filterVaultItems(items, query, matchesNameOrTags)
    .map((item) => ({ item, chattedAt: latest.get(item.id) }))
    .sort((a, b) =>
      (b.chattedAt ?? '').localeCompare(a.chattedAt ?? '') ||
      labeledName(a.item).localeCompare(labeledName(b.item), undefined, { sensitivity: 'base', numeric: true }));
}
