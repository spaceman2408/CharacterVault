import React, { useCallback, useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { useLiveQuery } from 'dexie-react-hooks';
import { ArrowLeft, Check, CheckSquare, MessageCircleMore, Square, Trash2, UserRound, X } from 'lucide-react';
import type { VaultChat } from '../../db/characterTypes';
import { lastOpenedChat, type ChatPreview } from '../../services/chat/ChatService';
import { chatService } from '../../services/chat';
import { ConfirmDialog } from '../../components/ui/ConfirmDialog';
import { formatRelativeTime } from '../../components/vault/utils';
import { showEphemeralToast } from '../../utils/ephemeralToast';
import { CharactersButton } from './CharactersButton';
import { ChatCharacterCard } from './ChatCharacterCard';
import { ChatRowMenu } from './ChatRowMenu';
import { useLiveCharacter } from './useLiveCharacter';

function ChatSummary({ chat }: { chat: ChatPreview }) {
  return (
    <span className="min-w-0 flex-1 block">
      <span className="flex items-baseline justify-between gap-3">
        <span className="truncate font-semibold">{chat.title}</span>
        <span className="shrink-0 text-xs text-fg-muted">{formatRelativeTime(chat.updatedAt)}</span>
      </span>
      <span className="mt-1 line-clamp-2 text-sm leading-relaxed text-fg-muted wrap-anywhere">
        {chat.preview ? (
          <>
            <span className="font-medium text-fg">{chat.preview.speaker}: </span>
            {chat.preview.text}
          </>
        ) : 'No messages yet'}
      </span>
      <span className="mt-2.5 flex items-center gap-4 text-xs text-fg-muted">
        <span className="flex shrink-0 items-center gap-1.5">
          <MessageCircleMore aria-hidden="true" className="size-3.5" />
          {chat.messageCount} {chat.messageCount === 1 ? 'message' : 'messages'}
        </span>
        {chat.persona && (
          <span className="flex min-w-0 items-center gap-1.5">
            <UserRound aria-hidden="true" className="size-3.5 shrink-0" />
            <span className="sr-only">Persona: </span>
            <span className="truncate">{chat.persona}</span>
          </span>
        )}
      </span>
    </span>
  );
}

export function ChatListPage(): React.ReactElement {
  const { characterId } = useParams<{ characterId: string }>();
  const navigate = useNavigate();
  const character = useLiveCharacter(characterId);
  const characterName = character?.name;
  const previews = useLiveQuery(
    () => characterId && characterName !== undefined ? chatService.listChatPreviews(characterId, characterName) : undefined,
    [characterId, characterName],
  );
  /** The list as it was when New chat was clicked, so the new row doesn't show before its chat opens. */
  const [heldChats, setHeldChats] = useState<ChatPreview[] | null>(null);
  const creating = heldChats !== null;
  const [pendingDelete, setPendingDelete] = useState<VaultChat | null>(null);
  const [renaming, setRenaming] = useState<{ id: string; title: string } | null>(null);
  const [selected, setSelected] = useState<Set<string> | null>(null);
  const [pendingBulk, setPendingBulk] = useState(false);

  const chats = heldChats ?? previews ?? [];

  const handleNewChat = useCallback(async () => {
    if (!character || creating) return;
    setHeldChats(previews ?? []);
    try {
      const chat = await chatService.createChat(character);
      navigate(`/chat/${character.id}/${chat.id}`);
    } catch (error) {
      console.error('[ChatListPage] Failed to create chat', error);
      showEphemeralToast({ type: 'error', title: "Couldn't create the chat." });
      setHeldChats(null);
    }
  }, [character, creating, previews, navigate]);

  const commitRename = useCallback(async () => {
    if (!renaming) return;
    await chatService.renameChat(renaming.id, renaming.title);
    setRenaming(null);
  }, [renaming]);

  useEffect(() => {
    if (!selected || pendingBulk) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== 'Escape' || event.defaultPrevented) return;
      event.preventDefault();
      setSelected(null);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [selected, pendingBulk]);

  const toggle = (id: string) => setSelected((prev) => {
    const next = new Set(prev);
    if (next.has(id)) next.delete(id);
    else next.add(id);
    return next;
  });
  const chosen = chats.filter((chat) => selected?.has(chat.id));

  const confirmBulkDelete = async () => {
    const ids = chosen.map((chat) => chat.id);
    setPendingBulk(false);
    setSelected(null);
    try {
      await chatService.deleteChats(ids);
      showEphemeralToast({ title: `Deleted ${ids.length} ${ids.length === 1 ? 'chat' : 'chats'}` });
    } catch (error) {
      console.error('[ChatListPage] Failed to delete chats', error);
      showEphemeralToast({ type: 'error', title: "Couldn't delete the chats." });
    }
  };

  const confirmDelete = useCallback(async () => {
    if (!pendingDelete) return;
    const target = pendingDelete;
    setPendingDelete(null);
    await chatService.deleteChat(target.id);
  }, [pendingDelete]);

  if (!characterId || character === null) {
    return (
      <div className="h-dvh flex flex-col items-center justify-center gap-3 bg-bg text-fg">
        <p className="text-sm text-fg-muted">This character no longer exists.</p>
        <button onClick={() => navigate('/')} className="text-sm text-accent hover:underline">
          Back to Library
        </button>
      </div>
    );
  }

  return (
    <div className="h-dvh flex flex-col bg-bg text-fg overflow-hidden">
      <ConfirmDialog
        open={pendingDelete !== null}
        title="Delete this chat?"
        message={`"${pendingDelete?.title ?? ''}" and all of its messages and branches will be deleted. This can't be undone.`}
        confirmLabel="Delete"
        variant="danger"
        onConfirm={() => void confirmDelete()}
        onCancel={() => setPendingDelete(null)}
      />
      <ConfirmDialog
        open={pendingBulk}
        title={`Delete ${chosen.length} ${chosen.length === 1 ? 'chat' : 'chats'}?`}
        message="All of their messages and branches will be deleted. This can't be undone."
        confirmLabel="Delete"
        variant="danger"
        onConfirm={() => void confirmBulkDelete()}
        onCancel={() => setPendingBulk(false)}
      />

      <header className="shrink-0 border-b border-border bg-surface/80 backdrop-blur-xl">
        <div className="mx-auto flex h-16 max-w-6xl items-center px-4 sm:px-6">
          <button
            onClick={() => navigate('/')}
            className="-ml-2 flex items-center gap-2 rounded-lg px-2 py-1.5 text-sm font-medium text-fg-muted transition-colors hover:bg-accent-soft hover:text-accent"
          >
            <ArrowLeft className="w-4 h-4" />
            Library
          </button>
          <CharactersButton className="ml-2" />
        </div>
      </header>

      <main className="flex-1 overflow-y-auto">
        <div className="mx-auto grid max-w-6xl gap-8 px-4 py-6 sm:px-6 lg:grid-cols-[17rem_minmax(0,1fr)] lg:gap-10 lg:py-8">
          <ChatCharacterCard
            characterId={characterId}
            character={character}
            latest={lastOpenedChat(chats)}
            creating={creating}
            onContinue={(chat) => navigate(`/chat/${characterId}/${chat.id}`)}
            onNewChat={() => void handleNewChat()}
          />

          <section aria-labelledby="chats-heading" className="min-w-0">
            <div className="mb-3 flex min-h-9 items-center gap-2">
              <h2 id="chats-heading" className="text-lg font-semibold text-fg">Chats</h2>
              {chats.length > 0 && <span className="text-sm text-fg-muted">{chats.length}</span>}
              {chats.length > 1 && (
                <button
                  onClick={() => setSelected(selected ? null : new Set())}
                  aria-pressed={!!selected}
                  className={`ml-auto flex items-center gap-2 px-3 py-2 rounded-lg text-sm font-medium transition-colors ${
                    selected ? 'bg-accent-soft text-accent' : 'text-fg-muted hover:text-fg hover:bg-hover'
                  }`}
                >
                  <CheckSquare className="w-4 h-4" />
                  {selected ? 'Done' : 'Select'}
                </button>
              )}
            </div>
            {previews !== undefined && chats.length === 0 && (
              <p className="rounded-2xl border border-dashed border-border py-16 text-center text-sm text-fg-muted">No chats yet.</p>
            )}
            {selected && (
              <div className="sticky top-0 z-10 mb-3 flex flex-wrap items-center gap-2 rounded-xl border border-border bg-surface/95 px-4 py-2 text-sm backdrop-blur">
                <span className="mr-auto text-fg-muted" role="status">{chosen.length} selected</span>
                <button
                  onClick={() => setSelected(chosen.length === chats.length ? new Set() : new Set(chats.map((chat) => chat.id)))}
                  className="rounded-lg px-3 py-1.5 font-medium text-fg-muted hover:bg-hover hover:text-fg"
                >
                  {chosen.length === chats.length ? 'Clear' : 'Select all'}
                </button>
                <button
                  onClick={() => setPendingBulk(true)}
                  disabled={!chosen.length}
                  className="flex items-center gap-2 rounded-lg bg-danger px-3 py-1.5 font-medium text-danger-fg hover:opacity-90 disabled:opacity-40"
                >
                  <Trash2 className="w-4 h-4" /> Delete
                </button>
              </div>
            )}
            <ul className="flex flex-col gap-2">
              {chats.map((chat) => (
                <li
                  key={chat.id}
                  className="flex items-start gap-1 rounded-2xl border border-border bg-surface pr-2 transition-colors hover:border-accent/40"
                >
                  {selected ? (
                    <button
                      onClick={() => toggle(chat.id)}
                      aria-pressed={selected.has(chat.id)}
                      className="flex-1 min-w-0 flex items-center gap-3 rounded-2xl py-4 pl-4 pr-2 text-left"
                    >
                      {selected.has(chat.id)
                        ? <CheckSquare className="w-5 h-5 shrink-0 text-accent" />
                        : <Square className="w-5 h-5 shrink-0 text-fg-muted" />}
                      <ChatSummary chat={chat} />
                    </button>
                  ) : renaming?.id === chat.id ? (
                    <form
                      className="flex-1 flex items-center gap-2 py-4 pl-4 pr-2"
                      onSubmit={(e) => {
                        e.preventDefault();
                        void commitRename();
                      }}
                    >
                      <input
                        autoFocus
                        value={renaming.title}
                        onChange={(e) => setRenaming({ id: chat.id, title: e.target.value })}
                        onKeyDown={(e) => {
                          if (e.key !== 'Escape') return;
                          e.preventDefault();
                          setRenaming(null);
                        }}
                        className="flex-1 min-w-0 px-2 py-1 rounded-md bg-bg border border-border text-sm focus:outline-none focus:border-accent"
                        aria-label="Chat name"
                      />
                      <button type="submit" className="p-1.5 rounded-md text-fg-muted hover:text-accent" aria-label="Save name">
                        <Check className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setRenaming(null)}
                        className="p-1.5 rounded-md text-fg-muted hover:text-fg"
                        aria-label="Cancel rename"
                      >
                        <X className="w-4 h-4" />
                      </button>
                    </form>
                  ) : (
                    <>
                      <button
                        onClick={() => navigate(`/chat/${chat.characterId}/${chat.id}`)}
                        className="flex-1 min-w-0 rounded-2xl py-4 pl-4 pr-2 text-left"
                      >
                        <ChatSummary chat={chat} />
                      </button>
                      <div className="pt-2.5">
                        <ChatRowMenu
                          title={chat.title}
                          onRename={() => setRenaming({ id: chat.id, title: chat.title })}
                          onDelete={() => setPendingDelete(chat)}
                        />
                      </div>
                    </>
                  )}
                </li>
              ))}
            </ul>
          </section>
        </div>
      </main>
    </div>
  );
}
