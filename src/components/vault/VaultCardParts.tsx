import { Check, Star } from 'lucide-react';

export const cardActionBtnBase =
  'inline-flex items-center justify-center min-h-9 min-w-9 sm:min-h-8 sm:min-w-8 p-2 sm:p-1.5 ' +
  'bg-surface/95 backdrop-blur-sm rounded-lg shadow-sm ' +
  'active:scale-95 transition-colors disabled:opacity-50 touch-manipulation';

export const cardActionBtnClass =
  `${cardActionBtnBase} text-fg-muted hover:bg-accent-soft hover:text-accent`;

export const cardActionBtnDangerClass =
  `${cardActionBtnBase} text-fg-muted hover:bg-danger-soft hover:text-danger`;

export function SelectionCheck({
  isSelected,
  onImage = true,
  className = '',
}: {
  isSelected: boolean;
  onImage?: boolean;
  className?: string;
}): React.ReactElement {
  const unselected = onImage ? 'border-white/80 bg-surface/70 backdrop-blur-sm' : 'border-border-strong bg-surface';
  return (
    <span
      aria-hidden="true"
      className={`flex h-6 w-6 items-center justify-center rounded-md border-2 shadow-sm transition-colors ${
        isSelected ? 'border-accent bg-accent text-accent-fg' : unselected
      } ${className}`}
    >
      {isSelected && <Check className="h-4 w-4" strokeWidth={3} />}
    </span>
  );
}

export function FavoriteButton({
  name,
  isFavorite,
  onToggle,
  className = '',
  hideUntilHover = true,
}: {
  name: string;
  isFavorite: boolean;
  onToggle: (favorite: boolean) => void;
  className?: string;
  hideUntilHover?: boolean;
}): React.ReactElement {
  return (
    <button
      type="button"
      onClick={(e) => {
        e.stopPropagation();
        onToggle(!isFavorite);
      }}
      className={`${cardActionBtnBase} ${
        isFavorite
          ? 'text-warning hover:bg-accent-soft'
          : `text-fg-muted hover:bg-accent-soft hover:text-warning ${
              hideUntilHover ? 'sm:opacity-0 sm:group-hover:opacity-100 sm:focus-visible:opacity-100' : ''
            }`
      } ${className}`}
      title={isFavorite ? 'Remove from favorites' : 'Add to favorites'}
      aria-label={isFavorite ? `Remove ${name} from favorites` : `Add ${name} to favorites`}
      aria-pressed={isFavorite}
    >
      <Star className={`w-4 h-4 sm:w-3.5 sm:h-3.5 ${isFavorite ? 'fill-current' : ''}`} />
    </button>
  );
}

export function TagChips({
  name,
  tags,
  limit = 3,
  onTagClick,
  onOverflowClick,
}: {
  name: string;
  tags: string[];
  limit?: number;
  onTagClick: (tag: string) => void;
  onOverflowClick?: (e: React.MouseEvent) => void;
}): React.ReactElement {
  const visible = tags.slice(0, limit);
  const overflow = Math.max(0, tags.length - limit);
  return (
    <>
      {visible.map((tag) => (
        <button
          key={tag}
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onTagClick(tag);
          }}
          title={`Filter library by “${tag}”`}
          className="inline-flex max-w-full items-center px-2 py-0.5 rounded-md text-[11px] font-medium bg-accent-soft text-accent border border-accent/25 truncate hover:border-accent/60 hover:bg-accent/15 transition-colors touch-manipulation"
        >
          <span className="truncate">{tag}</span>
        </button>
      ))}
      {overflow > 0 &&
        (onOverflowClick ? (
          <button
            type="button"
            onClick={onOverflowClick}
            aria-label={`Show all tags for ${name}`}
            className="inline-flex items-center px-2 py-0.5 rounded-md text-[11px] font-medium bg-muted text-fg-muted border border-border hover:text-accent hover:border-accent/40 transition-colors touch-manipulation"
          >
            +{overflow}
          </button>
        ) : (
          <span
            title={tags.slice(limit).join(', ')}
            className="inline-flex items-center px-2 py-0.5 rounded-md text-[11px] font-medium bg-muted text-fg-muted border border-border"
          >
            +{overflow}
          </span>
        ))}
    </>
  );
}
