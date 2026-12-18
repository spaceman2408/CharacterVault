import React, { useCallback, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { useLiveQuery } from 'dexie-react-hooks';
import { Check, Loader2, MessageSquarePlus, Pencil, Trash2, X } from 'lucide-react';
import { characterDb } from '../../db';
import type { VaultChat } from '../../db/characterTypes';
import { chatService } from '../../services/chat';
import { ConfirmDialog } from '../../components/ui/ConfirmDialog';
import { formatRelativeTime } from '../../components/vault/utils';
import { showEphemeralToast } from '../../utils/ephemeralToast';
import { ChatPageHeader } from './ChatPageHeader';
import { useLiveCharacter } from './useLiveCharacter';

export function ChatListPage(): React.ReactElement {
  const { characterId } = useParams<{ characterId: string }>();
  const navigate = useNavigate();
  const character = useLiveCharacter(characterId);
  const chats = useLiveQuery(
    () => (characterId ? characterDb.chats.where('characterId').equals(characterId).toArray() : []),
    [characterId],
  );
  const [creating, setCreating] = useState(false);
  const [pendingDelete, setPendingDelete] = useState<VaultChat | null>(null);
  const [renaming, setRenaming] = useState<{ id: string; title: string } | null>(null);

  const sorted = (chats ?? []).slice().sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));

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

  const confirmDelete = useCallback(async () => {
    if (!pendingDelete) return;
    const target = pendingDelete;
    setPendingDelete(null);
    await chatService.deleteChat(target.id);
  }, [pendingDelete]);

  if (character === null) {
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

      <ChatPageHeader
        title={character?.name ?? ''}
        subtitle="Chats"
        thumbnail={character?.thumbnailData}
        backLabel="Back to Library"
        onBack={() => navigate('/')}
      >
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
          {chats !== undefined && sorted.length === 0 && (
            <p className="text-sm text-fg-muted text-center py-16">No chats yet.</p>
          )}
          <ul className="flex flex-col gap-2">
            {sorted.map((chat) => (
              <li
                key={chat.id}
                className="group flex items-center gap-3 px-4 py-3 rounded-xl bg-surface border border-border hover:border-accent/40 transition-colors"
              >
                {renaming?.id === chat.id ? (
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
                      <div className="text-sm font-medium truncate">{chat.title}</div>
                      <div className="text-xs text-fg-muted">{formatRelativeTime(chat.updatedAt)}</div>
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
