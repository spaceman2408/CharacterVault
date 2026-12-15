import { useEffect, useMemo, useState } from 'react';
import type { VaultSortMode } from './types';
import { getVaultPageSize } from './utils';
import {
  filterVaultItems,
  matchesNameOrTags,
  mostRecentlyOpened,
  sortVaultItems,
  type VaultLibraryItem,
} from './vaultLibrary';

function readSortMode(storageKey: string): VaultSortMode {
  try {
    const stored = localStorage.getItem(storageKey);
    return stored === 'recent' || stored === 'name' || stored === 'created' ? stored : 'name';
  } catch {
    return 'name';
  }
}

export function useVaultLibrary<T extends VaultLibraryItem>(
  items: T[],
  {
    sortStorageKey,
    matches = matchesNameOrTags,
  }: {
    sortStorageKey: string;
    matches?: (item: T, query: string) => boolean;
  },
) {
  const [searchQuery, setSearchQuery] = useState('');
  const [sortMode, setSortMode] = useState<VaultSortMode>(() => readSortMode(sortStorageKey));
  const pageSize = getVaultPageSize();
  const [currentPage, setCurrentPage] = useState(1);

  useEffect(() => {
    const timeoutId = setTimeout(() => {
      setCurrentPage(1);
    }, 0);
    return () => clearTimeout(timeoutId);
  }, [searchQuery, sortMode]);

  const handleSortChange = (mode: VaultSortMode) => {
    setSortMode(mode);
    try {
      localStorage.setItem(sortStorageKey, mode);
    } catch {
      // ignore
    }
  };

  const sortedItems = useMemo(
    () => sortVaultItems(filterVaultItems(items, searchQuery, matches), sortMode),
    [items, searchQuery, matches, sortMode],
  );

  const lastActive = useMemo(() => mostRecentlyOpened(items), [items]);

  const totalPages = Math.max(1, Math.ceil(sortedItems.length / pageSize));
  const safeCurrentPage = Math.min(currentPage, totalPages);
  const pageStart = (safeCurrentPage - 1) * pageSize;

  const visibleItems = useMemo(
    () => sortedItems.slice(pageStart, pageStart + pageSize),
    [sortedItems, pageStart, pageSize],
  );

  return {
    totalCount: items.length,
    searchQuery,
    setSearchQuery,
    sortMode,
    handleSortChange,
    sortedItems,
    visibleItems,
    lastActive,
    totalPages,
    safeCurrentPage,
    setCurrentPage,
    pageSize,
  };
}

export type VaultLibrary<T extends VaultLibraryItem> = ReturnType<typeof useVaultLibrary<T>>;
