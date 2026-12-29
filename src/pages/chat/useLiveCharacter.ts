import { useLiveQuery } from 'dexie-react-hooks';
import { characterDb } from '../../db';
import type { Character } from '../../db/characterTypes';

/** `undefined` while loading, `null` when the character does not exist. */
export function useLiveCharacter(characterId: string | undefined, initial?: Character | null): Character | null | undefined {
  return useLiveQuery(
    async () => (characterId ? ((await characterDb.characters.get(characterId)) ?? null) : null),
    [characterId],
    initial,
  );
}
