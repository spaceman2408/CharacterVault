import { useEffect, useMemo } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { characterDb, thumbnailKey } from '../db/CharacterDatabase';
import { ensurePersonaThumbnails } from '../services/chat/personaVault';

export function usePersonaThumbnails(ids: string[], enabled = true): ReadonlyMap<string, string | undefined> {
  const key = ids.join('\n');
  const list = useMemo(() => (key ? key.split('\n') : []), [key]);
  // Portrait keys are watched too: a first portrait changes nothing in the thumbnails table.
  const stored = useLiveQuery(async () => (enabled ? {
    thumbnails: await characterDb.thumbnails.bulkGet(list.map(id => thumbnailKey('persona', id))),
    portraits: await characterDb.personaPortraits.toCollection().primaryKeys(),
  } : undefined), [list, enabled]);
  const thumbnails = stored?.thumbnails;
  useEffect(() => {
    const missing = stored && list.filter((id, index) => !stored.thumbnails[index] && stored.portraits.includes(id));
    if (missing?.length) void ensurePersonaThumbnails(missing);
  }, [stored, list]);
  return useMemo(() => new Map(list.map((id, index) => [id, thumbnails?.[index]?.image])), [list, thumbnails]);
}
