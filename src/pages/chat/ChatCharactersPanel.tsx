import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { Search, X } from 'lucide-react';
import { characterDb } from '../../db/CharacterDatabase';
import { formatRelativeTime } from '../../components/vault/utils';
import { ChatAvatar } from './ChatAvatar';
import { chatCharacters } from './characterList';

interface ChatCharactersPanelProps {
  currentId: string | undefined;
  /** Beside the chat, instead of sliding over it. */
  docked: boolean;
  onPick: (characterId: string) => void;
  onClose: () => void;
}

export function ChatCharactersPanel({ currentId, docked, onPick, onClose }: ChatCharactersPanelProps): React.ReactElement {
  const [query, setQuery] = useState('');
  const items = useLiveQuery(() => characterDb.characterListIndex.toArray(), []);
  const chats = useLiveQuery(() => characterDb.chats.toArray(), []);
  const rows = useMemo(() => items && chats && chatCharacters(items, chats, query), [items, chats, query]);
  const dialogRef = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const dialog = dialogRef.current;
    dialog?.showModal();
    return () => dialog?.close();
  }, []);

  const content = (
    <>
      <div className="flex h-16 shrink-0 items-center gap-2 border-b border-border px-4">
        <h2 className="flex-1 text-sm font-semibold text-fg">Characters</h2>
        <button
          type="button"
          onClick={onClose}
          className="rounded-lg p-1.5 text-fg-muted transition-colors hover:bg-hover hover:text-fg"
          aria-label="Close characters"
        >
          <X className="size-4" />
        </button>
      </div>
      <label className="m-3 mb-2 flex shrink-0 items-center gap-2 rounded-lg border border-border-strong bg-bg px-3 focus-within:border-accent">
        <Search className="size-4 shrink-0 text-fg-muted" />
        <input
          type="search"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          onKeyDown={(event) => {
            if (event.key !== 'Escape' || !query) return;
            event.preventDefault();
            setQuery('');
          }}
          placeholder="Search characters…"
          aria-label="Search characters"
          className="h-9 min-w-0 flex-1 bg-transparent text-base text-fg outline-none! sm:text-sm"
        />
      </label>
      <ul className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-2 pb-24">
        {rows?.map(({ item, chattedAt }) => (
          <li key={item.id} className="[contain-intrinsic-size:auto_3.5rem] [content-visibility:auto]">
            <button
              type="button"
              onClick={() => onPick(item.id)}
              aria-current={item.id === currentId ? 'true' : undefined}
              className={`flex w-full items-center gap-3 rounded-xl p-2 text-left transition-colors ${
                item.id === currentId ? 'bg-accent-soft' : 'hover:bg-hover'
              }`}
            >
              <ChatAvatar id={item.id} name={item.name} src={item.thumbnailData} tone="character" className="size-10 rounded-lg" />
              <span className="min-w-0 flex-1">
                <span className="flex items-baseline gap-2">
                  <span className="min-w-0 flex-1 truncate text-sm font-medium text-fg">{item.name}</span>
                  {chattedAt && <span className="shrink-0 text-xs text-fg-muted">{formatRelativeTime(chattedAt)}</span>}
                </span>
                {item.vaultLabel && <span className="block truncate text-xs text-fg-muted">{item.vaultLabel}</span>}
              </span>
            </button>
          </li>
        ))}
        {rows?.length === 0 && <li className="py-8 text-center text-sm text-fg-muted">No characters found.</li>}
      </ul>
    </>
  );

  if (docked) {
    return (
      <aside aria-label="Characters" className="flex w-72 shrink-0 flex-col border-r border-border bg-surface">
        {content}
      </aside>
    );
  }
  return (
    <dialog
      ref={dialogRef}
      aria-label="Characters"
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
      className="m-0 h-dvh max-h-none w-80 max-w-[85vw] border-r border-border bg-surface p-0 text-fg shadow-2xl backdrop:bg-overlay motion-safe:transition-transform motion-safe:duration-200 motion-safe:starting:-translate-x-full"
    >
      <div className="flex h-full flex-col">{content}</div>
    </dialog>
  );
}
