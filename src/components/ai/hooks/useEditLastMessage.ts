import { useCallback, useMemo, useRef, useState } from 'react';
import type { ChatMessage, SetComposerText } from '../types';
import { lastUserMessageIndex } from '../utils';

/**
 * Edit on the last user message. Nothing is trimmed until the edited text is
 * sent, so a stray click or Cancel loses nothing. Text that was already in the
 * composer comes back once the edit is over.
 */
export function useEditLastMessage(
  chatHistory: ChatMessage[],
  deleteMessage: (messageId: string) => void,
) {
  const [editingId, setEditingId] = useState<string | null>(null);
  const replacedRef = useRef<{ text: string; restore: SetComposerText } | null>(null);
  const lastUserIndex = useMemo(() => lastUserMessageIndex(chatHistory), [chatHistory]);
  const lastUserId = lastUserIndex >= 0 ? chatHistory[lastUserIndex].id : null;
  const activeEditId = editingId != null && editingId === lastUserId ? editingId : null;

  const startEdit = useCallback((message: ChatMessage, setComposerText: SetComposerText) => {
    const text = setComposerText(message.content);
    if (!activeEditId) replacedRef.current = { text, restore: setComposerText };
    setEditingId(message.id);
  }, [activeEditId]);

  const cancelEdit = useCallback((setComposerText: SetComposerText) => {
    setComposerText(replacedRef.current?.text ?? '');
    replacedRef.current = null;
    setEditingId(null);
  }, []);

  const commitEdit = useCallback(() => {
    if (!activeEditId) return;
    deleteMessage(activeEditId);
    const replaced = replacedRef.current;
    replacedRef.current = null;
    if (replaced?.text) replaced.restore(replaced.text);
    setEditingId(null);
  }, [activeEditId, deleteMessage]);

  return { lastUserIndex, editingId: activeEditId, startEdit, cancelEdit, commitEdit };
}
