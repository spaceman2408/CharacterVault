import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { createVaultEdits } from '../hosts/vault/edits';
import { applyOtherReview } from '../items/others';
import { borrowItem } from '../session/runLock';
import { subscribeAgentRequests, takeAgentMessage } from '../session/showAgent';
import { useCharacterContext } from '../../context';
import { DEFAULT_SETTINGS } from '../../db/characterTypes';
import { activeAgentSkills } from '../../services/agentSkills';
import { applyModelBinding } from '../../services/resolveOperationConfig';
import { contextUsage, historyTokens } from '../hosts/contextUsage';
import type { AgentItem } from '../items/types';
import { AgentReviewModal, type GroupDecisions, type ReviewGroup } from '../review/AgentReviewModal';
import { isDeniedEdit } from '../review/denied';
import { formatReviewOutcome } from '../review/diff';
import { AgentChatPanel } from './AgentChatPanel';
import { DeleteItemDialog } from './DeleteItemDialog';
import { agentSamplerSettings } from './agentSampler';
import { formatAgentBusyLabel } from './busyLabel';
import { contextMeterHistory, keptEditsOptions } from './loopHistory';
import type { AgentToolEvent, AgentToolTarget, VaultItemTarget } from './types';
import { showEphemeralToast } from '../../utils/ephemeralToast';
import { useOpenVaultItem } from '../../hooks/useOpenVaultItem';
import { composerKey, returnToComposer } from '../../components/ai/composerDrafts';
import { useAgentSession } from './useAgentSession';
import { useChangedFromAnotherChat, useWorkingInAnotherTab } from './useAgentWorking';
import { CHANGED_ELSEWHERE_HINT, WORKING_ELSEWHERE_HINT } from './notices';
import { useLeaveWarning } from './useLeaveWarning';
import { usePendingReview, type WaitingReview } from './usePendingReview';
import { useOtherReviews } from './useOtherReviews';
import { AGENT_NAME } from '../../utils/agentName';

export interface AgentChatControls {
  /** Free to take a message. */
  ready: boolean;
  /** Working, or waiting for you to review. */
  busy: boolean;
  ask: (question: string) => Promise<unknown>;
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
    createHost: () => {
      const vaultEdits = createVaultEdits((ownerType, ownerId) => borrowItem({ ownerType, ownerId, panel: 'agent' }));
      let own: P | undefined;
      const host = item.createHost({
        skills,
        shouldReview: () => requireReview,
        stage: (pending) => { if (!item.isEmpty(pending)) own = pending; },
        noteRenumbered: session.noteRenumberedEntries,
        vaultEdits,
      });
      return {
        ...host,
        flush: async () => {
          try {
            await host.flush?.();
          } finally {
            // Held even when the open item could not be saved, so other items keep their changes.
            const others = vaultEdits.waiting();
            if (others.length > 0) own ??= item.draftReview?.();
            if (own !== undefined || others.length > 0) session.holdRunForReview(hold({ own, others }));
          }
        },
        dispose: vaultEdits.release,
      };
    },
  });
  useLeaveWarning(session.isProcessing || unsaved);
  const inAnotherTab = useWorkingInAnotherTab(item.type, item.id, session.reload);
  const fromAnotherChat = useChangedFromAnotherChat(item.type, item.id);
  const elsewhere = fromAnotherChat ? CHANGED_ELSEWHERE_HINT : inAnotherTab ? WORKING_ELSEWHERE_HINT : undefined;
  useEffect(() => { onWorking?.(session.isProcessing); }, [session.isProcessing, onWorking]);
  useEffect(() => { onReviewWaiting?.(!!review); }, [review, onReviewWaiting]);

  const others = useOtherReviews(review?.others);
  const groups = useMemo<ReviewGroup[]>(() => [
    ...(review?.own === undefined ? [] : [{ key: 'own', type: item.type, changes: item.changes(review.own) }]),
    ...(others ?? []).map(({ type, id, name, changes }) => ({ key: id, type, name, changes })),
  ], [item, others, review]);
  const pendingCount = groups.reduce((count, group) => count + group.changes.length, 0);

  /** Each item is saved by itself. What could not be saved stays in the review. */
  const apply = async (decisions: GroupDecisions) => {
    if (!review || !others) return;
    setIsApplying(true);
    try {
      const outcomes: string[] = [];
      const left: WaitingReview<P> = { others: [] };
      for (const group of groups) {
        const chosen = decisions[group.key] ?? {};
        const renumbered = new Map<number, number>();
        const approved = Object.values(chosen).some((decision) => decision.approved);
        const other = others.find((edit) => edit.id === group.key);
        const save = () => (other
          ? applyOtherReview(other, chosen, renumbered)
          : item.applyReview(review.own!, group.changes, chosen, renumbered));
        const result = approved ? await save().catch((error: unknown) => {
          console.error('Failed to save a reviewed item:', error);
          showEphemeralToast({ type: 'error', title: `Couldn't save ${other ? `“${other.name}”` : 'your changes'}`, message: 'They are still in the review.' });
          return 'busy' as const;
        }) : 'saved';
        // The open review now shows the newer text, so the user can decide again.
        if (result === 'stale' || result === 'busy') {
          if (other) left.others.push({ type: other.type, id: other.id, name: other.name, payload: other.payload });
          else left.own = review.own;
        } else if (result === 'saved' && group.changes.length > 0) {
          session.noteDeniedEdits((event) => isDeniedEdit(event, group, decisions));
          if (!other) session.noteRenumberedEntries(renumbered);
          const outcome = formatReviewOutcome(group.changes, chosen, renumbered);
          outcomes.push(other ? `In “${other.name}” (${other.type}): ${outcome}` : outcome);
        }
      }
      const waiting = left.own !== undefined || left.others.length > 0;
      if (waiting && left.others.length + Number(left.own !== undefined) === review.others.length + Number(review.own !== undefined)) return;
      if (outcomes.length > 0) session.noteReviewOutcome(outcomes.join(' '));
      if (waiting) await hold({ own: left.own ?? (review.own === undefined ? undefined : item.draftReview?.()), others: left.others });
      else settle();
    } finally {
      setIsApplying(false);
    }
  };

  const nothingLeft = !!review?.others.length && !!others && pendingCount === 0 && !isApplying;
  const { noteReviewOutcome } = session;
  useEffect(() => {
    if (!nothingLeft) return;
    noteReviewOutcome('Nothing was left to review: the items were deleted or already match.');
    showEphemeralToast({ type: 'info', title: 'Nothing left to review', message: 'The items were deleted or already match.' });
    settle();
  }, [noteReviewOutcome, nothingLeft, settle]);

  const discard = () => {
    session.noteDeniedEdits((event) => groups.some((group) => isDeniedEdit(event, group, null)));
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

  const [deleting, setDeleting] = useState<VaultItemTarget | null>(null);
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
  const { ready } = controls;
  const takesMessage = ready || (session.isProcessing && !elsewhere);
  const refusal = elsewhere || (review ? `Check ${AGENT_NAME}'s changes first` : undefined);
  const { handleAsk } = session;
  const draftKey = composerKey('agent', item.type, item.id);
  useEffect(() => {
    if (!takesMessage && !refusal) return;
    const send = () => {
      const message = takeAgentMessage(item.type, item.id);
      if (!message) return;
      const refuse = (reason = 'Try again in a moment') => {
        returnToComposer(draftKey, message);
        showEphemeralToast({ type: 'error', title: "Your message wasn't sent", message: `${reason}. It's in the message box.` });
      };
      if (!takesMessage) refuse(refusal);
      else void handleAsk(message).then((sent) => { if (!sent) refuse(); });
    };
    send();
    return subscribeAgentRequests(send);
  }, [draftKey, handleAsk, item.id, item.type, refusal, takesMessage]);

  return (
    <>
      <AgentChatPanel
        draftKey={draftKey}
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
        onDeleteItem={setDeleting}
        showReasoning={aiConfig.showReasoning ?? true}
        requireReview={requireReview}
        pendingCount={pendingCount}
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
      {!hidden && deleting && <DeleteItemDialog target={deleting} onClose={() => setDeleting(null)} />}
      {!hidden && review && open && others && (
        <AgentReviewModal
          reviewId={review.id}
          groups={groups}
          isApplying={isApplying}
          onApply={(decisions) => void apply(decisions)}
          onDiscard={discard}
          onMinimize={() => setOpen(false)}
        />
      )}
    </>
  );
}
