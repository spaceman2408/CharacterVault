import { useEffect, useMemo } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { characterDb } from '../db/CharacterDatabase';
import { ensurePersonaThumbnails, readPersonaThumbnails, type PersonaThumbnails } from '../services/chat/personaVault';

const NONE: PersonaThumbnails = new Map();

/** `initial` shows until the first read, for pages that loaded the thumbnails already. */
export function usePersonaThumbnails(ids: string[], enabled = true, initial?: PersonaThumbnails): PersonaThumbnails {
  const key = ids.join('\n');
  const list = useMemo(() => (key ? key.split('\n') : []), [key]);
  // Portrait keys are watched too: a first portrait changes nothing in the thumbnails table.
  const stored = useLiveQuery(async () => (enabled ? {
    thumbnails: await readPersonaThumbnails(list),
    portraits: await characterDb.personaPortraits.toCollection().primaryKeys(),
  } : undefined), [list, enabled]);
  useEffect(() => {
    // After a change of ids, `stored` is the old answer for a moment.
    const missing = stored && list.filter(id => stored.thumbnails.has(id) && !stored.thumbnails.get(id) && stored.portraits.includes(id));
    if (missing?.length) void ensurePersonaThumbnails(missing);
  }, [stored, list]);
  return stored?.thumbnails ?? initial ?? NONE;
}
