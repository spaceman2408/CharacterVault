import { ArrowRight, ArrowUpDown, CheckSquare } from 'lucide-react';
import type { VaultSortMode } from './types';

const SORT_OPTIONS: { mode: VaultSortMode; label: string; title: string }[] = [
  { mode: 'name', label: 'Name', title: 'Sort A–Z by name' },
  { mode: 'recent', label: 'Recent', title: 'Recently opened first' },
  { mode: 'created', label: 'Created', title: 'Newest created or imported first' },
];

export interface VaultToolbarProps {
  noun: [singular: string, plural: string];
  totalCount: number;
  filteredCount: number;
  isFiltered: boolean;
  sortMode: VaultSortMode;
  onSortChange: (mode: VaultSortMode) => void;
  lastActive?: { id: string; name: string; avatar: React.ReactNode };
  onContinue?: (id: string) => void;
  isSelecting: boolean;
  onToggleSelecting: () => void;
}

export function VaultToolbar({
  noun,
  totalCount,
  filteredCount,
  isFiltered,
  sortMode,
  onSortChange,
  lastActive,
  onContinue,
  isSelecting,
  onToggleSelecting,
}: VaultToolbarProps): React.ReactElement | null {
  if (totalCount === 0) return null;
  const countNoun = totalCount === 1 ? noun[0] : noun[1];

  return (
    <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-4 mb-8">
      <div>
        <h2 className="text-2xl font-bold tracking-tight text-fg">Library</h2>
        <p className="text-fg-muted text-sm mt-1">
          {isFiltered
            ? `${filteredCount} of ${totalCount} ${countNoun}`
            : `${totalCount} ${countNoun} stored locally`}
        </p>
      </div>

      <div className="flex flex-wrap items-center justify-end gap-2 sm:gap-3">
        <button
          type="button"
          onClick={onToggleSelecting}
          aria-pressed={isSelecting}
          title={isSelecting ? 'Exit selection (Esc)' : `Select multiple ${noun[1]}`}
          className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-2 text-xs font-medium shadow-xs transition-colors ${
            isSelecting
              ? 'border-accent bg-accent text-accent-fg'
              : 'border-border bg-surface text-fg-muted hover:text-fg hover:bg-accent-soft'
          }`}
        >
          <CheckSquare className="w-3.5 h-3.5" />
          {isSelecting ? 'Done' : 'Select'}
        </button>

        <div className="inline-flex items-center gap-1 rounded-full border border-border bg-surface p-1 shadow-xs">
          <ArrowUpDown className="w-3.5 h-3.5 text-fg-subtle ml-2" />
          {SORT_OPTIONS.map(({ mode, label, title }) => (
            <button
              key={mode}
              type="button"
              onClick={() => onSortChange(mode)}
              title={title}
              className={`px-2.5 py-1 rounded-full text-xs font-medium transition-colors ${
                sortMode === mode
                  ? 'bg-accent text-accent-fg'
                  : 'text-fg-muted hover:text-fg hover:bg-accent-soft'
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        {!isFiltered && !isSelecting && lastActive && onContinue && (
          <button
            type="button"
            onClick={() => onContinue(lastActive.id)}
            title={`Continue ${lastActive.name}`}
            aria-label={`Continue ${lastActive.name}`}
            className="group inline-flex items-center gap-2 rounded-full border border-border bg-surface p-1 pr-3 text-xs font-medium text-fg shadow-xs transition-colors hover:border-accent/40 hover:bg-accent-soft hover:text-accent"
          >
            <span className="relative h-6 w-6 shrink-0 overflow-hidden rounded-full border border-border bg-muted">
              {lastActive.avatar}
            </span>
            <span className="max-w-36 truncate">{lastActive.name}</span>
            <ArrowRight className="w-3.5 h-3.5 shrink-0 text-fg-subtle transition-transform group-hover:translate-x-0.5 group-hover:text-accent" />
          </button>
        )}
      </div>
    </div>
  );
}
