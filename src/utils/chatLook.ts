import { useSyncExternalStore } from 'react';
import { countMessages } from '../services/chat/chatSummary';
import type { LoreRow } from '../services/chat/replyLore';

/** What the mascot can tell about the open chat. */
export interface ChatLook {
  characterId: string;
  rows: LoreRow[];
  alwaysOn: number;
  stillOn: number;
  /** Messages in the summary that was just made. */
  summarized?: number;
}

export const summaryLine = (count: number) => `Summary made · ${countMessages(count)}`;

export const loreTitle = ({ rows, summarized }: ChatLook) =>
  (rows.length > 0 ? 'New lore' : summaryLine(summarized ?? 0));

interface State {
  look: ChatLook | null;
  /** How many things in it the user has not seen yet. */
  news: number;
  /** Goes up with each piece of news. */
  notices: number;
  /** A character is writing. */
  replying: boolean;
  /** Goes up with each reply that came in. */
  replies: number;
}

let state: State = { look: null, news: 0, notices: 0, replying: false, replies: 0 };
const listeners = new Set<() => void>();

function update(next: Partial<State>): void {
  state = { ...state, ...next };
  listeners.forEach((listener) => listener());
}

/** Leave `news` out when the chat only changed around it, so what is unseen stays unseen. */
export function setChatLook(look: ChatLook | null, news?: number): void {
  if (!look && !state.look) return;
  update({ look, news: look ? news ?? state.news : 0, notices: state.notices + (look && news ? 1 : 0) });
}

export function setChatReplying(replying: boolean, arrived = false): void {
  if (state.replying !== replying) update({ replying, replies: state.replies + (arrived ? 1 : 0) });
}

export function markChatLookSeen(): void {
  if (state.news > 0) update({ news: 0 });
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function useChatLook(): State {
  return useSyncExternalStore(subscribe, () => state);
}
