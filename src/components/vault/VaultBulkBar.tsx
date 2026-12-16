import { Download, Loader2, Star, Tags, Trash2, X } from 'lucide-react';

const barBtnClass =
  'inline-flex items-center gap-1.5 rounded-full px-2.5 sm:px-3 py-1.5 text-sm font-medium transition-colors ' +
  'disabled:opacity-40 disabled:pointer-events-none touch-manipulation';

export interface VaultBulkBarProps {
  selectedCount: number;
  visibleCount: number;
  allVisibleSelected: boolean;
  allSelectedAreFavorites?: boolean;
  isBusy: boolean;
  isExporting: boolean;
  onSelectAll: () => void;
  onClear: () => void;
  onFavorite?: () => void;
  onTags: () => void;
  onExport: () => void;
  onDelete: () => void;
  onDone: () => void;
}

export function VaultBulkBar({
  selectedCount,
  visibleCount,
  allVisibleSelected,
  allSelectedAreFavorites = false,
  isBusy,
  isExporting,
  onSelectAll,
  onClear,
  onFavorite,
  onTags,
  onExport,
  onDelete,
  onDone,
}: VaultBulkBarProps): React.ReactElement {
  const none = selectedCount === 0;
  const disabled = none || isBusy;

  return (
    <div className="fixed inset-x-0 bottom-4 z-40 flex justify-center px-3 pointer-events-none">
      <div
        role="toolbar"
        aria-label="Bulk actions"
        className="pointer-events-auto flex max-w-full flex-wrap items-center justify-center gap-1 rounded-2xl border border-border bg-surface/95 p-1.5 shadow-2xl backdrop-blur-sm animate-in slide-in-from-bottom-2"
      >
        <span className="px-2 sm:px-2.5 text-sm font-semibold tabular-nums text-fg" aria-live="polite">
          {selectedCount} selected
        </span>
        <button
          type="button"
          onClick={allVisibleSelected ? onClear : onSelectAll}
          disabled={isBusy || visibleCount === 0}
          className={`${barBtnClass} text-fg-muted hover:bg-accent-soft hover:text-accent`}
        >
          {allVisibleSelected ? (
            'Clear'
          ) : (
            <>
              <span className="sm:hidden">All</span>
              <span className="hidden sm:inline">Select all ({visibleCount})</span>
            </>
          )}
        </button>
        <span className="mx-0.5 hidden h-5 w-px bg-border sm:block" aria-hidden="true" />
        {onFavorite && (
          <button
            type="button"
            onClick={onFavorite}
            disabled={disabled}
            aria-label={allSelectedAreFavorites && !none ? 'Unfavorite' : 'Favorite'}
            className={`${barBtnClass} text-fg-muted hover:bg-accent-soft hover:text-warning`}
          >
            <Star className={`h-4 w-4 ${allSelectedAreFavorites && !none ? 'fill-current text-warning' : ''}`} />
            <span className="hidden sm:inline">{allSelectedAreFavorites && !none ? 'Unfavorite' : 'Favorite'}</span>
          </button>
        )}
        <button
          type="button"
          onClick={onTags}
          disabled={disabled}
          aria-label="Tags"
          className={`${barBtnClass} text-fg-muted hover:bg-accent-soft hover:text-accent`}
        >
          <Tags className="h-4 w-4" />
          <span className="hidden sm:inline">Tags</span>
        </button>
        <button
          type="button"
          onClick={onExport}
          disabled={disabled}
          title="Download selected cards as a ZIP"
          aria-label="Export"
          className={`${barBtnClass} text-fg-muted hover:bg-accent-soft hover:text-accent`}
        >
          {isExporting ? <Loader2 className="h-4 w-4 animate-spin" /> : <Download className="h-4 w-4" />}
          <span className="hidden sm:inline">Export</span>
        </button>
        <button
          type="button"
          onClick={onDelete}
          disabled={disabled}
          aria-label="Delete"
          className={`${barBtnClass} text-fg-muted hover:bg-danger-soft hover:text-danger`}
        >
          <Trash2 className="h-4 w-4" />
          <span className="hidden sm:inline">Delete</span>
        </button>
        <span className="mx-0.5 hidden h-5 w-px bg-border sm:block" aria-hidden="true" />
        <button
          type="button"
          onClick={onDone}
          disabled={isBusy}
          title="Exit selection (Esc)"
          aria-label="Exit selection"
          className={`${barBtnClass} px-2 text-fg-muted hover:bg-hover hover:text-fg`}
        >
          <X className="h-4 w-4" />
        </button>
      </div>
    </div>
  );
}
