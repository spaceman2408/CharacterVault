import { useLiveQuery } from 'dexie-react-hooks';
import { characterDb } from '../../db';
import type { CharacterWithoutImage } from '../../db/characterTypes';
import { withoutImage } from './chatOpening';

/** `undefined` while loading, `null` when the character does not exist. */
export function useLiveCharacter(
  characterId: string | undefined,
  initial?: CharacterWithoutImage | null,
): CharacterWithoutImage | null | undefined {
  return useLiveQuery(
    async () => {
      const character = characterId ? await characterDb.characters.get(characterId) : undefined;
      return character ? withoutImage(character) : null;
    },
    [characterId],
    initial,
  );
}
