import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeft, Book, GitBranch, House, Pencil } from 'lucide-react';
import { CharactersButton } from './CharactersButton';
import { ChatAvatar } from './ChatAvatar';
import { ChatPersonaEditButton } from './ChatPersonaEditButton';
import { ChatSwitcher } from './ChatSwitcher';
import { EditCharacterLink } from './EditCharacterLink';

interface ChatPageHeaderProps {
  characterId: string;
  title: string;
  vaultLabel?: string;
  chatId: string;
  /** Undefined while loading. */
  chatTitle?: string;
  /** The branch being shown; undefined on the main chat. */
  branchTitle?: string;
  thumbnail?: string;
  personaId?: string;
  personaName: string;
  /** Max-width class, to line up with the content below. */
  width: string;
  backLabel: string;
  onBack: () => void;
  onOpenChat: (chatId: string) => void;
  onNewChat: () => void;
  onRenameChat: (title: string) => void;
  onShowBranches: () => void;
  children?: React.ReactNode;
}

const navButtonClass =
  'shrink-0 p-2 rounded-lg transition-all duration-200 active:scale-95 text-fg-muted hover:text-accent hover:bg-accent-soft';

const editButtonClass =
  'shrink-0 rounded p-1.5 text-fg-muted sm:p-1 transition-colors hover:bg-accent-soft hover:text-accent disabled:opacity-50';

export function ChatPageHeader({
  characterId,
  title,
  vaultLabel,
  chatId,
  chatTitle,
  branchTitle,
  thumbnail,
  personaId,
  personaName,
  width,
  backLabel,
  onBack,
  onOpenChat,
  onNewChat,
  onRenameChat,
  onShowBranches,
  children,
}: ChatPageHeaderProps): React.ReactElement {
  const [renaming, setRenaming] = useState<string | null>(null);
  const finishRename = () => {
    const next = renaming?.trim();
    setRenaming(null);
    if (next && next !== chatTitle) onRenameChat(next);
  };

  return (
    <header className="shrink-0 w-full backdrop-blur-xl bg-surface/80 border-b border-border">
      <div className={`${width} mx-auto px-4 sm:px-6 h-16 flex items-center gap-1 sm:gap-3`}>
        <button
          onClick={onBack}
          className={`-ml-2 ${navButtonClass}`}
          title={backLabel}
          aria-label={backLabel}
        >
          <ArrowLeft className="w-4 h-4" />
        </button>
        <Link to="/" className={`-ml-1 sm:-ml-3 ${navButtonClass}`} title="Library" aria-label="Library">
          <House className="w-4 h-4" />
        </Link>
        <CharactersButton className="-ml-3 max-sm:hidden" />
        <ChatAvatar id={characterId} name={title} src={thumbnail} tone="character" className="w-10 h-10 rounded-xl max-sm:hidden" />
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-0.5">
            <h1 className="min-w-0 text-sm font-semibold">
              <EditCharacterLink
                characterId={characterId}
                title="Edit character"
                aria-label={`Edit character: ${title}`}
                className="group mr-1 flex items-center gap-1.5 rounded hover:text-accent"
              >
                <span className="truncate">{title}</span>
                {vaultLabel && <span className="max-w-40 truncate text-xs font-normal text-fg-muted max-sm:hidden">{vaultLabel}</span>}
                <Pencil className="hidden size-3 shrink-0 sm:block text-fg-muted group-hover:text-accent" />
              </EditCharacterLink>
            </h1>
            <EditCharacterLink
              characterId={characterId}
              section="lorebook"
              title="Edit lorebook"
              aria-label={`Edit lorebook: ${title}`}
              className={editButtonClass}
            >
              <Book className="size-3.5" />
            </EditCharacterLink>
            <ChatPersonaEditButton personaId={personaId} name={personaName} className={editButtonClass} />
          </div>
          {renaming !== null ? (
            <input
              autoFocus
              value={renaming}
              onChange={(e) => setRenaming(e.target.value)}
              onBlur={finishRename}
              onKeyDown={(e) => {
                if (e.key === 'Enter') finishRename();
                if (e.key === 'Escape') {
                  e.preventDefault();
                  setRenaming(null);
                }
              }}
              onFocus={(e) => e.currentTarget.select()}
              maxLength={120}
              className="block w-full max-w-xs rounded-md border border-accent bg-bg px-1.5 py-0.5 text-xs text-fg outline-none! ring-2 ring-accent/25"
              aria-label="Chat name"
            />
          ) : (
            chatTitle && (
              <div className="flex items-center gap-2">
                <div className={branchTitle ? 'max-w-1/2 shrink-0' : 'min-w-0'}>
                  <ChatSwitcher
                    characterId={characterId}
                    characterName={title}
                    chatId={chatId}
                    title={chatTitle}
                    onOpen={onOpenChat}
                    onNewChat={onNewChat}
                    onRename={() => setRenaming(chatTitle)}
                  />
                </div>
                {branchTitle && (
                  <button
                    type="button"
                    onClick={onShowBranches}
                    className="-my-1 flex min-w-0 max-w-56 items-center gap-1 rounded-md py-1 text-xs text-fg-muted transition-colors hover:text-accent"
                    title={branchTitle}
                    aria-label={`Branch: ${branchTitle}. Show branches`}
                  >
                    <GitBranch aria-hidden="true" className="size-3 shrink-0" />
                    <span className="truncate">{branchTitle}</span>
                  </button>
                )}
              </div>
            )
          )}
        </div>
        {children}
      </div>
    </header>
  );
}
