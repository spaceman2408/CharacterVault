/**
 * Hook for standalone lorebook vault state and operations.
 */

import { useState, useEffect, useCallback, useMemo } from 'react';
import type {
  CharacterBook,
  CreateVaultLorebookInput,
  LorebookListItem,
  UpdateVaultLorebookInput,
  VaultLorebook,
} from '../db/characterTypes';
import { discardAgentRun } from '../agent/session/sessions';
import { dropPendingChatWritesForOwner, pendingChatWritesForOwner } from '../services/ChatHistoryService';
import { LOREBOOKS_CHANGED } from '../services/companion/lorebooks';
import { bookUpdateInput, lorebookService } from '../services/LorebookService';
import { queueSave, subscribeSaves } from '../services/itemSaves';
import { lorebookSnapshotService } from '../services/LorebookSnapshotService';
import {
  dropOpenCharacterPayload,
  registerLorebookPayloadDrop,
} from '../utils/workspaceExclusive';

interface LorebookResult {
  lorebookListItems: LorebookListItem[];
  currentLorebook: VaultLorebook | null;
  isLoading: boolean;
  error: Error | null;
}

interface LorebookOperations {
  createLorebook: (input: CreateVaultLorebookInput) => Promise<VaultLorebook>;
  openLorebook: (id: string) => Promise<void>;
  closeLorebook: () => void;
  deleteLorebook: (id: string) => Promise<void>;
  /** `shownAt` is the `updatedAt` of the lorebook the edit was made on, so a background save it missed is kept. */
  updateLorebook: (id: string, input: UpdateVaultLorebookInput, shownAt?: string) => Promise<VaultLorebook>;
  updateLorebookBook: (id: string, book: CharacterBook, shownAt?: string) => Promise<VaultLorebook>;
  duplicateLorebook: (id: string, newName: string) => Promise<VaultLorebook>;
  refreshLorebooks: () => Promise<void>;
  importLorebookFile: (file: File) => Promise<VaultLorebook>;
  exportLorebook: (id: string) => Promise<void>;
  setLorebookFavorite: (id: string, favorite: boolean) => Promise<void>;
}

export function useLorebook(): [LorebookResult, LorebookOperations] {
  const [lorebookListItems, setLorebookListItems] = useState<LorebookListItem[]>([]);
  const [currentLorebookId, setCurrentLorebookId] = useState<string | null>(null);
  const [currentLorebook, setCurrentLorebook] = useState<VaultLorebook | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<Error | null>(null);

  /** Clear open vault lorebook from memory (used by character open and local close). */
  const dropLorebookPayload = useCallback(() => {
    setCurrentLorebookId(null);
    setCurrentLorebook(null);
  }, []);

  useEffect(() => registerLorebookPayloadDrop(dropLorebookPayload), [dropLorebookPayload]);

  const refreshLorebooks = useCallback(async () => {
    try {
      const items = await lorebookService.listItems();
      setLorebookListItems(items);
    } catch (err) {
      setError(err instanceof Error ? err : new Error('Failed to refresh lorebooks'));
    }
  }, []);

  useEffect(() => {
    async function load() {
      try {
        setIsLoading(true);
        await refreshLorebooks();
      } catch (err) {
        setError(err instanceof Error ? err : new Error('Failed to load lorebooks'));
      } finally {
        setIsLoading(false);
      }
    }
    void load();
  }, [refreshLorebooks]);

  useEffect(() => {
    const refresh = () => void refreshLorebooks();
    window.addEventListener(LOREBOOKS_CHANGED, refresh);
    return () => window.removeEventListener(LOREBOOKS_CHANGED, refresh);
  }, [refreshLorebooks]);

  useEffect(() => subscribeSaves((saved) => {
    if (saved.type !== 'lorebook') return;
    const { item } = saved;
    setCurrentLorebook((prev) => (prev?.id === item.id ? item : prev));
    void refreshLorebooks();
  }), [refreshLorebooks]);

  // Keep current lorebook in sync when list id is set
  useEffect(() => {
    if (!currentLorebookId) {
      setCurrentLorebook(null);
      return;
    }
    let cancelled = false;
    void (async () => {
      await queueSave(async () => {
        const book = await lorebookService.get(currentLorebookId);
        if (!cancelled) {
          setCurrentLorebook(book ?? null);
          if (!book) setCurrentLorebookId(null);
        }
      });
    })();
    return () => {
      cancelled = true;
    };
  }, [currentLorebookId]);

  const createLorebook = useCallback(async (input: CreateVaultLorebookInput) => {
    // Exclusive workspace: never hold a full character card while a vault book is open
    dropOpenCharacterPayload();
    const created = await lorebookService.create(input);
    await refreshLorebooks();
    setCurrentLorebookId(created.id);
    setCurrentLorebook(created);
    await lorebookSnapshotService.createFromLorebook(created, 'open');
    return created;
  }, [refreshLorebooks]);

  const openLorebook = useCallback(async (id: string) => {
    // Exclusive workspace: drop full character before loading a full vault book
    dropOpenCharacterPayload();
    // In the save queue, so a background save cannot land between reading the book and showing it.
    const book = await queueSave(async () => {
      const stored = await lorebookService.get(id);
      if (!stored) {
        throw new Error('Lorebook not found');
      }
      await lorebookService.markOpened(id);
      setCurrentLorebookId(id);
      setCurrentLorebook(stored);
      return stored;
    });
    await lorebookSnapshotService.createFromLorebook(book, 'open');
    await refreshLorebooks();
  }, [refreshLorebooks]);

  const closeLorebook = useCallback(() => {
    dropLorebookPayload();
  }, [dropLorebookPayload]);

  const deleteLorebook = useCallback(async (id: string) => {
    const agentRunGone = await discardAgentRun('lorebook', id);
    await pendingChatWritesForOwner('lorebook', id);
    await lorebookService.delete(id);
    agentRunGone();
    dropPendingChatWritesForOwner('lorebook', id);
    if (currentLorebookId === id) {
      dropLorebookPayload();
    }
    await refreshLorebooks();
  }, [currentLorebookId, refreshLorebooks, dropLorebookPayload]);

  const updateLorebook = useCallback(async (id: string, input: UpdateVaultLorebookInput, shownAt?: string) => {
    const updated = await lorebookService.update(id, input, shownAt);
    if (currentLorebookId === id) {
      setCurrentLorebook(updated);
    }
    await refreshLorebooks();
    return updated;
  }, [currentLorebookId, refreshLorebooks]);

  const updateLorebookBook = useCallback(
    (id: string, book: CharacterBook, shownAt?: string) => updateLorebook(id, bookUpdateInput(book), shownAt),
    [updateLorebook],
  );

  const duplicateLorebook = useCallback(async (id: string, newName: string) => {
    const duplicated = await lorebookService.duplicate(id, newName);
    await refreshLorebooks();
    return duplicated;
  }, [refreshLorebooks]);

  const importLorebookFile = useCallback(async (file: File) => {
    const imported = await lorebookService.importFromFile(file);
    await refreshLorebooks();
    return imported;
  }, [refreshLorebooks]);

  const setLorebookFavorite = useCallback(async (id: string, favorite: boolean) => {
    await lorebookService.setFavorite(id, favorite);
    setLorebookListItems((prev) =>
      prev.map((item) => (item.id === id ? { ...item, favorite } : item)),
    );
    setCurrentLorebook((prev) => (prev?.id === id ? { ...prev, favorite } : prev));
  }, []);

  const exportLorebook = useCallback(async (id: string) => {
    const book = await lorebookService.get(id);
    if (!book) throw new Error('Lorebook not found');
    lorebookService.downloadExport(book);
  }, []);

  const result = useMemo<LorebookResult>(
    () => ({
      lorebookListItems,
      currentLorebook,
      isLoading,
      error,
    }),
    [lorebookListItems, currentLorebook, isLoading, error],
  );

  const operations: LorebookOperations = {
    createLorebook,
    openLorebook,
    closeLorebook,
    deleteLorebook,
    updateLorebook,
    updateLorebookBook,
    duplicateLorebook,
    refreshLorebooks,
    importLorebookFile,
    exportLorebook,
    setLorebookFavorite,
  };

  return [result, operations];
}
