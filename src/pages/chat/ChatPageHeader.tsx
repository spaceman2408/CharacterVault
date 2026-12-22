import React, { useState } from 'react';
import { ArrowLeft, Book, Pencil } from 'lucide-react';
import { Link } from 'react-router-dom';
import { rememberEditorSection } from '../../utils/editorSection';
import { ChatAvatar } from './ChatAvatar';
import { ChatPersonaEditButton } from './ChatPersonaEditButton';
import { ChatSwitcher } from './ChatSwitcher';

interface ChatPageHeaderProps {
  characterId: string;
  title: string;
  chatId: string;
  /** Undefined while loading. */
  chatTitle?: string;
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
  children?: React.ReactNode;
}

const editButtonClass =
  'shrink-0 rounded p-1.5 text-fg-muted sm:p-1 transition-colors hover:bg-accent-soft hover:text-accent disabled:opacity-50';

export function ChatPageHeader({
  characterId,
  title,
  chatId,
  chatTitle,
  thumbnail,
  personaId,
  personaName,
  width,
  backLabel,
  onBack,
  onOpenChat,
  onNewChat,
  onRenameChat,
  children,
}: ChatPageHeaderProps): React.ReactElement {
  const [renaming, setRenaming] = useState<string | null>(null);
  const editorPath = `/?char=${encodeURIComponent(characterId)}`;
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
          className="-ml-2 p-2 rounded-lg transition-all duration-200 active:scale-95 text-fg-muted hover:text-accent hover:bg-accent-soft"
          title={backLabel}
          aria-label={backLabel}
        >
          <ArrowLeft className="w-4 h-4" />
        </button>
        <ChatAvatar id={characterId} name={title} src={thumbnail} tone="character" className="mr-1 w-10 h-10 rounded-xl sm:mr-0" />
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-0.5">
            <h1 className="min-w-0 text-sm font-semibold">
              <Link
                to={editorPath}
                state={{ fromChat: characterId }}
                title="Edit character"
                aria-label={`Edit character: ${title}`}
                className="group mr-1 flex items-center gap-1.5 rounded hover:text-accent"
              >
                <span className="truncate">{title}</span>
                <Pencil className="hidden size-3 shrink-0 sm:block text-fg-muted group-hover:text-accent" />
              </Link>
            </h1>
            <Link
              to={editorPath}
              state={{ fromChat: characterId }}
              onClick={() => rememberEditorSection(characterId, 'lorebook')}
              title="Edit lorebook"
              aria-label={`Edit lorebook: ${title}`}
              className={editButtonClass}
            >
              <Book className="size-3.5" />
            </Link>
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
              <ChatSwitcher
                characterId={characterId}
                characterName={title}
                chatId={chatId}
                title={chatTitle}
                onOpen={onOpenChat}
                onNewChat={onNewChat}
                onRename={() => setRenaming(chatTitle)}
              />
            )
          )}
        </div>
        {children}
      </div>
    </header>
  );
}
