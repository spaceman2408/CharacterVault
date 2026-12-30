import React from 'react';
import { Copy, Download, List, Pencil, Send, Trash2 } from 'lucide-react';
import type { CharacterListItem, LorebookListItem } from '../../db/characterTypes';
import { formatTokenEstimate } from '../../services/AIService';
import { LorebookCover } from './LorebookCover';
import { PortraitCover } from './PortraitCover';
import { formatRelativeTime } from './utils';
import {
  CardActionButton,
  cardActionsClass,
  cardBodyClass,
  cardFrameClass,
  cardMetaClass,
  cardNameClass,
  cardPillClass,
  FavoriteButton,
  SelectionCheck,
  TagChips,
} from './VaultCardParts';
import { labeledName } from '../../utils/vaultLabel';
import type { VaultCardContext } from './VaultLibraryView';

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
    .map((item) => labeledName({ ...item, name: item.name || 'Untitled' }))
    .join(', ');

  return (
    <div className="flex min-w-0 items-center gap-2">
      <div className="flex shrink-0 -space-x-1.5">
        {preview.map((character) => (
          <button
            key={character.id}
            type="button"
            title={`Open ${labeledName({ ...character, name: character.name || 'character' })}`}
            onClick={(event) => {
              event.stopPropagation();
              onOpenCharacter(character.id);
            }}
            className="relative h-6 w-6 overflow-hidden rounded-full border border-surface bg-muted ring-1 ring-border transition-transform hover:z-10 hover:scale-110"
          >
            {character.thumbnailData ? (
              <img src={character.thumbnailData} alt="" className="h-full w-full object-cover" />
            ) : (
              <PortraitCover id={character.id} kind="character" small />
            )}
          </button>
        ))}
        {extra > 0 && (
          <span className="relative flex h-6 w-6 items-center justify-center rounded-full border border-surface bg-muted text-[9px] font-semibold text-fg-muted ring-1 ring-border">
            +{extra}
          </span>
        )}
      </div>
      <p className="hidden min-w-0 truncate text-[11px] text-white/85 sm:block">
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
      className={`${cardFrameClass} cursor-pointer select-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent ${
        isSelected ? 'border-accent ring-2 ring-accent' : 'border-border hover:border-accent/40'
      }`}
    >
      <div className="relative aspect-3/4 w-full overflow-hidden bg-muted">
        <LorebookCover id={lorebook.id} />

        <div
          className={`absolute inset-x-0 bottom-0 flex min-h-1/4 flex-col justify-end gap-2 bg-linear-to-t from-vault-950/85 via-vault-950/55 to-transparent p-2.5 pr-12 pt-10 text-white sm:p-3 sm:pt-12 ${isSelecting ? 'pointer-events-none' : ''}`}
        >
          {lorebook.description && (
            <p className="hidden text-xs leading-relaxed wrap-anywhere sm:line-clamp-2">{lorebook.description}</p>
          )}
          <LinkedCharacters characters={linkedCharacters} onOpenCharacter={onOpenCharacter} />
        </div>

        {isSelecting ? (
          <SelectionCheck isSelected={isSelected} className="absolute top-2 left-2" />
        ) : (
          <>
            <FavoriteButton
              name={lorebook.name}
              isFavorite={isFavorite}
              onToggle={(favorite) => context.onToggleFavorite(lorebook.id, favorite)}
              className="absolute bottom-1.5 right-1.5 sm:bottom-auto sm:right-auto sm:top-2 sm:left-2"
            />
            <div className={cardActionsClass} onClick={(event) => event.stopPropagation()}>
              <CardActionButton
                icon={Download}
                title="Export"
                label={`Export ${lorebook.name}`}
                onClick={() => onExport(lorebook.id)}
                busy={isExporting}
              />
              {onSend && (
                <CardActionButton
                  icon={Send}
                  title="Export to SillyTavern"
                  label={`Export ${lorebook.name} to SillyTavern`}
                  onClick={() => onSend(lorebook.id)}
                  busy={isSending}
                />
              )}
              <CardActionButton
                icon={Copy}
                title="Duplicate"
                label={`Duplicate ${lorebook.name}`}
                onClick={() => context.onRequestDuplicate(lorebook.id, lorebook.name)}
              />
              <CardActionButton
                icon={Trash2}
                title="Delete"
                label={`Delete ${lorebook.name}`}
                onClick={() => context.onRequestDelete(lorebook.id, lorebook.name)}
                danger
              />
            </div>
          </>
        )}
      </div>

      <div className={cardBodyClass}>
        <h3 className={cardNameClass}>{lorebook.name}</h3>

        <div className={`${cardMetaClass} ${isSelecting ? 'pointer-events-none' : ''}`}>
          {lorebook.tags.length > 0 ? (
            <div className="flex flex-wrap gap-1 py-0.5">
              <TagChips name={lorebook.name} tags={lorebook.tags} onTagClick={context.onTagClick} />
            </div>
          ) : (
            <p className="text-[11px] italic text-fg-subtle">No tags</p>
          )}

          <div className="mt-auto flex flex-col gap-1 py-0.5 text-[11px] text-fg-muted">
            <div className="flex min-w-0 items-center gap-1.5">
              <List className="h-3 w-3 shrink-0 text-fg-subtle" />
              <span className="truncate">
                {lorebook.entryCount} entr{lorebook.entryCount === 1 ? 'y' : 'ies'}
              </span>
            </div>
            <div className="flex min-w-0 items-center gap-1.5">
              <Pencil className="h-3 w-3 shrink-0 text-fg-subtle" />
              <span className="truncate">Edited {formatRelativeTime(lorebook.updatedAt)}</span>
            </div>
          </div>

          <span className={cardPillClass} title={`${lorebook.totalTokens.toLocaleString()} tokens`}>
            <span className="text-accent">{formatTokenEstimate(lorebook.totalTokens)}</span>
            <span className="font-medium text-fg-subtle">tok</span>
          </span>
        </div>
      </div>
    </article>
  );
}
