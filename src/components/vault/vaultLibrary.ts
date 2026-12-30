import { labeledName } from '../../utils/vaultLabel';
import type { VaultSortMode } from './types';

export interface VaultLibraryItem {
  id: string;
  name: string;
  vaultLabel?: string;
  tags?: string[];
  favorite?: boolean;
  updatedAt: string;
  createdAt?: string;
  lastOpenedAt?: string;
}

export function matchesNameOrTags(item: VaultLibraryItem, query: string): boolean {
  if (labeledName(item).toLowerCase().includes(query)) return true;
  return (item.tags ?? []).some((tag) => tag.toLowerCase().includes(query));
}

export function filterVaultItems<T extends VaultLibraryItem>(
  items: T[],
  rawQuery: string,
  matches: (item: T, query: string) => boolean,
): T[] {
  const query = rawQuery.toLowerCase().trim();
  if (!query) return items;
  return items.filter((item) => matches(item, query));
}

function openedTime(item: VaultLibraryItem): number {
  return item.lastOpenedAt ? new Date(item.lastOpenedAt).getTime() || 0 : 0;
}

export function compareRecent(a: VaultLibraryItem, b: VaultLibraryItem): number {
  const diff = openedTime(b) - openedTime(a);
  if (diff !== 0) return diff;
  return b.updatedAt.localeCompare(a.updatedAt);
}

export function sortVaultItems<T extends VaultLibraryItem>(items: T[], mode: VaultSortMode): T[] {
  let compare: (a: T, b: T) => number;
  if (mode === 'recent') {
    compare = compareRecent;
  } else if (mode === 'created') {
    compare = (a, b) => (b.createdAt ?? '').localeCompare(a.createdAt ?? '');
  } else {
    compare = (a, b) => a.name.localeCompare(b.name, undefined, { sensitivity: 'base', numeric: true });
  }
  return [...items].sort(
    (a, b) => Number(b.favorite === true) - Number(a.favorite === true) || compare(a, b),
  );
}

export function mostRecentlyOpened<T extends VaultLibraryItem>(items: T[]): T | undefined {
  return [...items].sort(compareRecent)[0];
}

/** Removes exact tags, then appends new ones unless a case-insensitive match is already there. */
export function applyTagEdits(current: string[], add: string[], remove: string[]): string[] {
  const removeSet = new Set(remove);
  const next = current.filter((tag) => !removeSet.has(tag));
  const lowered = new Set(next.map((tag) => tag.toLowerCase()));
  for (const tag of add) {
    if (lowered.has(tag.toLowerCase())) continue;
    lowered.add(tag.toLowerCase());
    next.push(tag);
  }
  return next;
}

export function sameTags(a: string[], b: string[]): boolean {
  return a.length === b.length && a.every((tag, i) => tag === b[i]);
}

export function collectLibraryTags(items: VaultLibraryItem[]): string[] {
  const seen = new Map<string, string>();
  for (const item of items) {
    for (const tag of item.tags ?? []) {
      if (!seen.has(tag.toLowerCase())) seen.set(tag.toLowerCase(), tag);
    }
  }
  return [...seen.values()].sort((a, b) => a.localeCompare(b, undefined, { sensitivity: 'base' }));
}

/** Keeps items that have every selected tag (case-insensitive). */
export function filterByTags<T extends VaultLibraryItem>(items: T[], selectedTags: string[]): T[] {
  if (selectedTags.length === 0) return items;
  const wanted = selectedTags.map((tag) => tag.toLowerCase());
  return items.filter((item) => {
    const own = new Set((item.tags ?? []).map((tag) => tag.toLowerCase()));
    return wanted.every((tag) => own.has(tag));
  });
}

export interface TagCount {
  tag: string;
  count: number;
}

/** Tag usage across items, deduped case-insensitively, most used first. */
export function countTags(items: VaultLibraryItem[]): TagCount[] {
  const counts = new Map<string, TagCount>();
  for (const item of items) {
    const seen = new Set<string>();
    for (const tag of item.tags ?? []) {
      const key = tag.toLowerCase();
      if (seen.has(key)) continue;
      seen.add(key);
      const entry = counts.get(key);
      if (entry) entry.count += 1;
      else counts.set(key, { tag, count: 1 });
    }
  }
  return [...counts.values()].sort(
    (a, b) => b.count - a.count || a.tag.localeCompare(b.tag, undefined, { sensitivity: 'base', numeric: true }),
  );
}
