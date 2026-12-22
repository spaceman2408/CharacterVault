import React, { useState } from 'react';
import { ArrowLeft, Pencil } from 'lucide-react';
import { Link } from 'react-router-dom';
import { ChatAvatar } from './ChatAvatar';
import { ChatSwitcher } from './ChatSwitcher';

interface ChatPageHeaderProps {
  characterId: string;
  title: string;
  chatId: string;
  /** Undefined while loading. */
  chatTitle?: string;
  thumbnail?: string;
  /** Max-width class, to line up with the content below. */
  width: string;
  backLabel: string;
  onBack: () => void;
  onOpenChat: (chatId: string) => void;
  onNewChat: () => void;
  onRenameChat: (title: string) => void;
  children?: React.ReactNode;
}

export function ChatPageHeader({
  characterId,
  title,
  chatId,
  chatTitle,
  thumbnail,
  width,
  backLabel,
  onBack,
  onOpenChat,
  onNewChat,
  onRenameChat,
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
      <div className={`${width} mx-auto px-4 sm:px-6 h-16 flex items-center gap-3`}>
        <button
          onClick={onBack}
          className="-ml-2 p-2 rounded-lg transition-all duration-200 active:scale-95 text-fg-muted hover:text-accent hover:bg-accent-soft"
          title={backLabel}
          aria-label={backLabel}
        >
          <ArrowLeft className="w-4 h-4" />
        </button>
        <ChatAvatar id={characterId} name={title} src={thumbnail} tone="character" className="w-10 h-10 rounded-xl" />
        <div className="min-w-0 flex-1">
          <h1 className="text-sm font-semibold">
            <Link
              to={`/?char=${encodeURIComponent(characterId)}`}
              state={{ fromChat: characterId }}
              title="Edit character"
              aria-label={`Edit character: ${title}`}
              className="group flex w-fit max-w-full items-center gap-1.5 rounded hover:text-accent"
            >
              <span className="truncate">{title}</span>
              <Pencil className="size-3 shrink-0 text-fg-muted group-hover:text-accent" />
            </Link>
          </h1>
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
