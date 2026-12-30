import { useCallback, useEffect, useMemo, useState } from 'react';
import type { CharacterListItem, LorebookListItem } from '../../db/characterTypes';
import { lorebookAttachmentService } from '../../services/LorebookAttachmentService';
import { labeledName } from '../../utils/vaultLabel';
import { matchesNameOrTags } from './vaultLibrary';

export function useLorebookLinks(
  lorebookListItems: LorebookListItem[],
  characterListItems: CharacterListItem[],
) {
  const [linksByBook, setLinksByBook] = useState<Record<string, string[]>>({});

  useEffect(() => {
    let cancelled = false;
    void lorebookAttachmentService
      .listLinkedCharacterIdsByLorebook()
      .then((map) => {
        if (!cancelled) setLinksByBook(map);
      })
      .catch((err) => {
        console.error('Failed to load lorebook links:', err);
        if (!cancelled) setLinksByBook({});
      });
    return () => {
      cancelled = true;
    };
  }, [lorebookListItems]);

  const linkedByBook = useMemo(() => {
    const charactersById = new Map(characterListItems.map((item) => [item.id, item]));
    const result = new Map<string, CharacterListItem[]>();
    for (const [lorebookId, characterIds] of Object.entries(linksByBook)) {
      const linked = characterIds
        .map((id) => charactersById.get(id))
        .filter((item): item is CharacterListItem => item != null)
        .sort((a, b) => a.name.localeCompare(b.name, undefined, { sensitivity: 'base' }));
      if (linked.length > 0) result.set(lorebookId, linked);
    }
    return result;
  }, [linksByBook, characterListItems]);

  const matchesLorebook = useCallback(
    (item: LorebookListItem, query: string) =>
      matchesNameOrTags(item, query) ||
      (item.description || '').toLowerCase().includes(query) ||
      Boolean(linkedByBook.get(item.id)?.some((character) => labeledName(character).toLowerCase().includes(query))),
    [linkedByBook],
  );

  return { linkedByBook, matchesLorebook };
}
