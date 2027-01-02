import { useCallback, useMemo, type ReactNode } from 'react';
import type { ComposerMention } from '../../components/ai/composerMentions';
import type { AgentContextUsage } from '../hosts/contextUsage';
import type { UseAgentSessionReturn } from './useAgentSession';
import { Loader2 } from 'lucide-react';
import { AIChatView } from '../../components/ai/AIChatView';
import { useEditLastMessage } from '../../components/ai/hooks/useEditLastMessage';
import type { ChatMessage, SetComposerText } from '../../components/ai/types';
import { stripFences } from '../core/stripFences';
import { AgentChatMessage } from './AgentChatMessage';
import { AgentReviewStatus } from './AgentReviewStatus';
import { LiveSpeech } from './LiveSpeech';
import { LiveThinking } from './LiveThinking';
import {
  agentNewChatWarning,
  CONTINUE_MESSAGE,
  interruptedRunMessageIds,
  lastRunKeptEdits,
  messageNotices,
  shouldRenderAgentMessage,
  shownToolEvents,
  silentTurnBlocks,
  visibleToolEvents,
  writeRecapLine,
} from './notices';
import type { AgentToolEvent, VaultItemTarget } from './types';
import { AGENT_NAME } from '../../utils/agentName';
import { showEphemeralToast } from '../../utils/ephemeralToast';

interface AgentChatPanelProps {
  draftKey: string;
  session: UseAgentSessionReturn;
  title: string;
  emptyBody: string;
  contextLabels: string[];
  contextEmptyHint: string;
  composerHint: string;
  contextUsage: AgentContextUsage;
  headerLeading?: ReactNode;
  headerActions?: ReactNode;
  onClose?: () => void;
  onOpenTarget?: (target: NonNullable<AgentToolEvent['target']>) => void;
  onDeleteItem?: (target: VaultItemTarget) => void;
  showReasoning: boolean;
  requireReview: boolean;
  pendingCount: number;
  reviewOpen: boolean;
  openReview: () => void;
  lookupTools: ReadonlySet<string>;
  emptySuggestions: readonly string[];
  mentionOptions: () => ComposerMention[];
  busyLabel: string;
  onSuggestion?: (text: string) => void;
  /** Why the chat cannot be used right now. */
  elsewhere?: string;
}

export function AgentChatPanel({
  draftKey, session, title, emptyBody, contextLabels, contextEmptyHint, composerHint, contextUsage,
  headerLeading, headerActions, onClose, onOpenTarget, onDeleteItem, showReasoning, requireReview,
  pendingCount, reviewOpen, openReview, lookupTools, emptySuggestions, mentionOptions, busyLabel, onSuggestion, elsewhere,
}: AgentChatPanelProps) {
  const review = pendingCount > 0;
  const handleAskGuarded = useCallback(
    (question: string) => {
      if (review) {
        openReview();
        return Promise.resolve(false);
      }
      return session.handleAsk(question);
    },
    [openReview, review, session],
  );

  const handleContinue = useCallback(() => {
    void handleAskGuarded(CONTINUE_MESSAGE);
  }, [handleAskGuarded]);

  const sayEditsStay = useCallback(() => {
    if (!lastRunKeptEdits(session.chatHistory, session.toolEventsByMessageId)) return;
    showEphemeralToast({ type: 'info', title: "The last try's edits stay", message: 'New ones go on top of them.' });
  }, [session.chatHistory, session.toolEventsByMessageId]);

  const handleRegenerateGuarded = useCallback(() => {
    if (review) {
      openReview();
      return Promise.resolve();
    }
    sayEditsStay();
    return session.handleRegenerate();
  }, [openReview, review, sayEditsStay, session]);

  // The review outcome is noted on the last agent reply, so deleting replies would move it to an earlier run.
  const handleDeleteGuarded = useCallback(
    (messageId: string) => {
      if (review) {
        openReview();
        return;
      }
      session.handleDeleteMessage(messageId);
    },
    [openReview, review, session],
  );

  const { lastUserIndex, editingId, startEdit, cancelEdit, commitEdit } = useEditLastMessage(
    session.chatHistory,
    session.handleDeleteMessage,
  );

  const handleEditGuarded = useCallback(
    (message: ChatMessage, setComposerText: SetComposerText) => {
      if (review) {
        openReview();
        return;
      }
      startEdit(message, setComposerText);
    },
    [openReview, review, startEdit],
  );

  const handleComposerAsk = useCallback(
    (question: string) => {
      if (!review && !session.isProcessing) {
        if (editingId) sayEditsStay();
        commitEdit();
      }
      return handleAskGuarded(question);
    },
    [commitEdit, editingId, handleAskGuarded, review, sayEditsStay, session.isProcessing],
  );

  const lostMessageIds = useMemo(
    () => interruptedRunMessageIds(session.chatHistory, session.toolEventsByMessageId),
    [session.chatHistory, session.toolEventsByMessageId],
  );

  const turnBlocks = useMemo(
    () =>
      silentTurnBlocks(
        session.chatHistory,
        session.toolEventsByMessageId,
        session.errorByMessageId,
        showReasoning,
      ),
    [session.chatHistory, session.errorByMessageId, session.toolEventsByMessageId, showReasoning],
  );

  const renderMessage = useCallback(
    (message: ChatMessage, index: number, setComposerText: SetComposerText) => {
      const block = turnBlocks.get(message.id);
      if (block === null) return null;
      const lastIndex = block?.lastIndex ?? index;
      const last = session.chatHistory[lastIndex] ?? message;
      const events = (block?.ids ?? [message.id]).flatMap((id) => session.toolEventsByMessageId[id] ?? []);
      const notices = messageNotices(session.errorByMessageId[last.id], events);
      const toolEvents = shownToolEvents(events, lookupTools);
      const writes = visibleToolEvents(events, lookupTools);
      const writesLost = lostMessageIds.has(message.id);
      const speech = message.role === 'assistant' ? stripFences(message.content) : message.content;
      const recapLine = speech ? null : writeRecapLine(writes, writesLost);
      if (
        !shouldRenderAgentMessage(
          message.role,
          speech,
          toolEvents,
          notices,
          showReasoning ? message.reasoning ?? '' : '',
        )
      ) {
        return null;
      }
      return (
        <AgentChatMessage
          message={block ? { ...message, timestamp: last.timestamp, stats: last.stats } : message}
          messageIndex={lastIndex}
          chatHistoryLength={session.chatHistory.length}
          isProcessing={session.isProcessing}
          showReasoning={showReasoning}
          showRegenerate
          notices={notices}
          toolEvents={toolEvents}
          writesLost={writesLost}
          recapLine={recapLine}
          onRegenerate={handleRegenerateGuarded}
          onDelete={handleDeleteGuarded}
          onOpenTarget={onOpenTarget}
          onDeleteItem={session.isProcessing ? undefined : onDeleteItem}
          onContinue={
            lastIndex === session.chatHistory.length - 1 && !session.isProcessing
              ? handleContinue
              : undefined
          }
          onEdit={
            index === lastUserIndex
              ? () => handleEditGuarded(message, setComposerText)
              : undefined
          }
          onCancelEdit={
            message.id === editingId ? () => cancelEdit(setComposerText) : undefined
          }
        />
      );
    },
    [
      cancelEdit,
      onDeleteItem,
      editingId,
      handleContinue,
      handleDeleteGuarded,
      handleEditGuarded,
      handleRegenerateGuarded,
      lastUserIndex,
      lookupTools,
      lostMessageIds,
      onOpenTarget,
      session.errorByMessageId,
      session.isProcessing,
      session.toolEventsByMessageId,
      session.chatHistory,
      showReasoning,
      turnBlocks,
    ],
  );

  return (
    <AIChatView
      draftKey={draftKey}
      title={title}
      emptyTitle={title}
      emptyBody={emptyBody}
      placeholder={`Tell ${AGENT_NAME} what to add…`}
      contextLabels={contextLabels}
      contextEmptyHint={contextEmptyHint}
      composerHint={composerHint}
      composerDisabled={review || elsewhere !== undefined}
      composerDisabledPlaceholder={elsewhere ?? `${AGENT_NAME}'s edits are waiting. Use the yellow Review button…`}
      composerDisabledHint={elsewhere ?? 'Review pending. Accept or reject via the yellow Review button above'}
      newChatWarning={agentNewChatWarning(session.isProcessing)}
      headerLeading={headerLeading}
      headerActions={
        <>
          <AgentReviewStatus
            requireReview={requireReview}
            pendingCount={review && !reviewOpen ? pendingCount : null}
            onOpen={openReview}
          />
          {headerActions}
        </>
      }
      showReasoning={false}
      showRegenerate
      showStreamDraft={false}
      contextUsage={contextUsage}
      chatHistory={session.chatHistory}
      isProcessing={session.isProcessing}
      error={session.chatHistory.length === 0 ? session.error : null}
      isStreaming={session.isStreaming}
      streamingContent={session.streamingContent}
      streamingReasoning={session.streamingReasoning}
      handleAsk={handleComposerAsk}
      handleRegenerate={handleRegenerateGuarded}
      handleNewChat={session.handleNewChat}
      handleDeleteMessage={handleDeleteGuarded}
      handleAbort={session.handleAbort}
      queue={{ message: session.queued, sendNow: session.sendQueuedNow, takeBack: session.unqueue }}
      clearError={session.clearError}
      isHydrating={session.isHydrating}
      hasOlderMessages={session.hasOlderMessages}
      onLoadOlder={session.handleLoadOlder}
      onClose={onClose}
      onSuggestion={onSuggestion}
      emptySuggestions={emptySuggestions}
      mentionOptions={mentionOptions}
      renderMessage={renderMessage}
      processingIndicator={
        <div className="py-1 text-fg-muted">
          <div className="flex items-center gap-2">
            <Loader2 className="h-3.5 w-3.5 shrink-0 animate-spin" />
            <span className="text-xs">
              {session.busyAction
                ? busyLabel
                : 'Working…'}
            </span>
          </div>
          {showReasoning ? (
            <LiveThinking text={session.streamingReasoning} />
          ) : null}
          <LiveSpeech text={session.streamingContent} isStreaming={session.isStreaming} />
        </div>
      }
    />
  );
}
