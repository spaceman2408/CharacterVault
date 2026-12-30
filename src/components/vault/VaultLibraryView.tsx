import React, { useMemo, useRef, useState } from 'react';
import { showEphemeralToast } from '../../utils/ephemeralToast';
import { ConfirmDialog } from '../ui/ConfirmDialog';
import type { ConfirmTarget } from './types';
import { useAgentDeleteNote } from '../../agent';
import type { ChatOwnerType } from '../../db/characterTypes';
import type { VaultLibrary } from './useVaultLibrary';
import { useVaultSelection } from './useVaultSelection';
import { VaultToolbar } from './VaultToolbar';
import { VaultGrid } from './VaultGrid';
import { VaultBulkBar } from './VaultBulkBar';
import { VaultTagFilter } from './VaultTagFilter';
import { BulkTagsDialog } from './BulkTagsDialog';
import { applyTagEdits, collectLibraryTags, sameTags, type VaultLibraryItem } from './vaultLibrary';
import { labeledName } from '../../utils/vaultLabel';

export interface VaultItemActions {
  open: (id: string) => void;
  setFavorite: (id: string, favorite: boolean) => Promise<void>;
  updateTags: (id: string, tags: string[]) => Promise<unknown>;
  deleteItem: (id: string) => Promise<void>;
  duplicateItem: (id: string, newName: string) => Promise<unknown>;
  bulkExport: (ids: string[]) => void;
  isBulkExporting: boolean;
}

export interface VaultCardContext {
  isSelecting: boolean;
  isSelected: boolean;
  onToggleSelect: (id: string, extendRange: boolean) => void;
  onToggleFavorite: (id: string, favorite: boolean) => void;
  onRequestDuplicate: (id: string, name: string) => void;
  onRequestDelete: (id: string, name: string) => void;
  onTagClick: (tag: string) => void;
}

export interface VaultLibraryViewProps<T extends VaultLibraryItem> {
  noun: [singular: ChatOwnerType, plural: string];
  items: T[];
  library: VaultLibrary<T>;
  isLoading: boolean;
  actions: VaultItemActions;
  renderCard: (item: T, context: VaultCardContext) => React.ReactNode;
  renderAvatar: (item: T) => React.ReactNode;
  renderSkeleton: (index: number) => React.ReactNode;
  emptyIcon: React.ReactNode;
  emptyMessage: string;
  emptyAction?: React.ReactNode;
  deleteMessage: string;
  beforeToolbar?: React.ReactNode;
  /** Shown first on an unfiltered first page. */
  leadingCard?: React.ReactNode;
  emptyCard?: React.ReactNode;
}

function capitalize(word: string): string {
  return word.charAt(0).toUpperCase() + word.slice(1);
}

export function VaultLibraryView<T extends VaultLibraryItem>({
  noun,
  items,
  library,
  isLoading,
  actions,
  renderCard,
  renderAvatar,
  renderSkeleton,
  emptyIcon,
  emptyMessage,
  emptyAction,
  deleteMessage,
  beforeToolbar,
  leadingCard,
  emptyCard,
}: VaultLibraryViewProps<T>): React.ReactElement {
  const selection = useVaultSelection(library.sortedItems, items);
  const [deleteTarget, setDeleteTarget] = useState<ConfirmTarget | null>(null);
  const [copyTarget, setCopyTarget] = useState<ConfirmTarget | null>(null);
  const [bulkDeleteOpen, setBulkDeleteOpen] = useState(false);
  const [bulkTagsOpen, setBulkTagsOpen] = useState(false);
  const [isBulkBusy, setIsBulkBusy] = useState(false);
  const confirmBusyRef = useRef(false);

  const deleteIds = deleteTarget ? [deleteTarget.id] : bulkDeleteOpen ? [...selection.selectedIds] : [];
  const agentNote = useAgentDeleteNote(noun[0], deleteIds);
  const deleteText = [deleteMessage, "This can't be undone."].filter(Boolean).join(' ');
  const deleteLabel = agentNote.working ? 'Stop and delete' : 'Delete';
  const libraryTags = useMemo(() => collectLibraryTags(items), [items]);
  const allSelectedAreFavorites =
    selection.selectedItems.length > 0 && selection.selectedItems.every((item) => item.favorite === true);
  const selectedCount = selection.selectedIds.size;
  const countLabel = `${selectedCount} ${selectedCount === 1 ? noun[0] : noun[1]}`;

  const runConfirm = async (
    target: ConfirmTarget | null,
    errorTitle: string,
    action: (target: ConfirmTarget) => Promise<void>,
  ) => {
    if (!target || confirmBusyRef.current) return;
    confirmBusyRef.current = true;
    try {
      await action(target);
    } catch (error) {
      console.error(`${errorTitle}:`, error);
      showEphemeralToast({ type: 'error', title: errorTitle, message: 'Please try again.' });
    } finally {
      confirmBusyRef.current = false;
    }
  };

  const runBulk = async (
    errorTitle: string,
    ids: string[],
    action: (id: string) => Promise<unknown>,
  ): Promise<number> => {
    setIsBulkBusy(true);
    let failed = 0;
    try {
      for (const id of ids) {
        try {
          await action(id);
        } catch (error) {
          console.error(`${errorTitle}:`, error);
          failed += 1;
        }
      }
    } finally {
      setIsBulkBusy(false);
    }
    if (failed > 0) {
      showEphemeralToast({
        type: 'error',
        title: errorTitle,
        message: `${failed} of ${ids.length} failed. Please try again.`,
      });
    }
    return failed;
  };

  const toggleFavorite = (id: string, favorite: boolean) => {
    void actions.setFavorite(id, favorite).catch((error) => {
      console.error('Failed to update favorite:', error);
      showEphemeralToast({ type: 'error', title: 'Failed to update favorite', message: 'Please try again.' });
    });
  };

  const handleBulkFavorite = () => {
    const favorite = !allSelectedAreFavorites;
    const ids = selection.selectedItems
      .filter((item) => (item.favorite === true) !== favorite)
      .map((item) => item.id);
    void runBulk('Failed to update favorites', ids, (id) => actions.setFavorite(id, favorite));
  };

  const handleBulkTags = async (add: string[], remove: string[]) => {
    const updates = new Map<string, string[]>();
    for (const item of selection.selectedItems) {
      const current = item.tags ?? [];
      const next = applyTagEdits(current, add, remove);
      if (!sameTags(current, next)) updates.set(item.id, next);
    }
    await runBulk('Failed to update tags', [...updates.keys()], (id) =>
      actions.updateTags(id, updates.get(id)!),
    );
    setBulkTagsOpen(false);
  };

  const handleBulkDelete = async () => {
    const ids = [...selection.selectedIds];
    const failed = await runBulk(`Failed to delete ${noun[1]}`, ids, actions.deleteItem);
    setBulkDeleteOpen(false);
    if (failed === 0) selection.exit();
  };

  const lastActive = library.lastActive;
  const shownName = (target: { id: string; name: string } | null) =>
    target ? labeledName(items.find((item) => item.id === target.id) ?? target) : '';

  return (
    <>
      {beforeToolbar}

      <VaultToolbar
        noun={noun}
        totalCount={library.totalCount}
        filteredCount={library.sortedItems.length}
        isFiltered={library.isFiltered}
        sortMode={library.sortMode}
        onSortChange={library.handleSortChange}
        lastActive={
          lastActive
            ? { id: lastActive.id, name: labeledName(lastActive), avatar: renderAvatar(lastActive) }
            : undefined
        }
        onContinue={actions.open}
        isSelecting={selection.isSelecting}
        onToggleSelecting={selection.isSelecting ? selection.exit : selection.start}
      />

      {library.totalCount > 0 && (
        <VaultTagFilter
          tagCounts={library.tagCounts}
          selectedTags={library.selectedTags}
          onToggle={library.toggleTag}
          onClear={library.clearTags}
        />
      )}

      <VaultGrid
        isLoading={isLoading}
        noun={noun}
        pageSize={library.pageSize}
        sortedItems={library.sortedItems}
        visibleItems={library.visibleItems}
        searchQuery={library.searchQuery}
        isFiltered={library.isFiltered}
        safeCurrentPage={library.safeCurrentPage}
        totalPages={library.totalPages}
        onPageChange={library.setCurrentPage}
        leadingCard={!selection.isSelecting && !library.isFiltered && library.safeCurrentPage === 1 && leadingCard}
        emptyCard={emptyCard}
        renderSkeleton={renderSkeleton}
        emptyIcon={emptyIcon}
        emptyMessage={emptyMessage}
        emptyAction={emptyAction}
        renderItem={(item) =>
          renderCard(item, {
            isSelecting: selection.isSelecting,
            isSelected: selection.selectedIds.has(item.id),
            onToggleSelect: selection.toggle,
            onToggleFavorite: toggleFavorite,
            onRequestDuplicate: (id, name) => setCopyTarget({ id, name }),
            onRequestDelete: (id, name) => setDeleteTarget({ id, name }),
            onTagClick: library.addTag,
          })
        }
      />

      {selection.isSelecting && (
        <VaultBulkBar
          selectedCount={selectedCount}
          visibleCount={library.sortedItems.length}
          allVisibleSelected={selection.allVisibleSelected}
          allSelectedAreFavorites={allSelectedAreFavorites}
          isBusy={isBulkBusy || actions.isBulkExporting}
          isExporting={actions.isBulkExporting}
          onSelectAll={selection.selectAll}
          onClear={selection.clear}
          onFavorite={handleBulkFavorite}
          onTags={() => setBulkTagsOpen(true)}
          onExport={() => actions.bulkExport(selection.selectedItems.map((item) => item.id))}
          onDelete={() => setBulkDeleteOpen(true)}
          onDone={selection.exit}
        />
      )}

      {bulkTagsOpen && (
        <BulkTagsDialog
          items={selection.selectedItems}
          noun={noun}
          libraryTags={libraryTags}
          isBusy={isBulkBusy}
          onApply={(add, remove) => void handleBulkTags(add, remove)}
          onCancel={() => setBulkTagsOpen(false)}
        />
      )}

      <ConfirmDialog
        open={bulkDeleteOpen}
        title={`Delete ${countLabel}?`}
        message={deleteText}
        warning={agentNote.warning}
        confirmLabel={isBulkBusy ? 'Deleting…' : deleteLabel}
        variant="danger"
        onConfirm={() => {
          if (!isBulkBusy) void handleBulkDelete();
        }}
        onCancel={() => {
          if (!isBulkBusy) setBulkDeleteOpen(false);
        }}
      />

      <ConfirmDialog
        open={deleteTarget !== null}
        title={`Delete “${shownName(deleteTarget)}”?`}
        message={deleteText}
        warning={agentNote.warning}
        confirmLabel={deleteLabel}
        variant="danger"
        onConfirm={() =>
          void runConfirm(deleteTarget, `Failed to delete ${noun[0]}`, async (target) => {
            await actions.deleteItem(target.id);
            setDeleteTarget(null);
          })
        }
        onCancel={() => setDeleteTarget(null)}
      />

      <ConfirmDialog
        open={copyTarget !== null}
        title={`Copy ${capitalize(noun[0])}?`}
        message={`Create a copy of “${shownName(copyTarget)}”?`}
        confirmLabel="Copy"
        onConfirm={() =>
          void runConfirm(copyTarget, `Failed to copy ${noun[0]}`, async (target) => {
            await actions.duplicateItem(target.id, `${target.name} (Copy)`);
            setCopyTarget(null);
          })
        }
        onCancel={() => setCopyTarget(null)}
      />
    </>
  );
}
