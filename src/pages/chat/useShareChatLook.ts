import { useEffect, useRef } from 'react';
import type { StoredChatPromptSummary, VaultChatNode } from '../../db/characterTypes';
import { foldSummaries, isSummary } from '../../services/chat';
import { replyLore } from '../../services/chat/replyLore';
import { setChatLook, setChatReplying } from '../../utils/chatLook';

/** Tells the mascot when a reply is being written, what each new reply brought in, and when a summary was made. */
export function useShareChatLook(characterId: string, path: readonly VaultChatNode[], isGenerating: boolean): void {
  const beforeRef = useRef<{ prompt?: StoredChatPromptSummary; summaries: Set<unknown>; last?: VaultChatNode } | null>(null);
  const shownRef = useRef<StoredChatPromptSummary | undefined>(undefined);
  const madeRef = useRef<{ leafId?: string; count: number } | null>(null);

  useEffect(() => {
    const { prompt, rows, alwaysOn, stillOn } = replyLore(path);
    const before = beforeRef.current;
    if (isGenerating) {
      beforeRef.current ??= { prompt, summaries: new Set(path.map((node) => node.summary)), last: path.at(-1) };
      setChatReplying(true);
      return;
    }
    beforeRef.current = null;

    const last = path.at(-1);
    setChatReplying(false, last?.role === 'character' && last !== before?.last);
    const leafId = last?.id;
    const made = before && foldSummaries(path).find((item) => isSummary(item) && !before.summaries.has(item.node.summary));
    if (made && isSummary(made)) madeRef.current = { leafId, count: made.nodes.length };
    else if (madeRef.current?.leafId !== leafId) madeRef.current = null;
    const summarized = madeRef.current?.count;

    const sameReply = JSON.stringify(prompt) === JSON.stringify(shownRef.current);
    shownRef.current = prompt;
    const news = made ? 1 : before && prompt !== before.prompt ? rows.length : sameReply ? undefined : 0;
    setChatLook(rows.length > 0 || summarized ? { characterId, rows, alwaysOn, stillOn, summarized } : null, news);
  }, [characterId, isGenerating, path]);

  useEffect(() => () => {
    setChatLook(null);
    setChatReplying(false);
  }, []);
}
