import { ArrowUpDown, CheckSquare, Play } from 'lucide-react';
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
  searchQuery: string;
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
  searchQuery,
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
          {searchQuery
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
          className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-medium shadow-xs transition-colors ${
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

        {!searchQuery && !isSelecting && lastActive && onContinue && (
          <button
            type="button"
            onClick={() => onContinue(lastActive.id)}
            className="group flex items-center gap-3 pl-3 pr-2 py-1.5 bg-surface border border-border rounded-full hover:border-accent/40 hover:shadow-md transition-all"
          >
            <div className="text-right min-w-0">
              <p className="text-[10px] font-bold text-fg-subtle uppercase tracking-wider">
                Continue
              </p>
              <p className="text-sm font-semibold max-w-36 truncate text-fg">
                {lastActive.name}
              </p>
            </div>
            <div className="relative w-9 h-9 rounded-full overflow-hidden bg-muted border border-border shrink-0 group-hover:border-accent transition-colors">
              {lastActive.avatar}
              <div className="absolute inset-0 flex items-center justify-center bg-overlay/0 group-hover:bg-overlay/40 transition-colors">
                <Play className="w-3.5 h-3.5 text-white opacity-0 group-hover:opacity-100 fill-current transition-opacity" />
              </div>
            </div>
          </button>
        )}
      </div>
    </div>
  );
}
