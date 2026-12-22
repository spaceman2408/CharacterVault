import { Check, Loader2, Star, type LucideIcon } from 'lucide-react';

export const cardFrameClass =
  'group relative flex min-w-0 flex-col bg-surface rounded-2xl border shadow-xs hover:shadow-xl transition-all duration-300 overflow-hidden';

export const cardActionsClass =
  'absolute top-1.5 right-1.5 sm:top-2 sm:right-2 flex flex-row gap-0.5 sm:gap-1 transition-all duration-200 opacity-100 translate-y-0 ' +
  'sm:opacity-0 sm:-translate-y-2 sm:group-hover:opacity-100 sm:group-hover:translate-y-0 sm:group-focus-within:opacity-100 sm:group-focus-within:translate-y-0';

export const cardBodyClass = 'flex flex-col gap-0 p-2.5 sm:gap-2.5 sm:p-4 flex-1';

export const cardNameClass = 'font-semibold text-fg text-sm sm:text-[15px] leading-snug line-clamp-1 sm:line-clamp-2';

/** The minimum height keeps cards the same size across the three vaults. Phones show only the name. */
export const cardMetaClass = 'hidden sm:flex flex-col gap-2.5 flex-1 min-h-30';

export const cardPillClass =
  'inline-flex self-start items-center gap-1.5 px-2.5 py-1.5 rounded-full text-[11px] font-semibold tabular-nums bg-muted text-fg border border-border';

export const cardActionBtnBase =
  'inline-flex items-center justify-center min-h-9 min-w-9 sm:min-h-8 sm:min-w-8 p-2 sm:p-1.5 ' +
  'bg-surface/95 backdrop-blur-sm rounded-lg shadow-sm ' +
  'active:scale-95 transition-colors disabled:opacity-50 touch-manipulation';

export const cardActionBtnClass =
  `${cardActionBtnBase} text-fg-muted hover:bg-accent-soft hover:text-accent`;

export const cardActionBtnDangerClass =
  `${cardActionBtnBase} text-fg-muted hover:bg-danger-soft hover:text-danger`;

export function CardActionButton({
  icon: Icon,
  title,
  label,
  onClick,
  danger = false,
  busy = false,
}: {
  icon: LucideIcon;
  title: string;
  label: string;
  onClick: () => void;
  danger?: boolean;
  busy?: boolean;
}): React.ReactElement {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={busy}
      className={danger ? cardActionBtnDangerClass : cardActionBtnClass}
      title={title}
      aria-label={label}
    >
      {busy ? (
        <Loader2 className="w-4 h-4 sm:w-3.5 sm:h-3.5 animate-spin" />
      ) : (
        <Icon className="w-4 h-4 sm:w-3.5 sm:h-3.5" />
      )}
    </button>
  );
}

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
