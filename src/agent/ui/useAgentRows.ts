import { useEffect, useMemo, useState, useSyncExternalStore } from 'react';
import type { ChatOwnerType } from '../../db/characterTypes';
import { reviewStore, type ReviewOwner } from '../../services/agentReviewStore';
import { subscribeHeldReviews, unsavedReviewOwners } from '../session/heldReviews';
import { agentActivity, isAgentChatOpen, subscribeSessions, type AgentActivity } from '../session/sessions';
import { onAgentChatRequest } from '../session/showAgent';

export interface AgentRow {
  ownerType: ChatOwnerType;
  ownerId: string;
  state: AgentActivity['state'] | 'review';
  /** Its chat is on screen. */
  viewed: boolean;
}

const same = (a: ReviewOwner, b: ReviewOwner) => a.ownerType === b.ownerType && a.ownerId === b.ownerId;

/** Every run and waiting review in the vault, one row per item. */
export function useAgentRows(): AgentRow[] {
  const activity = useSyncExternalStore(subscribeSessions, agentActivity);
  const [saved, setSaved] = useState<ReviewOwner[]>([]);
  const [unsaved, setUnsaved] = useState<ReviewOwner[]>(unsavedReviewOwners);
  useEffect(() => reviewStore.watchOwners(setSaved), []);
  useEffect(() => subscribeHeldReviews(() => setUnsaved(unsavedReviewOwners())), []);

  return useMemo(() => {
    const waiting = [...saved, ...unsaved.filter((owner) => !saved.some((other) => same(owner, other)))];
    const rows: Omit<AgentRow, 'viewed'>[] = activity.map((run) =>
      (run.state !== 'working' && waiting.some((owner) => same(owner, run)) ? { ...run, state: 'review' } : run));
    for (const owner of waiting) {
      if (!rows.some((row) => same(row, owner))) rows.push({ ...owner, state: 'review' });
    }
    // A persona is edited as a draft inside its own editor, so there is nowhere to jump to yet.
    return rows
      .filter((row) => row.ownerType !== 'persona')
      .map((row) => ({ ...row, viewed: isAgentChatOpen(row.ownerType, row.ownerId) }));
  }, [activity, saved, unsaved]);
}

/** Runs `show` when the user picks this item from the list of agent sessions. */
export function useAgentChatRequest(ownerType: ChatOwnerType, ownerId: string | undefined, show: () => void): void {
  useEffect(() => (ownerId ? onAgentChatRequest(ownerType, ownerId, show) : undefined), [ownerId, ownerType, show]);
}
