import React from 'react';
import { Copy, Eye, EyeOff, Trash2 } from 'lucide-react';
import type { LorebookEntryListItemProps } from './types';
import { entryName } from '../../../utils/lorebookEntryName';

function LorebookEntryListItem({
  entry,
  tokenCount,
  isSelected,
  isContextEnabled,
  onSelect,
  onDelete,
  onDuplicate,
  onToggleContext,
  selectMode = false,
  isChecked = false,
  onToggleCheck,
}: LorebookEntryListItemProps): React.ReactElement {
  const handleDelete = (e: React.MouseEvent) => {
    e.stopPropagation();
    onDelete(entry.id);
  };
  const handleDuplicate = (e: React.MouseEvent) => {
    e.stopPropagation();
    onDuplicate(entry.id);
  };
  const handleToggleContext = (e: React.MouseEvent) => {
    e.stopPropagation();
    onToggleContext(entry.id);
  };

  const label = entryName(entry);
  const highlighted = selectMode ? isChecked : isSelected;

  return (
    <div
      data-selected={isSelected || undefined}
      onClick={() => (selectMode ? onToggleCheck?.(entry.id) : onSelect(entry.id))}
      className={`
        relative cursor-pointer rounded-xl border p-2.5 transition-colors touch-manipulation
        ${highlighted
          ? 'border-accent bg-accent-soft ring-1 ring-accent'
          : 'border-border bg-surface hover:border-accent/40 hover:bg-accent-soft/60'
        }
      `}
    >
      <div className={`flex gap-2 ${selectMode ? 'items-center' : 'items-start'}`}>
        {selectMode ? (
          <input
            type="checkbox"
            checked={isChecked}
            onChange={() => onToggleCheck?.(entry.id)}
            onClick={(e) => e.stopPropagation()}
            aria-label={`Select ${label || `entry #${entry.id}`}`}
            className="h-5 w-5 shrink-0 cursor-pointer accent-accent"
          />
        ) : null}
        <div className="min-w-0 flex-1">
          <div className="flex min-w-0 items-baseline gap-1.5">
            <span
              className={`shrink-0 tabular-nums ${
                label ? 'text-xs font-medium text-fg-muted' : 'text-sm font-medium text-fg'
              }`}
              title={`#${entry.id}`}
            >
              #{entry.id}
            </span>
            {label ? (
              <span className="truncate text-sm font-medium text-fg">{label}</span>
            ) : null}
          </div>
          <div className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-fg-muted">
            <span>
              {entry.keys.length} key{entry.keys.length !== 1 ? 's' : ''}
            </span>
            <span>{tokenCount.toLocaleString()} tokens</span>
            {!isContextEnabled ? <span className="text-fg-subtle">Hidden from context</span> : null}
          </div>
        </div>

        <div className={`shrink-0 items-center gap-0.5 ${selectMode ? 'hidden' : 'flex'}`}>
          <button
            type="button"
            onClick={handleToggleContext}
            className={`
              rounded-lg p-2 transition-colors touch-manipulation
              ${isContextEnabled && entry.enabled
                ? 'text-success hover:bg-success-soft'
                : 'text-fg-muted hover:bg-hover hover:text-fg'
              }
            `}
            title={
              !entry.enabled
                ? 'Disabled entries are not sent to AI context'
                : isContextEnabled
                  ? 'In context (click to exclude)'
                  : 'Not in context (click to include)'
            }
            aria-label={isContextEnabled ? 'Exclude from context' : 'Include in context'}
          >
            {isContextEnabled ? <Eye className="h-4 w-4" /> : <EyeOff className="h-4 w-4" />}
          </button>

          <button
            type="button"
            onClick={handleDuplicate}
            className="rounded-lg p-2 text-fg-muted transition-colors hover:bg-accent-soft hover:text-accent touch-manipulation"
            title="Duplicate entry"
            aria-label="Duplicate entry"
          >
            <Copy className="h-4 w-4" />
          </button>

          <button
            type="button"
            onClick={handleDelete}
            className="rounded-lg p-2 text-fg-muted transition-colors hover:bg-danger-soft hover:text-danger touch-manipulation"
            title="Delete entry"
            aria-label="Delete entry"
          >
            <Trash2 className="h-4 w-4" />
          </button>
        </div>
      </div>
    </div>
  );
}

export const MemoizedLorebookEntryListItem = React.memo(LorebookEntryListItem);
