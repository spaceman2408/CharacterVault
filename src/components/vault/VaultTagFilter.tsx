import { useState } from 'react';
import { Tags, X } from 'lucide-react';
import type { TagCount } from './vaultLibrary';

const COLLAPSED_LIMIT = 12;

export interface VaultTagFilterProps {
  tagCounts: TagCount[];
  selectedTags: string[];
  onToggle: (tag: string) => void;
  onClear: () => void;
}

export function VaultTagFilter({
  tagCounts,
  selectedTags,
  onToggle,
  onClear,
}: VaultTagFilterProps): React.ReactElement | null {
  const [expanded, setExpanded] = useState(false);
  if (tagCounts.length === 0 && selectedTags.length === 0) return null;

  const selectedKeys = new Set(selectedTags.map((tag) => tag.toLowerCase()));
  const countByKey = new Map(tagCounts.map((entry) => [entry.tag.toLowerCase(), entry.count]));
  const selected = selectedTags.map((tag) => ({ tag, count: countByKey.get(tag.toLowerCase()) ?? 0 }));
  const unselected = tagCounts.filter((entry) => !selectedKeys.has(entry.tag.toLowerCase()));
  const shownUnselected = expanded ? unselected : unselected.slice(0, Math.max(0, COLLAPSED_LIMIT - selected.length));
  const hiddenCount = unselected.length - shownUnselected.length;

  const pill = (entry: TagCount, isOn: boolean) => (
    <button
      key={entry.tag.toLowerCase()}
      type="button"
      onClick={() => onToggle(entry.tag)}
      aria-pressed={isOn}
      className={`inline-flex max-w-48 items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-medium transition-colors touch-manipulation ${
        isOn
          ? 'border-accent bg-accent text-accent-fg'
          : 'border-border bg-surface text-fg-muted hover:border-accent/40 hover:bg-accent-soft hover:text-accent'
      }`}
    >
      <span className="truncate">{entry.tag}</span>
      <span className={`tabular-nums ${isOn ? 'opacity-80' : 'text-fg-subtle'}`}>{entry.count}</span>
    </button>
  );

  return (
    <div role="group" aria-label="Filter by tag" className="-mt-4 mb-8 flex flex-wrap items-center gap-1.5">
      <Tags className="mr-1 h-3.5 w-3.5 shrink-0 text-fg-subtle" aria-hidden="true" />
      {selected.map((entry) => pill(entry, true))}
      {shownUnselected.map((entry) => pill(entry, false))}
      {(hiddenCount > 0 || expanded) && (
        <button
          type="button"
          onClick={() => setExpanded((prev) => !prev)}
          className="rounded-full px-2.5 py-1 text-xs font-medium text-fg-muted transition-colors hover:text-accent"
        >
          {expanded ? 'Show less' : `+${hiddenCount} more`}
        </button>
      )}
      {selected.length > 0 && (
        <button
          type="button"
          onClick={onClear}
          className="inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-medium text-fg-muted transition-colors hover:text-danger"
        >
          <X className="h-3 w-3" />
          Clear
        </button>
      )}
    </div>
  );
}
