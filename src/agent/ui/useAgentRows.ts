import { useLiveQuery } from 'dexie-react-hooks';
import { useEffect, useMemo, useState, useSyncExternalStore } from 'react';
import type { ChatOwnerType } from '../../db/characterTypes';
import { reviewStore, type ReviewOwner } from '../../services/agentReviewStore';
import { subscribeHeldReviews, unsavedReviewOwners } from '../session/heldReviews';
import { agentActivity, isAgentChatOpen, subscribeSessions, type AgentActivity } from '../session/sessions';
import { keptPersonaDrafts, reviewedPersonaDrafts, subscribePersonaDrafts, type PersonaDraft } from '../session/personaDrafts';
import { onAgentChatRequest } from '../session/showAgent';

export interface AgentRow {
  ownerType: ChatOwnerType;
  ownerId: string;
  /** `draft`: a new persona that was left, with nothing else to say about it. */
  state: AgentActivity['state'] | 'review' | 'draft';
  /** Set for a persona that is not in the vault yet. */
  draft?: PersonaDraft;
  /** Its chat is on screen. */
  viewed: boolean;
}

const same = (a: ReviewOwner, b: ReviewOwner) => a.ownerType === b.ownerType && a.ownerId === b.ownerId;

function usePersonaDrafts(): { kept: readonly PersonaDraft[]; reviewed: PersonaDraft[] | undefined } {
  return {
    kept: useSyncExternalStore(subscribePersonaDrafts, keptPersonaDrafts),
    reviewed: useLiveQuery(() => reviewedPersonaDrafts().catch(() => []), []),
  };
}

/** Every run and waiting review in the vault, one row per item. */
export function useAgentRows(): AgentRow[] {
  const activity = useSyncExternalStore(subscribeSessions, agentActivity);
  const [saved, setSaved] = useState<ReviewOwner[]>([]);
  const [unsaved, setUnsaved] = useState<ReviewOwner[]>(unsavedReviewOwners);
  const { kept, reviewed } = usePersonaDrafts();
  useEffect(() => reviewStore.watchOwners(setSaved), []);
  useEffect(() => subscribeHeldReviews(() => setUnsaved(unsavedReviewOwners())), []);

  return useMemo(() => {
    const waiting = [...saved, ...unsaved.filter((owner) => !saved.some((other) => same(owner, other)))];
    const rows: Omit<AgentRow, 'viewed'>[] = activity.map((run) =>
      (run.state !== 'working' && waiting.some((owner) => same(owner, run)) ? { ...run, state: 'review' } : run));
    for (const owner of waiting) {
      if (!rows.some((row) => same(row, owner))) rows.push({ ...owner, state: 'review' });
    }
    for (const { entry } of kept) {
      const owner = { ownerType: 'persona' as const, ownerId: entry.id };
      if (!rows.some((row) => same(row, owner))) rows.push({ ...owner, state: 'draft' });
    }
    return rows.map((row) => {
      const draft = row.ownerType === 'persona'
        ? [...kept, ...reviewed ?? []].find(({ entry }) => entry.id === row.ownerId)
        : undefined;
      return { ...row, viewed: isAgentChatOpen(row.ownerType, row.ownerId), ...(draft && { draft }) };
    });
  }, [activity, kept, reviewed, saved, unsaved]);
}

/** Runs `show` when the user picks this item from the list of agent sessions. */
export function useAgentChatRequest(ownerType: ChatOwnerType, ownerId: string | undefined, show: () => void): void {
  useEffect(() => (ownerId ? onAgentChatRequest(ownerType, ownerId, show) : undefined), [ownerId, ownerType, show]);
}
