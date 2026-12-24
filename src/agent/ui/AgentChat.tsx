import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { useCharacterContext } from '../../context';
import { DEFAULT_SETTINGS } from '../../db/characterTypes';
import { activeAgentSkills } from '../../services/agentSkills';
import { applyModelBinding } from '../../services/resolveOperationConfig';
import { contextUsage, historyTokens } from '../hosts/contextUsage';
import type { AgentItem } from '../items/types';
import { AgentReviewModal } from '../review/AgentReviewModal';
import { formatReviewOutcome } from '../review/diff';
import type { ReviewDecisions } from '../review/types';
import { AgentChatPanel } from './AgentChatPanel';
import { agentSamplerSettings } from './agentSampler';
import { formatAgentBusyLabel } from './busyLabel';
import { contextMeterHistory, keptEditsOptions } from './loopHistory';
import type { AgentToolEvent, AgentToolTarget } from './types';
import { showEphemeralToast } from '../../utils/ephemeralToast';
import { useOpenVaultItem } from '../../hooks/useOpenVaultItem';
import { useAgentSession } from './useAgentSession';
import { useWorkingInAnotherTab } from './useAgentWorking';
import { useLeaveWarning } from './useLeaveWarning';
import { usePendingReview } from './usePendingReview';
import { AGENT_NAME } from '../../utils/agentName';

export interface AgentChatControls {
  /** Free to take a message. */
  ready: boolean;
  /** Working, or waiting for you to review. */
  busy: boolean;
  ask: (question: string) => Promise<void>;
}

export interface AgentChatProps<P> {
  item: AgentItem<P>;
  headerLeading?: ReactNode;
  headerActions?: (chat: AgentChatControls) => ReactNode;
  onClose?: () => void;
  /** A part of the open item. */
  onOpenTarget?: (target: AgentToolTarget) => void;
  /** Asked before another item opens. Call `leave` to go on. */
  onLeave?: (leave: () => void) => void;
  /** Return true to handle a suggestion yourself. Others are sent. */
  onSuggestion?: (text: string) => boolean;
  onWorking?: (working: boolean) => void;
  onReviewWaiting?: (waiting: boolean) => void;
  /** Mounted behind something else, so no review may open over it. */
  hidden?: boolean;
  /** Drawn over the chat. */
  children?: (chat: AgentChatControls) => ReactNode;
}

/** The one agent chat. What it may touch and how that is saved comes from `item`. */
export function AgentChat<P>({
  item, headerLeading, headerActions, onClose, onOpenTarget, onLeave, onSuggestion, onWorking, onReviewWaiting, hidden = false, children,
}: AgentChatProps<P>) {
  const { settings } = useCharacterContext();
  const aiConfig = applyModelBinding(settings?.ai ?? DEFAULT_SETTINGS.ai, settings?.agentModel);
  const samplerSettings = settings?.sampler ?? DEFAULT_SETTINGS.sampler;
  const skills = activeAgentSkills(settings);
  const keepEdits = settings?.ui?.agentKeepEdits ?? false;
  const requireReview = item.alwaysReview || (settings?.ui?.requireAgentReview ?? false);

  const { review, open, setOpen, unsaved, hold, settle } = usePendingReview<P>(
    item.type, item.id, (pending) => item.changes(pending).length > 0,
  );
  const [isApplying, setIsApplying] = useState(false);
  const session = useAgentSession({
    aiConfig,
    samplerSettings,
    promptSettings: settings?.prompts ?? DEFAULT_SETTINGS.prompts,
    flushDraft: item.flushDraft,
    lookupToolNames: item.lookupTools,
    chatOwnerType: item.type,
    chatOwnerId: item.id,
    keepEditsInContext: keepEdits,
    createHost: () => item.createHost({
      skills,
      shouldReview: () => requireReview,
      stage: (pending) => {
        if (!item.isEmpty(pending)) session.holdRunForReview(hold(pending));
      },
      noteRenumbered: session.noteRenumberedEntries,
    }),
  });
  useLeaveWarning(session.isProcessing || unsaved);
  const elsewhere = useWorkingInAnotherTab(item.type, item.id, session.reload);
  useEffect(() => { onWorking?.(session.isProcessing); }, [session.isProcessing, onWorking]);
  useEffect(() => { onReviewWaiting?.(!!review); }, [review, onReviewWaiting]);

  const changes = useMemo(() => (review ? item.changes(review) : []), [item, review]);

  const apply = async (decisions: ReviewDecisions) => {
    if (!review) return;
    setIsApplying(true);
    try {
      const renumbered = new Map<number, number>();
      const result = await item.applyReview(review, changes, decisions, renumbered);
      // The open review now shows the newer text, so the user can decide again.
      if (result === 'stale') return;
      if (result === 'saved') {
        session.noteRenumberedEntries(renumbered);
        session.noteReviewOutcome(formatReviewOutcome(changes, decisions, renumbered));
      }
      settle();
    } finally {
      setIsApplying(false);
    }
  };

  const discard = () => {
    session.noteReviewOutcome(formatReviewOutcome([], null));
    settle();
  };

  const sampler = useMemo(() => agentSamplerSettings(samplerSettings), [samplerSettings]);
  const { chatHistory, toolEventsByMessageId, errorByMessageId, livePromptTokens } = session;
  // The estimate rebuilds the catalogs and encodes the whole chat, so it is skipped while a live count is shown.
  const usage = useMemo(() => contextUsage(
    livePromptTokens ?? item.basePromptTokens(skills) + historyTokens(contextMeterHistory(
      chatHistory, toolEventsByMessageId, item.lookupTools, errorByMessageId,
      keptEditsOptions(keepEdits, sampler, aiConfig.modelId),
    )),
    sampler.contextLength,
  ), [aiConfig.modelId, chatHistory, errorByMessageId, item, keepEdits, livePromptTokens, sampler, skills, toolEventsByMessageId]);

  const openItem = useOpenVaultItem();
  const openTarget = (target: NonNullable<AgentToolEvent['target']>) => {
    if (target.type !== 'item') {
      onOpenTarget?.(target);
      return;
    }
    const leave = () => void openItem(target.itemType, target.id, {
      onMissing: () => showEphemeralToast({ type: 'error', title: `This ${target.itemType} was deleted` }),
    });
    if (onLeave) onLeave(leave);
    else leave();
  };

  const busy = session.isProcessing || !!review;
  const controls: AgentChatControls = { ready: !busy && !elsewhere && !session.isHydrating, busy, ask: session.handleAsk };

  return (
    <>
      <AgentChatPanel
        session={session}
        title={AGENT_NAME}
        emptyBody={item.emptyBody}
        contextLabels={item.contextLabels}
        contextEmptyHint={item.contextEmptyHint}
        composerHint={item.composerHint}
        contextUsage={usage}
        headerLeading={headerLeading}
        headerActions={headerActions?.(controls)}
        onClose={onClose}
        onOpenTarget={openTarget}
        showReasoning={aiConfig.showReasoning ?? true}
        requireReview={requireReview}
        pendingCount={changes.length}
        reviewOpen={open}
        openReview={() => setOpen(true)}
        elsewhere={elsewhere}
        lookupTools={item.lookupTools}
        emptySuggestions={item.suggestions}
        onSuggestion={onSuggestion && ((text) => { if (!onSuggestion(text)) void session.handleAsk(text); })}
        mentionOptions={() => item.mentions(skills)}
        busyLabel={session.busyAction ? formatAgentBusyLabel(session.busyAction, item.entries) : ''}
      />
      {children?.(controls)}
      {!hidden && review && open && (
        <AgentReviewModal
          changes={changes}
          isApplying={isApplying}
          onApply={(decisions) => void apply(decisions)}
          onDiscard={discard}
          onMinimize={() => setOpen(false)}
        />
      )}
    </>
  );
}
