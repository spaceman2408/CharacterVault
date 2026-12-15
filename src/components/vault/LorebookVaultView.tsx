/**
 * Lorebook tab content for the home vault.
 */

import React, { useEffect, useMemo, useState } from 'react';
import {
  Book,
  Check,
  CheckSquare,
  Copy,
  Download,
  Loader2,
  Plus,
  Trash2,
  User,
  Users,
} from 'lucide-react';
import type { CharacterListItem, LorebookListItem } from '../../db/characterTypes';
import { useCharacterContext, useLorebookContext } from '../../context';
import { lorebookAttachmentService } from '../../services/LorebookAttachmentService';
import { showEphemeralToast } from '../../utils/ephemeralToast';
import { ConfirmDialog } from '../ui/ConfirmDialog';
import { useVaultSelection } from './useVaultSelection';
import { VaultBulkBar } from './VaultBulkBar';
import { BulkTagsDialog } from './BulkTagsDialog';

function formatRelative(iso?: string): string {
  if (!iso) return '—';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '—';
  const diff = Date.now() - date.getTime();
  const mins = Math.floor(diff / 60_000);
  if (mins < 1) return 'just now';
  if (mins < 60) return `${mins}m ago`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.floor(hours / 24);
  if (days < 30) return `${days}d ago`;
  return date.toLocaleDateString();
}

function LinkedCharactersOnCard({
  characters,
  onOpenCharacter,
}: {
  characters: CharacterListItem[];
  onOpenCharacter: (characterId: string) => void;
}): React.ReactElement | null {
  if (characters.length === 0) return null;

  const preview = characters.slice(0, 3);
  const extra = characters.length - preview.length;
  const names = characters
    .slice(0, 2)
    .map((item) => item.name || 'Untitled')
    .join(', ');

  return (
    <div className="mt-2.5 flex items-center gap-2">
      <Users className="h-3 w-3 shrink-0 text-fg-subtle" />
      <div className="flex shrink-0 -space-x-1.5">
        {preview.map((character) => (
          <button
            key={character.id}
            type="button"
            title={`Open ${character.name || 'character'}`}
            onClick={(event) => {
              event.stopPropagation();
              onOpenCharacter(character.id);
            }}
            className="relative h-6 w-6 overflow-hidden rounded-full border border-surface bg-muted ring-1 ring-border transition-transform hover:z-10 hover:scale-110"
          >
            {character.thumbnailData ? (
              <img
                src={character.thumbnailData}
                alt=""
                className="h-full w-full object-cover"
              />
            ) : (
              <span className="flex h-full w-full items-center justify-center text-fg-subtle">
                <User className="h-3 w-3" />
              </span>
            )}
          </button>
        ))}
        {extra > 0 && (
          <span className="relative flex h-6 w-6 items-center justify-center rounded-full border border-surface bg-muted text-[9px] font-semibold text-fg-muted ring-1 ring-border">
            +{extra}
          </span>
        )}
      </div>
      <p className="min-w-0 truncate text-[11px] text-fg-muted">
        {names}
        {characters.length > 2 ? ` +${characters.length - 2}` : ''}
      </p>
    </div>
  );
}

export function LorebookVaultView({
  searchQuery,
  onRequestCreate,
  onBulkExport,
  isBulkExporting,
}: {
  searchQuery: string;
  onRequestCreate: () => void;
  onBulkExport: (ids: string[]) => void;
  isBulkExporting: boolean;
}): React.ReactElement {
  const {
    lorebookListItems,
    isLoading,
    openLorebook,
    deleteLorebook,
    duplicateLorebook,
    exportLorebook,
    updateLorebook,
  } = useLorebookContext();
  const { characterListItems, openCharacter } = useCharacterContext();

  const [linksByBook, setLinksByBook] = useState<Record<string, string[]>>({});
  const [pendingDelete, setPendingDelete] = useState<LorebookListItem | null>(null);

  useEffect(() => {
    let cancelled = false;
    void lorebookAttachmentService.listLinkedCharacterIdsByLorebook().then((map) => {
      if (!cancelled) setLinksByBook(map);
    }).catch((err) => {
      console.error('Failed to load lorebook links:', err);
      if (!cancelled) setLinksByBook({});
    });
    return () => {
      cancelled = true;
    };
  }, [lorebookListItems]);

  const charactersById = useMemo(() => {
    const map = new Map<string, CharacterListItem>();
    for (const item of characterListItems) {
      map.set(item.id, item);
    }
    return map;
  }, [characterListItems]);

  const linkedByBook = useMemo(() => {
    const result = new Map<string, CharacterListItem[]>();
    for (const [lorebookId, characterIds] of Object.entries(linksByBook)) {
      const linked = characterIds
        .map((id) => charactersById.get(id))
        .filter((item): item is CharacterListItem => item != null)
        .sort((a, b) => a.name.localeCompare(b.name, undefined, { sensitivity: 'base' }));
      if (linked.length > 0) result.set(lorebookId, linked);
    }
    return result;
  }, [linksByBook, charactersById]);

  const handleOpen = async (id: string) => {
    // openLorebook drops any open character payload (exclusive workspace)
    await openLorebook(id);
  };

  const filtered = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return lorebookListItems;
    return lorebookListItems.filter((item) => {
      if (
        item.name.toLowerCase().includes(q) ||
        (item.description || '').toLowerCase().includes(q) ||
        item.tags.some((tag) => tag.toLowerCase().includes(q))
      ) {
        return true;
      }
      const linked = linkedByBook.get(item.id);
      return Boolean(linked?.some((character) => character.name.toLowerCase().includes(q)));
    });
  }, [lorebookListItems, searchQuery, linkedByBook]);

  const selection = useVaultSelection(filtered, lorebookListItems);
  const [bulkDeleteOpen, setBulkDeleteOpen] = useState(false);
  const [bulkTagsOpen, setBulkTagsOpen] = useState(false);
  const [isBulkBusy, setIsBulkBusy] = useState(false);

  const libraryTags = useMemo(() => {
    const seen = new Map<string, string>();
    for (const item of lorebookListItems) {
      for (const tag of item.tags) {
        if (!seen.has(tag.toLowerCase())) seen.set(tag.toLowerCase(), tag);
      }
    }
    return [...seen.values()].sort((a, b) => a.localeCompare(b, undefined, { sensitivity: 'base' }));
  }, [lorebookListItems]);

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

  const handleBulkTags = async (add: string[], remove: string[]) => {
    const removeSet = new Set(remove);
    const updates = new Map<string, string[]>();
    for (const item of selection.selectedItems) {
      const current = item.tags;
      const next = current.filter((tag) => !removeSet.has(tag));
      const lowered = new Set(next.map((tag) => tag.toLowerCase()));
      for (const tag of add) {
        if (lowered.has(tag.toLowerCase())) continue;
        lowered.add(tag.toLowerCase());
        next.push(tag);
      }
      if (next.length !== current.length || next.some((tag, i) => tag !== current[i])) {
        updates.set(item.id, next);
      }
    }
    await runBulk('Failed to update tags', [...updates.keys()], (id) =>
      updateLorebook(id, { tags: updates.get(id)! }),
    );
    setBulkTagsOpen(false);
  };

  const handleBulkDelete = async () => {
    const ids = [...selection.selectedIds];
    const failed = await runBulk('Failed to delete lorebooks', ids, deleteLorebook);
    setBulkDeleteOpen(false);
    if (failed === 0) selection.exit();
  };

  const handleDelete = async (item: LorebookListItem) => {
    setPendingDelete(item);
  };

  const handleConfirmDelete = async () => {
    if (!pendingDelete) return;
    const id = pendingDelete.id;
    setPendingDelete(null);
    try {
      await deleteLorebook(id);
    } catch (error) {
      console.error('Failed to delete lorebook:', error);
      showEphemeralToast({ type: 'error', title: 'Delete failed', message: 'The lorebook could not be deleted.' });
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between text-sm text-fg-muted">
        <span>
          {filtered.length === lorebookListItems.length
            ? `${lorebookListItems.length} lorebook${lorebookListItems.length === 1 ? '' : 's'}`
            : `${filtered.length} of ${lorebookListItems.length}`}
        </span>
        {lorebookListItems.length > 0 && (
          <button
            type="button"
            onClick={selection.isSelecting ? selection.exit : selection.start}
            aria-pressed={selection.isSelecting}
            title={selection.isSelecting ? 'Exit selection (Esc)' : 'Select multiple lorebooks'}
            className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-medium shadow-xs transition-colors ${
              selection.isSelecting
                ? 'border-accent bg-accent text-accent-fg'
                : 'border-border bg-surface text-fg-muted hover:text-fg hover:bg-accent-soft'
            }`}
          >
            <CheckSquare className="h-3.5 w-3.5" />
            {selection.isSelecting ? 'Done' : 'Select'}
          </button>
        )}
      </div>

      {isLoading ? (
        <div className="flex justify-center py-16">
          <Loader2 className="h-8 w-8 animate-spin text-fg-subtle" />
        </div>
      ) : filtered.length === 0 ? (
        <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-border px-6 py-16 text-center">
          <Book className="mb-3 h-12 w-12 text-fg-subtle opacity-50" />
          <p className="text-sm font-medium text-fg-muted">
            {searchQuery ? 'No lorebooks match your search' : 'No lorebooks yet'}
          </p>
          <p className="mt-1 max-w-sm text-xs text-fg-subtle">
            Create a standalone world info book or import a SillyTavern lorebook JSON. Books are not
            tied to a character unless you attach them later.
          </p>
          {!searchQuery && (
            <button
              type="button"
              onClick={onRequestCreate}
              className="mt-4 inline-flex items-center gap-2 rounded-xl bg-accent px-4 py-2 text-sm font-medium text-accent-fg"
            >
              <Plus className="h-4 w-4" />
              New Lorebook
            </button>
          )}
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {filtered.map((item) => {
            const isSelected = selection.selectedIds.has(item.id);
            return (
              <article
                key={item.id}
                onClick={(event) => {
                  if (selection.isSelecting) selection.toggle(item.id, event.shiftKey);
                }}
                role={selection.isSelecting ? 'checkbox' : undefined}
                aria-checked={selection.isSelecting ? isSelected : undefined}
                className={`group relative flex flex-col rounded-2xl border bg-surface p-4 shadow-sm transition-colors ${
                  selection.isSelecting ? 'cursor-pointer select-none' : ''
                } ${isSelected ? 'border-accent ring-2 ring-accent' : 'border-border hover:border-accent/40'}`}
              >
                {selection.isSelecting && (
                  <span
                    aria-hidden="true"
                    className={`absolute top-3 right-3 flex h-5 w-5 items-center justify-center rounded-md border-2 transition-colors ${
                      isSelected ? 'border-accent bg-accent text-accent-fg' : 'border-border-strong bg-surface'
                    }`}
                  >
                    {isSelected && <Check className="h-3.5 w-3.5" strokeWidth={3} />}
                  </span>
                )}
                <button
                  type="button"
                  onClick={() => {
                    if (!selection.isSelecting) void handleOpen(item.id);
                  }}
                  className="min-w-0 flex-1 text-left"
                >
                  <div className="mb-2 flex items-start gap-3">
                    <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-border bg-muted">
                      <Book className="h-5 w-5 text-accent" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <h3 className="truncate text-sm font-semibold text-fg group-hover:text-accent">
                        {item.name}
                      </h3>
                      <p className="mt-0.5 line-clamp-2 text-xs text-fg-muted">
                        {item.description || 'No description'}
                      </p>
                    </div>
                  </div>
                  <div className="flex flex-wrap gap-x-3 gap-y-1 text-[11px] text-fg-subtle">
                    <span>
                      {item.entryCount} entr{item.entryCount === 1 ? 'y' : 'ies'}
                    </span>
                    <span>{item.totalTokens.toLocaleString()} tokens</span>
                    <span>Updated {formatRelative(item.updatedAt)}</span>
                  </div>
                </button>
                <div className={selection.isSelecting ? 'pointer-events-none' : undefined}>
                  <LinkedCharactersOnCard
                    characters={linkedByBook.get(item.id) ?? []}
                    onOpenCharacter={(characterId) => void openCharacter(characterId)}
                  />
                </div>
                <div
                  className={`mt-3 flex items-center gap-1 border-t border-border pt-3 ${
                    selection.isSelecting ? 'invisible' : ''
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => void exportLorebook(item.id)}
                    className="rounded-lg p-2 text-fg-muted hover:bg-hover hover:text-fg"
                    title="Export"
                  >
                    <Download className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => void duplicateLorebook(item.id, `${item.name} (Copy)`)}
                    className="rounded-lg p-2 text-fg-muted hover:bg-hover hover:text-fg"
                    title="Duplicate"
                  >
                    <Copy className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleDelete(item)}
                    className="ml-auto rounded-lg p-2 text-fg-muted hover:bg-danger-soft hover:text-danger"
                    title="Delete"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </article>
            );
          })}
        </div>
      )}
      {selection.isSelecting && (
        <VaultBulkBar
          selectedCount={selection.selectedIds.size}
          visibleCount={filtered.length}
          allVisibleSelected={selection.allVisibleSelected}
          isBusy={isBulkBusy || isBulkExporting}
          isExporting={isBulkExporting}
          onSelectAll={selection.selectAll}
          onClear={selection.clear}
          onTags={() => setBulkTagsOpen(true)}
          onExport={() => onBulkExport(selection.selectedItems.map((item) => item.id))}
          onDelete={() => setBulkDeleteOpen(true)}
          onDone={selection.exit}
        />
      )}
      {bulkTagsOpen && (
        <BulkTagsDialog
          items={selection.selectedItems}
          noun={['lorebook', 'lorebooks']}
          libraryTags={libraryTags}
          isBusy={isBulkBusy}
          onApply={(add, remove) => void handleBulkTags(add, remove)}
          onCancel={() => setBulkTagsOpen(false)}
        />
      )}
      <ConfirmDialog
        open={bulkDeleteOpen}
        title={`Delete ${selection.selectedIds.size} ${selection.selectedIds.size === 1 ? 'lorebook' : 'lorebooks'}?`}
        message="They're detached from any characters, and their snapshots and chats are deleted. This can't be undone."
        confirmLabel={isBulkBusy ? 'Deleting…' : 'Delete'}
        variant="danger"
        onConfirm={() => {
          if (!isBulkBusy) void handleBulkDelete();
        }}
        onCancel={() => {
          if (!isBulkBusy) setBulkDeleteOpen(false);
        }}
      />
      <ConfirmDialog
        open={pendingDelete !== null}
        title={`Delete lorebook "${pendingDelete?.name ?? ''}"?`}
        message="This cannot be undone."
        variant="danger"
        onConfirm={() => void handleConfirmDelete()}
        onCancel={() => setPendingDelete(null)}
      />
    </div>
  );
}
