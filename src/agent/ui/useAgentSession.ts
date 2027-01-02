import { useEffect, useLayoutEffect, useMemo, useReducer } from 'react';
import type { ChatMessage } from '../../components/ai/types';
import { lastUserMessageIndex } from '../../components/ai/utils';
import type { ChatOwnerType, ChatPanel } from '../../db/characterTypes';
import type { AgentRunView, AgentSession, AgentSessionOptions } from '../session/session';
import { closeSession, openSession, sessionFor } from '../session/sessions';
import { clipAgentHistoryWindow } from '../session/transcript';
import type { AgentToolEvent } from './types';

export { clipAgentHistoryWindow, lastUserMessageIndex };

export interface UseAgentSessionOptions extends AgentSessionOptions {
  chatOwnerType: ChatOwnerType;
  chatOwnerId: string;
  chatPanel?: ChatPanel;
}

export interface UseAgentSessionReturn extends AgentRunView {
  chatHistory: ChatMessage[];
  toolEventsByMessageId: Record<string, AgentToolEvent[]>;
  errorByMessageId: Record<string, string>;
  error: string | null;
  /** Queued while a run is going. Resolves false when nothing was sent. */
  handleAsk: (question: string) => Promise<boolean>;
  handleRegenerate: () => Promise<void>;
  handleNewChat: () => void;
  handleDeleteMessage: (messageId: string) => void;
  handleAbort: () => void;
  sendQueuedNow: () => void;
  /** Takes the queued message back and returns its text. */
  unqueue: () => string;
  /** Loads the chat again, for what another tab added. */
  reload: () => void;
  clearError: () => void;
  /** Records the review result on the last run so the next run knows what landed. */
  noteReviewOutcome: (note: string) => void;
  /** Marks the last run's edits the user turned down. Call before `noteRenumberedEntries`. */
  noteDeniedEdits: (isDenied: (event: AgentToolEvent) => boolean) => void;
  /** Call when a run's writes are staged for review. Until `saved` resolves true, leaving is noted on the next load. */
  holdRunForReview: (saved: Promise<boolean>) => void;
  /** After a save that gave the run's added entries new ids, so its rows and history name the saved ids. */
  noteRenumberedEntries: (renumbered: ReadonlyMap<number, number>) => void;
  isAIConfigured: boolean;
  isHydrating: boolean;
  hasOlderMessages: boolean;
  handleLoadOlder: () => Promise<void>;
}

function sessionActions(session: AgentSession) {
  const { chat } = session;
  return {
    handleAsk: session.ask,
    handleRegenerate: session.regenerate,
    handleNewChat: session.newChat,
    handleDeleteMessage: session.deleteMessage,
    handleAbort: session.stop,
    sendQueuedNow: session.sendQueuedNow,
    unqueue: session.unqueue,
    reload: session.reload,
    clearError: () => chat.setError(null),
    noteReviewOutcome: (note: string) => chat.noteReviewOutcome(note),
    noteDeniedEdits: (isDenied: (event: AgentToolEvent) => boolean) => chat.noteDeniedEdits(isDenied),
    holdRunForReview: (saved: Promise<boolean>) => chat.holdForReview(saved),
    noteRenumberedEntries: (renumbered: ReadonlyMap<number, number>) => chat.noteRenumberedEntries(renumbered),
    handleLoadOlder: () => chat.loadOlder(),
  };
}

export function useAgentSession(options: UseAgentSessionOptions): UseAgentSessionReturn {
  const { chatOwnerType, chatOwnerId, chatPanel = 'agent' } = options;
  const session = useMemo(
    () => sessionFor({ ownerType: chatOwnerType, ownerId: chatOwnerId, panel: chatPanel }),
    [chatOwnerType, chatOwnerId, chatPanel],
  );
  const actions = useMemo(() => sessionActions(session), [session]);
  const [, redraw] = useReducer((count: number) => count + 1, 0);
  const { chat, run } = session.getView();

  useLayoutEffect(() => session.configure(options));

  // useSyncExternalStore would redraw between a tool starting and finishing; state updates are grouped.
  useEffect(() => session.subscribe(redraw), [session]);

  useEffect(() => {
    openSession(session);
    return () => closeSession(session);
  }, [session]);


  return {
    ...run,
    ...actions,
    chatHistory: chat.history,
    toolEventsByMessageId: chat.toolEvents,
    errorByMessageId: chat.errors,
    error: chat.error,
    isHydrating: chat.hydrating,
    hasOlderMessages: chat.hasOlder,
    isAIConfigured: Boolean(options.aiConfig.modelId?.trim()),
  };
}
