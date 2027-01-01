import { useEffect } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import type { CharacterListItem } from '../db';
import { characterDb, thumbnailKey } from '../db/CharacterDatabase';
import { requestCharacterThumbnail } from '../services/characterThumbnails';

/** The card's sharp picture, or its small one until that is ready. Empty without an image. */
export function useCharacterThumbnail({ id, thumbnailData }: Pick<CharacterListItem, 'id' | 'thumbnailData'>): string {
  const stored = useLiveQuery(async () => (await characterDb.thumbnails.get(thumbnailKey('character', id))) ?? null, [id]);
  const sharp = thumbnailData && stored?.source === thumbnailData ? stored.image : undefined;
  const missing = stored !== undefined && !!thumbnailData && !sharp;

  useEffect(() => (missing ? requestCharacterThumbnail(id) : undefined), [id, missing, thumbnailData]);

  return sharp ?? thumbnailData;
}
