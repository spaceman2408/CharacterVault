import React, { useCallback, useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { useLiveQuery } from 'dexie-react-hooks';
import { Check, CheckSquare, Loader2, MessageSquarePlus, Pencil, Square, Trash2, X } from 'lucide-react';
import type { VaultChat } from '../../db/characterTypes';
import type { ChatPreview } from '../../services/chat/ChatService';
import { chatService } from '../../services/chat';
import { ConfirmDialog } from '../../components/ui/ConfirmDialog';
import { formatRelativeTime } from '../../components/vault/utils';
import { showEphemeralToast } from '../../utils/ephemeralToast';
import { ChatPageHeader } from './ChatPageHeader';
import { useLiveCharacter } from './useLiveCharacter';

function ChatSummary({ chat }: { chat: ChatPreview }) {
  return (
    <span className="min-w-0 flex-1 block">
      <span className="flex items-baseline justify-between gap-2">
        <span className="truncate text-sm font-medium">{chat.title}</span>
        <span className="shrink-0 text-xs text-fg-subtle">{formatRelativeTime(chat.updatedAt)}</span>
      </span>
      <span className="mt-1 line-clamp-2 text-sm leading-5 text-fg-muted wrap-anywhere">
        {chat.preview ? (
          <>
            <span className="font-medium text-fg">{chat.preview.speaker}: </span>
            {chat.preview.text}
          </>
        ) : 'No messages yet'}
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
  const [creating, setCreating] = useState(false);
  const [pendingDelete, setPendingDelete] = useState<VaultChat | null>(null);
  const [renaming, setRenaming] = useState<{ id: string; title: string } | null>(null);
  const [selected, setSelected] = useState<Set<string> | null>(null);
  const [pendingBulk, setPendingBulk] = useState(false);

  const chats = previews ?? [];

  const handleNewChat = useCallback(async () => {
    if (!character || creating) return;
    setCreating(true);
    try {
      const chat = await chatService.createChat(character);
      navigate(`/chat/${character.id}/${chat.id}`);
    } catch (error) {
      console.error('[ChatListPage] Failed to create chat', error);
      showEphemeralToast({ type: 'error', title: "Couldn't create the chat." });
      setCreating(false);
    }
  }, [character, creating, navigate]);

  const commitRename = useCallback(async () => {
    if (!renaming) return;
    await chatService.renameChat(renaming.id, renaming.title);
    setRenaming(null);
  }, [renaming]);

  useEffect(() => {
    if (!selected || pendingBulk) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setSelected(null);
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

      <ChatPageHeader
        characterId={characterId}
        title={character?.name ?? ''}
        subtitle="Chats"
        thumbnail={character?.thumbnailData}
        backLabel="Back to Library"
        onBack={() => navigate('/')}
      >
        {chats.length > 1 && (
          <button
            onClick={() => setSelected(selected ? null : new Set())}
            aria-pressed={!!selected}
            className={`flex items-center gap-2 px-3 py-2 rounded-lg text-sm font-medium transition-colors ${
              selected ? 'bg-accent-soft text-accent' : 'text-fg-muted hover:text-fg hover:bg-hover'
            }`}
          >
            <CheckSquare className="w-4 h-4" />
            {selected ? 'Done' : 'Select'}
          </button>
        )}
        <button
          onClick={() => void handleNewChat()}
          disabled={!character || creating}
          className="flex items-center gap-2 px-3 py-2 rounded-lg text-sm font-medium bg-accent text-accent-fg hover:opacity-90 disabled:opacity-50 transition-all active:scale-95"
        >
          {creating ? <Loader2 className="w-4 h-4 animate-spin" /> : <MessageSquarePlus className="w-4 h-4" />}
          New chat
        </button>
      </ChatPageHeader>

      <main className="flex-1 overflow-y-auto">
        <div className="max-w-4xl mx-auto px-4 sm:px-6 py-6">
          {previews !== undefined && chats.length === 0 && (
            <p className="text-sm text-fg-muted text-center py-16">No chats yet.</p>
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
                className="flex items-center gap-2 rounded-lg bg-danger px-3 py-1.5 font-medium text-white hover:opacity-90 disabled:opacity-40"
              >
                <Trash2 className="w-4 h-4" /> Delete
              </button>
            </div>
          )}
          <ul className="flex flex-col gap-2">
            {chats.map((chat) => (
              <li
                key={chat.id}
                className="group flex items-center gap-3 px-4 py-3 rounded-xl bg-surface border border-border hover:border-accent/40 transition-colors"
              >
                {selected ? (
                  <button
                    onClick={() => toggle(chat.id)}
                    aria-pressed={selected.has(chat.id)}
                    className="flex-1 min-w-0 flex items-center gap-3 text-left"
                  >
                    {selected.has(chat.id)
                      ? <CheckSquare className="w-5 h-5 shrink-0 text-accent" />
                      : <Square className="w-5 h-5 shrink-0 text-fg-muted" />}
                    <ChatSummary chat={chat} />
                  </button>
                ) : renaming?.id === chat.id ? (
                  <form
                    className="flex-1 flex items-center gap-2"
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
                        if (e.key === 'Escape') setRenaming(null);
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
                      className="flex-1 min-w-0 text-left"
                    >
                      <ChatSummary chat={chat} />
                    </button>
                    <button
                      onClick={() => setRenaming({ id: chat.id, title: chat.title })}
                      className="p-2 rounded-lg text-fg-muted hover:text-accent hover:bg-accent-soft transition-colors"
                      title="Rename"
                      aria-label={`Rename ${chat.title}`}
                    >
                      <Pencil className="w-4 h-4" />
                    </button>
                    <button
                      onClick={() => setPendingDelete(chat)}
                      className="p-2 rounded-lg text-fg-muted hover:text-danger hover:bg-danger-soft transition-colors"
                      title="Delete"
                      aria-label={`Delete ${chat.title}`}
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </>
                )}
              </li>
            ))}
          </ul>
        </div>
      </main>
    </div>
  );
}
