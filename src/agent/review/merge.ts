import { settingValueOrDefault } from '../../components/history/snapshotChanges';
import type { LorebookEntry } from '../../db/characterTypes';
import { snapshotValuesMatch } from '../../utils/snapshotCompare';

export interface MergeResult<T> {
  merged: T;
  changed: boolean;
  /** The agent and the user set the same key to different values. `merged` holds the agent's. */
  conflict: boolean;
}

function sameValue(key: string, left: unknown, right: unknown): boolean {
  return snapshotValuesMatch(settingValueOrDefault(key, left), settingValueOrDefault(key, right));
}

/** Copies onto `latest` only the keys that differ between `original` and `proposed`. */
export function mergeKeys<T extends object>(
  original: T,
  proposed: T,
  latest: T,
  keys: Iterable<string> = new Set([...Object.keys(original), ...Object.keys(proposed)]),
): MergeResult<T> {
  const before = original as Record<string, unknown>;
  const after = proposed as Record<string, unknown>;
  const merged = { ...latest } as Record<string, unknown>;
  let changed = false;
  let conflict = false;
  for (const key of keys) {
    if (sameValue(key, before[key], after[key]) || sameValue(key, merged[key], after[key])) continue;
    if (!sameValue(key, merged[key], before[key])) conflict = true;
    if (after[key] === undefined) delete merged[key];
    else merged[key] = structuredClone(after[key]);
    changed = true;
  }
  return { merged: merged as T, changed, conflict };
}

export function mergeEntry(
  original: LorebookEntry,
  proposed: LorebookEntry,
  latest: LorebookEntry,
): MergeResult<LorebookEntry> {
  const extensions = mergeKeys(original.extensions ?? {}, proposed.extensions ?? {}, latest.extensions ?? {});
  const entry = mergeKeys(
    { ...original, extensions: {} },
    { ...proposed, extensions: {} },
    { ...latest, extensions: extensions.merged },
  );
  return {
    merged: entry.merged,
    changed: entry.changed || extensions.changed,
    conflict: entry.conflict || extensions.conflict,
  };
}
