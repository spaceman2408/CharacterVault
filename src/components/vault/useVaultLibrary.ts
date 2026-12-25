import { useCallback, useEffect, useMemo, useState } from 'react';
import { onBrowserSettingsRestored } from '../../utils/browserSettings';
import type { VaultSortMode } from './types';
import { getVaultPageSize } from './utils';
import {
  countTags,
  filterByTags,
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
  const [selectedTags, setSelectedTags] = useState<string[]>([]);
  const [sortMode, setSortMode] = useState<VaultSortMode>(() => readSortMode(sortStorageKey));
  useEffect(() => onBrowserSettingsRestored(() => setSortMode(readSortMode(sortStorageKey))), [sortStorageKey]);
  const pageSize = getVaultPageSize();
  const [currentPage, setCurrentPage] = useState(1);

  useEffect(() => {
    const timeoutId = setTimeout(() => {
      setCurrentPage(1);
    }, 0);
    return () => clearTimeout(timeoutId);
  }, [searchQuery, sortMode, selectedTags]);

  const toggleTag = useCallback((tag: string) => {
    setSelectedTags((prev) => {
      const key = tag.toLowerCase();
      return prev.some((t) => t.toLowerCase() === key)
        ? prev.filter((t) => t.toLowerCase() !== key)
        : [...prev, tag];
    });
  }, []);

  const addTag = useCallback((tag: string) => {
    setSelectedTags((prev) =>
      prev.some((t) => t.toLowerCase() === tag.toLowerCase()) ? prev : [...prev, tag],
    );
  }, []);

  const clearTags = useCallback(() => setSelectedTags([]), []);

  const handleSortChange = (mode: VaultSortMode) => {
    setSortMode(mode);
    try {
      localStorage.setItem(sortStorageKey, mode);
    } catch {
      // ignore
    }
  };

  const sortedItems = useMemo(
    () => sortVaultItems(filterByTags(filterVaultItems(items, searchQuery, matches), selectedTags), sortMode),
    [items, searchQuery, matches, selectedTags, sortMode],
  );

  const tagCounts = useMemo(() => countTags(items), [items]);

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
    isFiltered: searchQuery.trim() !== '' || selectedTags.length > 0,
    selectedTags,
    toggleTag,
    addTag,
    clearTags,
    tagCounts,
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
