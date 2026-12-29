import { ChevronLeft, ChevronRight } from 'lucide-react';
import { getVisiblePageNumbers } from './utils';

export interface VaultGridProps<T extends { id: string }> {
  isLoading: boolean;
  noun: [singular: string, plural: string];
  pageSize: number;
  sortedItems: T[];
  visibleItems: T[];
  searchQuery: string;
  isFiltered: boolean;
  safeCurrentPage: number;
  totalPages: number;
  onPageChange: (page: number | ((prev: number) => number)) => void;
  gridClassName?: string;
  /** Extra card shown before the items. Not counted. */
  leadingCard?: React.ReactNode;
  /** Sits beside `leadingCard` in an empty library, replacing the empty message. */
  emptyCard?: React.ReactNode;
  renderItem: (item: T) => React.ReactNode;
  renderSkeleton: (index: number) => React.ReactNode;
  emptyIcon: React.ReactNode;
  emptyMessage: string;
  emptyAction?: React.ReactNode;
}

export function VaultGrid<T extends { id: string }>({
  isLoading,
  noun,
  pageSize,
  sortedItems,
  visibleItems,
  searchQuery,
  isFiltered,
  safeCurrentPage,
  totalPages,
  onPageChange,
  gridClassName = 'grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-3 sm:gap-5 md:gap-6',
  leadingCard,
  emptyCard,
  renderItem,
  renderSkeleton,
  emptyIcon,
  emptyMessage,
  emptyAction,
}: VaultGridProps<T>): React.ReactElement {
  if (isLoading) {
    return (
      <div className={gridClassName}>
        {[...Array(pageSize)].map((_, i) => renderSkeleton(i))}
      </div>
    );
  }

  if (sortedItems.length === 0 && leadingCard && emptyCard) {
    return (
      <div className="mx-auto grid max-w-xl grid-cols-2 gap-3 py-6 sm:gap-6">
        {leadingCard}
        {emptyCard}
      </div>
    );
  }

  if (sortedItems.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center py-24 text-center">
        <div className="w-24 h-24 bg-muted rounded-full flex items-center justify-center mb-6 border border-border">
          {emptyIcon}
        </div>
        <h3 className="text-lg font-medium text-fg">No {noun[1]} found</h3>
        <p className="text-fg-muted mt-2 mb-8 max-w-sm">
          {searchQuery.trim()
            ? `No results for “${searchQuery}”`
            : isFiltered
              ? 'Nothing has all the selected tags.'
              : emptyMessage}
        </p>
        {!isFiltered && emptyAction}
      </div>
    );
  }

  const totalCount = sortedItems.length;
  const rangeStart = totalCount === 0 ? 0 : (safeCurrentPage - 1) * pageSize + 1;
  const rangeEnd = Math.min(rangeStart + visibleItems.length - 1, totalCount);
  const pageNumbers = getVisiblePageNumbers(safeCurrentPage, totalPages);

  const goToPage = (page: number | ((prev: number) => number)) => {
    onPageChange(page);
    requestAnimationFrame(() => {
      document.getElementById('vault-grid-top')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    });
  };

  const pagination = (label: string) => (
    <nav aria-label={label} className="flex flex-wrap items-center justify-center gap-1.5">
      <button
        type="button"
        onClick={() => goToPage((prev) => Math.max(1, prev - 1))}
        disabled={safeCurrentPage === 1}
        aria-label="Go to previous page"
        className="inline-flex items-center gap-1 px-3 py-2 bg-surface border border-border rounded-full hover:border-accent/40 hover:bg-accent-soft hover:text-accent transition-all text-sm font-medium text-fg-muted disabled:opacity-40 disabled:hover:border-border disabled:hover:bg-surface disabled:hover:text-fg-muted"
      >
        <ChevronLeft className="w-4 h-4" />
        <span className="hidden sm:inline">Previous</span>
      </button>
      {pageNumbers.map((page, index) =>
        page === 'ellipsis' ? (
          <span key={`ellipsis-${index}`} aria-hidden="true" className="px-1 text-sm text-fg-subtle">
            …
          </span>
        ) : (
          <button
            key={page}
            type="button"
            onClick={() => goToPage(page)}
            disabled={page === safeCurrentPage}
            aria-label={`Go to page ${page}`}
            aria-current={page === safeCurrentPage ? 'page' : undefined}
            className={`min-w-9 px-2.5 py-2 rounded-full text-sm font-medium transition-all border ${
              page === safeCurrentPage
                ? 'bg-accent text-accent-fg border-accent shadow-sm'
                : 'bg-surface border-border text-fg-muted hover:border-accent/40 hover:bg-accent-soft hover:text-accent'
            }`}
          >
            {page}
          </button>
        )
      )}
      <button
        type="button"
        onClick={() => goToPage((prev) => Math.min(totalPages, prev + 1))}
        disabled={safeCurrentPage === totalPages}
        aria-label="Go to next page"
        className="inline-flex items-center gap-1 px-3 py-2 bg-surface border border-border rounded-full hover:border-accent/40 hover:bg-accent-soft hover:text-accent transition-all text-sm font-medium text-fg-muted disabled:opacity-40 disabled:hover:border-border disabled:hover:bg-surface disabled:hover:text-fg-muted"
      >
        <span className="hidden sm:inline">Next</span>
        <ChevronRight className="w-4 h-4" />
      </button>
    </nav>
  );

  return (
    <>
      <div id="vault-grid-top" className="scroll-mt-20" />
      {totalPages > 1 && (
        <div className="flex flex-col items-center gap-3 pb-6">
          {pagination('Library pages (top)')}
        </div>
      )}
      <div className={gridClassName}>
        {leadingCard}
        {visibleItems.map((item) => renderItem(item))}
      </div>

      {totalPages <= 1 ? (
        <p className="pt-8 pb-20 text-center text-sm text-fg-muted">
          Showing {totalCount} {totalCount === 1 ? noun[0] : noun[1]}
        </p>
      ) : (
        <div className="flex flex-col items-center gap-3 pt-8 pb-20">
          <p className="text-sm text-fg-muted" aria-live="polite">
            Showing {rangeStart}–{rangeEnd} of {totalCount} {noun[1]}
            <span className="text-fg-subtle"> · Page {safeCurrentPage} of {totalPages}</span>
          </p>
          {pagination('Library pages')}
        </div>
      )}
    </>
  );
}
