import React, { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Plus, Undo2, X } from 'lucide-react';
import type { CharacterListItem } from '../../db';

export interface BulkTagsDialogProps {
  items: CharacterListItem[];
  libraryTags: string[];
  isBusy: boolean;
  onApply: (add: string[], remove: string[]) => void;
  onCancel: () => void;
}

function parseTags(raw: string): string[] {
  return raw
    .split(',')
    .map((tag) => tag.trim())
    .filter(Boolean);
}

export function BulkTagsDialog({
  items,
  libraryTags,
  isBusy,
  onApply,
  onCancel,
}: BulkTagsDialogProps): React.ReactElement {
  const [draft, setDraft] = useState('');
  const [toAdd, setToAdd] = useState<string[]>([]);
  const [toRemove, setToRemove] = useState<Set<string>>(() => new Set());
  const onCancelRef = useRef(onCancel);

  useEffect(() => {
    onCancelRef.current = onCancel;
  }, [onCancel]);

  useEffect(() => {
    const handleKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        event.stopPropagation();
        onCancelRef.current();
      }
    };
    document.addEventListener('keydown', handleKey, true);
    return () => document.removeEventListener('keydown', handleKey, true);
  }, []);

  const tagCounts = useMemo(() => {
    const counts = new Map<string, number>();
    for (const item of items) {
      for (const tag of new Set(item.tags ?? [])) counts.set(tag, (counts.get(tag) ?? 0) + 1);
    }
    return [...counts.entries()].sort(
      (a, b) => b[1] - a[1] || a[0].localeCompare(b[0], undefined, { sensitivity: 'base' }),
    );
  }, [items]);

  const addDraft = () => {
    const parsed = parseTags(draft);
    if (parsed.length === 0) return;
    setToAdd((prev) => {
      const seen = new Set(prev.map((tag) => tag.toLowerCase()));
      const next = [...prev];
      for (const tag of parsed) {
        if (seen.has(tag.toLowerCase())) continue;
        seen.add(tag.toLowerCase());
        next.push(tag);
      }
      return next;
    });
    setToRemove((prev) => {
      const lowered = new Set(parsed.map((tag) => tag.toLowerCase()));
      const next = new Set([...prev].filter((tag) => !lowered.has(tag.toLowerCase())));
      return next.size === prev.size ? prev : next;
    });
    setDraft('');
  };

  const toggleRemove = (tag: string) => {
    setToRemove((prev) => {
      const next = new Set(prev);
      if (next.has(tag)) next.delete(tag);
      else next.add(tag);
      return next;
    });
  };

  const pendingAdd = [...toAdd, ...parseTags(draft)];
  const hasChanges = pendingAdd.length > 0 || toRemove.size > 0;
  const count = items.length;

  return createPortal(
    <div
      className="fixed inset-0 z-100 flex items-center justify-center bg-overlay p-4 backdrop-blur-sm"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget && !isBusy) onCancel();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Edit tags"
        className="w-full max-w-md rounded-2xl border border-border bg-surface p-5 shadow-xl"
      >
        <h2 className="text-base font-semibold text-fg">
          Tags for {count} {count === 1 ? 'character' : 'characters'}
        </h2>

        <form
          className="mt-4 flex gap-2"
          onSubmit={(event) => {
            event.preventDefault();
            addDraft();
          }}
        >
          <input
            autoFocus
            list="bulk-tag-suggestions"
            value={draft}
            onChange={(event) => setDraft(event.target.value)}
            placeholder="Add tags, comma separated"
            className="min-w-0 flex-1 rounded-xl border border-border bg-bg px-3 py-2 text-sm text-fg placeholder:text-fg-subtle focus:border-accent focus:outline-none"
          />
          <datalist id="bulk-tag-suggestions">
            {libraryTags.map((tag) => (
              <option key={tag} value={tag} />
            ))}
          </datalist>
          <button
            type="submit"
            disabled={!draft.trim()}
            aria-label="Add tag"
            className="inline-flex items-center rounded-xl border border-border px-3 text-fg-muted transition-colors hover:bg-accent-soft hover:text-accent disabled:opacity-40"
          >
            <Plus className="h-4 w-4" />
          </button>
        </form>

        {toAdd.length > 0 && (
          <div className="mt-3 flex flex-wrap gap-1.5">
            {toAdd.map((tag) => (
              <span
                key={tag}
                className="inline-flex items-center gap-1 rounded-md border border-success/30 bg-success-soft px-2 py-0.5 text-xs font-medium text-success-soft-fg"
              >
                + {tag}
                <button
                  type="button"
                  onClick={() => setToAdd((prev) => prev.filter((t) => t !== tag))}
                  aria-label={`Don't add ${tag}`}
                  className="rounded hover:opacity-70"
                >
                  <X className="h-3 w-3" />
                </button>
              </span>
            ))}
          </div>
        )}

        {tagCounts.length > 0 && (
          <div className="mt-4">
            <p className="mb-2 text-xs font-medium text-fg-subtle">Current tags</p>
            <div className="flex max-h-48 flex-wrap gap-1.5 overflow-y-auto">
              {tagCounts.map(([tag, n]) => {
                const removing = toRemove.has(tag);
                return (
                  <button
                    key={tag}
                    type="button"
                    onClick={() => toggleRemove(tag)}
                    title={removing ? 'Keep' : 'Remove from all selected'}
                    className={`inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-xs font-medium transition-colors ${
                      removing
                        ? 'border-danger/40 bg-danger-soft text-danger-soft-fg line-through'
                        : 'border-accent/25 bg-accent-soft text-accent hover:border-danger/40 hover:text-danger'
                    }`}
                  >
                    {tag}
                    {count > 1 && <span className="tabular-nums opacity-60 no-underline">{n}/{count}</span>}
                    {removing ? <Undo2 className="h-3 w-3" /> : <X className="h-3 w-3" />}
                  </button>
                );
              })}
            </div>
          </div>
        )}

        <div className="mt-5 flex justify-end gap-2">
          <button
            type="button"
            onClick={onCancel}
            disabled={isBusy}
            className="rounded-xl border border-border px-3 py-2 text-sm font-medium text-fg-muted transition-colors hover:bg-hover hover:text-fg"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={() => onApply(pendingAdd, [...toRemove])}
            disabled={!hasChanges || isBusy}
            className="rounded-xl bg-accent px-3 py-2 text-sm font-medium text-accent-fg transition-opacity hover:opacity-90 disabled:opacity-40"
          >
            Apply
          </button>
        </div>
      </div>
    </div>,
    document.body,
  );
}
