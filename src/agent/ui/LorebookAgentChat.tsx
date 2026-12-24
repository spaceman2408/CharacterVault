import React, { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { AgentChatPanel } from './AgentChatPanel';
import type {
  AgentSkill,
  AIConfig,
  CharacterBook,
  ChatOwnerType,
  PromptSettings,
  SamplerSettings,
} from '../../db/characterTypes';
import { computeAgentContextUsage, usageStatus } from '../hosts/lorebook/contextUsage';
import { AgentReviewModal } from '../review/AgentReviewModal';
import {
  applyLorebookReview,
  diffLorebookReview,
  formatReviewOutcome,
  reviewIsStale,
  reviewLorebookChanges,
} from '../review/diff';
import type { LorebookReviewPayload, ReviewDecisions } from '../review/types';
import { formatAgentBusyLabel } from './busyLabel';
import { agentSamplerSettings } from './agentSampler';
import { contextMeterHistory, keptEditsOptions } from './loopHistory';
import { LOREBOOK_LOOKUP_TOOLS } from './notices';
import { lorebookMentions, skillMentions } from './mentions';
import { lorebookSuggestions } from './suggestions';
import type { AgentToolTarget } from './types';
import { useWorkingInAnotherTab } from './useAgentWorking';
import { useLeaveWarning } from './useLeaveWarning';
import { sayItemDeleted } from '../../services/agentReviewStore';
import { usePendingReview } from './usePendingReview';
import { useLorebookAgent, type SetAgentBook } from './useLorebookAgent';

export interface LorebookAgentChatProps {
  aiConfig: AIConfig;
  samplerSettings: SamplerSettings;
  promptSettings: PromptSettings;
  getBook: () => CharacterBook;
  setBook: SetAgentBook;
  getCustomContext: () => Promise<string | null>;
  flushDraft: () => void | Promise<void>;
  takeSnapshot: () => Promise<void>;
  customContextIncluded: boolean;
  customContextCharLength?: number;
  headerLeading?: ReactNode;
  headerActions?: ReactNode;
  onClose?: () => void;
  onOpenTarget?: (target: AgentToolTarget) => void;
  requireReview?: boolean;
  keepEdits?: boolean;
  skills?: readonly AgentSkill[];
  chatOwnerType: ChatOwnerType;
  chatOwnerId: string;
  title?: string;
  emptyBody?: string;
  contextEmptyHint?: string;
  composerHint?: string;
}

export function LorebookAgentChat({
  aiConfig,
  samplerSettings,
  promptSettings,
  getBook,
  setBook,
  getCustomContext,
  flushDraft,
  takeSnapshot,
  customContextIncluded,
  customContextCharLength = 0,
  headerLeading,
  headerActions,
  onClose,
  title = 'Lorebook agent',
  emptyBody = 'Ask it to build or extend this book from custom context. It can add entries directly. Use Snapshots if you need to roll back.',
  contextEmptyHint = 'Custom context is optional. Enable it in the lorebook sidebar to give the agent source notes.',
  composerHint = 'Stop, then Send to retry · Writes go into this book',
  onOpenTarget,
  requireReview = false,
  keepEdits = false,
  skills,
  chatOwnerType,
  chatOwnerId,
}: LorebookAgentChatProps): React.ReactElement {
  const { review, open: reviewOpen, setOpen: setReviewOpen, unsaved, hold, settle } = usePendingReview<LorebookReviewPayload>(
    chatOwnerType,
    chatOwnerId,
    (pending) => reviewLorebookChanges(pending, getBook()).length > 0,
  );
  const [isApplyingReview, setIsApplyingReview] = useState(false);
  const shouldReview = useCallback(() => requireReview, [requireReview]);
  const holdRunRef = useRef<(saved: Promise<boolean>) => void>(() => undefined);

  const handlePendingReview = useCallback((pending: LorebookReviewPayload) => {
    if (diffLorebookReview(pending).length === 0) return;
    holdRunRef.current(hold(pending));
  }, [hold]);

  const session = useLorebookAgent({
    aiConfig,
    samplerSettings,
    promptSettings,
    getBook,
    setBook,
    getCustomContext,
    flushDraft,
    takeSnapshot,
    shouldReview,
    onPendingReview: handlePendingReview,
    chatOwnerType,
    chatOwnerId,
    keepEditsInContext: keepEdits,
    skills,
  });
  const { noteReviewOutcome, holdRunForReview, noteRenumberedEntries } = session;
  useEffect(() => {
    holdRunRef.current = holdRunForReview;
  }, [holdRunForReview]);
  useLeaveWarning(session.isProcessing || unsaved);
  const elsewhere = useWorkingInAnotherTab(chatOwnerType, chatOwnerId, session.reload);

  const latestBook = getBook();
  const reviewChanges = useMemo(
    () => (review ? reviewLorebookChanges(review, latestBook) : []),
    [review, latestBook],
  );

  const handleApplyReview = useCallback(
    async (decisions: ReviewDecisions) => {
      if (!review) return;
      setIsApplyingReview(true);
      try {
        await takeSnapshot();
        const renumbered = new Map<number, number>();
        let stale = false;
        const saved = await setBook((latest) => {
          renumbered.clear();
          stale = reviewIsStale(reviewChanges, reviewLorebookChanges(review, latest), decisions);
          return stale ? null : applyLorebookReview(review, decisions, latest, renumbered);
        });
        if (!saved) {
          sayItemDeleted('lorebook');
          settle();
          return;
        }
        // The open review now shows the newer text, so the user can decide again.
        if (stale) return;
        noteRenumberedEntries(renumbered);
        noteReviewOutcome(formatReviewOutcome(reviewChanges, decisions, renumbered));
        settle();
      } finally {
        setIsApplyingReview(false);
      }
    },
    [noteRenumberedEntries, noteReviewOutcome, review, reviewChanges, setBook, settle, takeSnapshot],
  );

  const handleDiscardReview = useCallback(() => {
    noteReviewOutcome(formatReviewOutcome([], null));
    settle();
  }, [noteReviewOutcome, settle]);

  const contextLabels = useMemo(() => {
    const labels = ['Entry catalog'];
    if (customContextIncluded) labels.unshift('Custom context');
    return labels;
  }, [customContextIncluded]);

  const agentSampler = useMemo(() => agentSamplerSettings(samplerSettings), [samplerSettings]);

  // While a live prompt count is pinned, the idle estimate is never shown — skip
  // the catalog rebuild + full-history encode that would otherwise run per commit.
  const contextUsage = useMemo(() => {
    if (session.livePromptTokens != null) {
      const limit = Math.max(1, agentSampler.contextLength || 0);
      const percentage = Math.min(100, (session.livePromptTokens / limit) * 100);
      return {
        tokens: session.livePromptTokens,
        limit,
        percentage,
        status: usageStatus(percentage),
      };
    }
    return computeAgentContextUsage({
      book: getBook(),
      customContextCharLength,
      customContextIncluded,
      history: contextMeterHistory(
        session.chatHistory,
        session.toolEventsByMessageId,
        LOREBOOK_LOOKUP_TOOLS,
        session.errorByMessageId,
        keptEditsOptions(keepEdits, agentSampler, aiConfig.modelId),
      ),
      contextLength: agentSampler.contextLength,
      skills,
    });
  }, [
    aiConfig.modelId,
    customContextCharLength,
    customContextIncluded,
    getBook,
    keepEdits,
    agentSampler,
    skills,
    session.chatHistory,
    session.errorByMessageId,
    session.livePromptTokens,
    session.toolEventsByMessageId,
  ]);


  return (
    <>
    <AgentChatPanel
      session={session}
      title={title}
      emptyBody={emptyBody}
      contextLabels={contextLabels}
      contextEmptyHint={contextEmptyHint}
      composerHint={composerHint}
      contextUsage={contextUsage}
      headerLeading={headerLeading}
      headerActions={headerActions}
      onClose={onClose}
      onOpenTarget={onOpenTarget}
      showReasoning={aiConfig.showReasoning ?? true}
      requireReview={requireReview}
      pendingCount={reviewChanges.length}
      reviewOpen={reviewOpen}
      elsewhere={elsewhere}
      openReview={() => setReviewOpen(true)}
      lookupTools={LOREBOOK_LOOKUP_TOOLS}
      emptySuggestions={lorebookSuggestions(getBook(), customContextIncluded)}
      mentionOptions={() => [...lorebookMentions(getBook()), ...skillMentions(skills)]}
      busyLabel={session.busyAction ? formatAgentBusyLabel(session.busyAction, getBook().entries) : ''}
    />
    {review && reviewOpen && (
      <AgentReviewModal
        changes={reviewChanges}
        isApplying={isApplyingReview}
        onApply={(decisions) => void handleApplyReview(decisions)}
        onDiscard={handleDiscardReview}
        onMinimize={() => setReviewOpen(false)}
      />
    )}
    </>
  );
}
