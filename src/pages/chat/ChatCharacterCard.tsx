import React from 'react';
import { Loader2, MessageCircleMore, MessageSquarePlus, Pencil } from 'lucide-react';
import type { CharacterWithoutImage, VaultChat } from '../../db/characterTypes';
import { useCharacterThumbnail } from '../../hooks/useCharacterThumbnail';
import { PortraitCover } from '../../components/vault/PortraitCover';
import { EditCharacterLink } from './EditCharacterLink';

interface ChatCharacterCardProps {
  characterId: string;
  /** Undefined while loading. */
  character: CharacterWithoutImage | undefined;
  /** The chat Continue opens; undefined when there are none. */
  latest: VaultChat | undefined;
  creating: boolean;
  onContinue: (chat: VaultChat) => void;
  onNewChat: () => void;
}

const buttonClass =
  'flex min-w-0 items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-sm font-semibold transition-all active:scale-[0.98] disabled:opacity-50';
const primaryClass = 'bg-accent text-accent-fg hover:opacity-90';
const secondaryClass = 'border border-border bg-surface text-fg hover:border-accent/40 hover:bg-hover';

/** The character beside their chats: a column on wide screens, a compact row on narrow ones. */
export function ChatCharacterCard({
  characterId,
  character,
  latest,
  creating,
  onContinue,
  onNewChat,
}: ChatCharacterCardProps): React.ReactElement {
  const image = useCharacterThumbnail({ id: characterId, thumbnailData: character?.thumbnailData ?? '' });

  return (
    <section
      aria-label="Character"
      className="grid grid-cols-[6rem_minmax(0,1fr)] items-center gap-x-4 gap-y-4 sm:grid-cols-[9rem_minmax(0,1fr)] sm:gap-x-6 lg:sticky lg:top-8 lg:grid-cols-1 lg:self-start"
    >
      <div className="relative aspect-3/4 overflow-hidden rounded-2xl border border-border bg-muted shadow-lg sm:row-span-2 lg:row-span-1 lg:max-h-[calc(100dvh-20rem)] lg:min-h-48 lg:w-full">
        {image ? (
          <img src={image} alt="" className="h-full w-full object-cover object-top" decoding="async" />
        ) : (
          character && <PortraitCover id={characterId} kind="character" />
        )}
      </div>

      <div className="min-w-0 sm:self-end lg:self-auto">
        <h1 className="line-clamp-3 text-2xl font-bold leading-tight text-fg wrap-anywhere">{character?.name}</h1>
        {character?.vaultLabel?.trim() && <p className="mt-1 text-sm text-fg-muted wrap-anywhere">{character.vaultLabel}</p>}
        <EditCharacterLink
          characterId={characterId}
          className="mt-1.5 inline-flex items-center gap-1.5 rounded text-sm text-fg-muted hover:text-accent"
        >
          <Pencil className="size-3.5" />
          Edit character
        </EditCharacterLink>
      </div>

      <div className="col-span-2 flex gap-2 sm:col-span-1 sm:col-start-2 sm:self-start lg:col-start-1 lg:flex-col lg:self-auto">
        {latest && (
          <button type="button" onClick={() => onContinue(latest)} title={latest.title} className={`${buttonClass} ${primaryClass} flex-1`}>
            <MessageCircleMore className="size-4 shrink-0" />
            Continue
          </button>
        )}
        <button
          type="button"
          onClick={onNewChat}
          disabled={!character || creating}
          className={`${buttonClass} ${latest ? secondaryClass : primaryClass} flex-1`}
        >
          {creating ? <Loader2 className="size-4 shrink-0 animate-spin" /> : <MessageSquarePlus className="size-4 shrink-0" />}
          New chat
        </button>
      </div>
    </section>
  );
}
