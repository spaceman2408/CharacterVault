import { useEffect, useMemo } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { characterDb } from '../db/CharacterDatabase';
import { ensurePersonaThumbnails } from '../services/chat/personaVault';

export function usePersonaThumbnails(ids: string[], enabled = true): ReadonlyMap<string, string | undefined> {
  const key = ids.join('\n');
  const list = useMemo(() => (key ? key.split('\n') : []), [key]);
  const thumbnails = useLiveQuery(async () => (enabled ? characterDb.personaThumbnails.bulkGet(list) : undefined), [list, enabled]);
  useEffect(() => {
    const missing = thumbnails && list.filter((_, index) => !thumbnails[index]);
    if (missing?.length) void ensurePersonaThumbnails(missing);
  }, [thumbnails, list]);
  return useMemo(() => new Map(list.map((id, index) => [id, thumbnails?.[index]])), [list, thumbnails]);
}
