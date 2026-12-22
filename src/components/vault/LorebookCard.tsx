import React from 'react';
import { Book, Copy, Download, Loader2, Send, Trash2, User, Users } from 'lucide-react';
import type { CharacterListItem, LorebookListItem } from '../../db/characterTypes';
import { formatRelativeTime } from './utils';
import {
  FavoriteButton,
  SelectionCheck,
  TagChips,
} from './VaultCardParts';
import type { VaultCardContext } from './VaultLibraryView';

const footerBtnBase =
  'inline-flex items-center justify-center min-h-9 min-w-9 sm:min-h-8 sm:min-w-8 p-2 sm:p-1.5 rounded-lg ' +
  'text-fg-muted active:scale-95 transition-colors disabled:opacity-50 touch-manipulation';
const footerBtnClass = `${footerBtnBase} hover:bg-accent-soft hover:text-accent`;
const footerBtnDangerClass = `${footerBtnBase} hover:bg-danger-soft hover:text-danger`;

function LinkedCharacters({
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
    <div className="flex items-center gap-2">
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
              <img src={character.thumbnailData} alt="" className="h-full w-full object-cover" />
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

export interface LorebookCardProps {
  lorebook: LorebookListItem;
  linkedCharacters: CharacterListItem[];
  context: VaultCardContext;
  onOpen: (id: string) => void;
  onOpenCharacter: (characterId: string) => void;
  onExport: (id: string) => void;
  isExporting: boolean;
  /** Set while SillyTavern is connected. */
  onSend?: (id: string) => void;
  isSending: boolean;
}

export function LorebookCard({
  lorebook,
  linkedCharacters,
  context,
  onOpen,
  onOpenCharacter,
  onExport,
  isExporting,
  onSend,
  isSending,
}: LorebookCardProps): React.ReactElement {
  const { isSelecting, isSelected } = context;
  const isFavorite = lorebook.favorite === true;
  const activate = (shiftKey: boolean) => {
    if (isSelecting) context.onToggleSelect(lorebook.id, shiftKey);
    else onOpen(lorebook.id);
  };

  return (
    <article
      tabIndex={0}
      onClick={(event) => activate(event.shiftKey)}
      onKeyDown={(event) => {
        if (event.target !== event.currentTarget) return;
        if (event.key === 'Enter' || event.key === ' ') {
          event.preventDefault();
          activate(event.shiftKey);
        }
      }}
      role={isSelecting ? 'checkbox' : 'button'}
      aria-checked={isSelecting ? isSelected : undefined}
      aria-label={isSelecting ? lorebook.name : `Open ${lorebook.name}`}
      className={`group relative flex flex-col gap-2.5 rounded-2xl border bg-surface p-4 shadow-xs hover:shadow-xl transition-all duration-300 cursor-pointer select-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent ${
        isSelected ? 'border-accent ring-2 ring-accent' : 'border-border hover:border-accent/40'
      }`}
    >
      <div className="flex items-start gap-3">
        <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-border bg-muted">
          <Book className="h-5 w-5 text-accent" />
        </div>
        <div className="min-w-0 flex-1">
          <h3 className="truncate text-sm font-semibold text-fg group-hover:text-accent">{lorebook.name}</h3>
          <p className="mt-0.5 line-clamp-2 text-xs text-fg-muted">
            {lorebook.description || 'No description'}
          </p>
        </div>
        {isSelecting ? (
          <SelectionCheck isSelected={isSelected} onImage={false} className="shrink-0" />
        ) : (
          <FavoriteButton
            name={lorebook.name}
            isFavorite={isFavorite}
            onToggle={(favorite) => context.onToggleFavorite(lorebook.id, favorite)}
            className="-mr-1 -mt-1 shrink-0"
          />
        )}
      </div>

      <div className={`flex flex-col gap-2.5 ${isSelecting ? 'pointer-events-none' : ''}`}>
        {lorebook.tags.length > 0 && (
          <div className="flex flex-wrap gap-1">
            <TagChips name={lorebook.name} tags={lorebook.tags} onTagClick={context.onTagClick} />
          </div>
        )}

        <div className="flex flex-wrap gap-x-3 gap-y-1 text-[11px] text-fg-subtle">
          <span>
            {lorebook.entryCount} entr{lorebook.entryCount === 1 ? 'y' : 'ies'}
          </span>
          <span>{lorebook.totalTokens.toLocaleString()} tokens</span>
          <span>Edited {formatRelativeTime(lorebook.updatedAt)}</span>
        </div>

        <LinkedCharacters characters={linkedCharacters} onOpenCharacter={onOpenCharacter} />
      </div>

      <div
        className={`mt-auto flex items-center gap-1 border-t border-border pt-3 ${isSelecting ? 'invisible' : ''}`}
        onClick={(event) => event.stopPropagation()}
      >
        <button
          type="button"
          onClick={() => onExport(lorebook.id)}
          disabled={isExporting}
          className={footerBtnClass}
          title="Export"
          aria-label={`Export ${lorebook.name}`}
        >
          {isExporting ? (
            <Loader2 className="w-4 h-4 sm:w-3.5 sm:h-3.5 animate-spin" />
          ) : (
            <Download className="w-4 h-4 sm:w-3.5 sm:h-3.5" />
          )}
        </button>
        {onSend && (
          <button
            type="button"
            onClick={() => onSend(lorebook.id)}
            disabled={isSending}
            className={footerBtnClass}
            title="Export to SillyTavern"
            aria-label={`Export ${lorebook.name} to SillyTavern`}
          >
            {isSending ? (
              <Loader2 className="w-4 h-4 sm:w-3.5 sm:h-3.5 animate-spin" />
            ) : (
              <Send className="w-4 h-4 sm:w-3.5 sm:h-3.5" />
            )}
          </button>
        )}
        <button
          type="button"
          onClick={() => context.onRequestDuplicate(lorebook.id, lorebook.name)}
          className={footerBtnClass}
          title="Duplicate"
          aria-label={`Duplicate ${lorebook.name}`}
        >
          <Copy className="w-4 h-4 sm:w-3.5 sm:h-3.5" />
        </button>
        <button
          type="button"
          onClick={() => context.onRequestDelete(lorebook.id, lorebook.name)}
          className={`${footerBtnDangerClass} ml-auto`}
          title="Delete"
          aria-label={`Delete ${lorebook.name}`}
        >
          <Trash2 className="w-4 h-4 sm:w-3.5 sm:h-3.5" />
        </button>
      </div>
    </article>
  );
}

export function LorebookCardSkeleton(): React.ReactElement {
  return (
    <div className="flex flex-col gap-3 rounded-2xl border border-border bg-surface p-4 shadow-xs">
      <div className="flex items-start gap-3">
        <div className="h-10 w-10 shrink-0 rounded-xl skeleton" />
        <div className="flex flex-1 flex-col gap-2">
          <div className="h-4 w-2/3 rounded-md skeleton" />
          <div className="h-3 w-full rounded-md skeleton" />
        </div>
      </div>
      <div className="h-3 w-1/2 rounded-md skeleton" />
      <div className="h-8 w-full rounded-md skeleton" />
    </div>
  );
}
