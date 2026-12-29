import type { ChatOwnerType } from '../../db/characterTypes';
import { itemWord, sayItemDeleted } from '../../services/agentReviewStore';
import { openInAnotherTab } from '../../utils/editingLocks';
import { defaultDecisions, reviewIsStale } from '../review/diff';
import type { AgentReviewChange, ReviewDecisions } from '../review/types';
import type { ItemRun, ReviewResult } from './types';

export interface SaveRules<P, Latest, Next> {
  type: ChatOwnerType;
  id: string;
  changes: (pending: P, latest: Latest) => AgentReviewChange[];
  apply: (pending: P, decisions: ReviewDecisions, latest: Latest, renumbered: Map<number, number>) => Next | null;
  /** Hands over the latest saved version and writes what comes back, or nothing for null. Resolves false when the item is gone. */
  write: (build: (latest: Latest) => Next | null) => Promise<boolean>;
}

/** Saves a finished run, or leaves it for review when you changed the same thing meanwhile. */
export async function saveRun<P, Latest, Next>(
  rules: SaveRules<P, Latest, Next>,
  pending: P,
  run: Pick<ItemRun<P>, 'stage' | 'noteRenumbered'>,
): Promise<void> {
  if (await openInAnotherTab(rules.id).catch(() => false)) {
    run.stage(pending);
    return;
  }
  const renumbered = new Map<number, number>();
  let conflict = false;
  const saved = await rules.write((latest) => {
    renumbered.clear();
    const changes = rules.changes(pending, latest);
    conflict = changes.some((change) => change.conflict);
    return conflict ? null : rules.apply(pending, defaultDecisions(changes), latest, renumbered);
  });
  if (!saved) {
    sayItemDeleted(rules.type);
    throw new Error(`This ${itemWord(rules.type)} was deleted, so nothing was saved.`);
  }
  if (conflict) run.stage(pending);
  run.noteRenumbered(renumbered);
}

/** Saves the approved changes. `stale` means the item changed under the open review, so nothing was written. */
export async function saveReview<P, Latest, Next>(
  rules: SaveRules<P, Latest, Next>,
  pending: P,
  shown: AgentReviewChange[],
  decisions: ReviewDecisions,
  renumbered: Map<number, number>,
): Promise<ReviewResult> {
  let stale = false;
  const saved = await rules.write((latest) => {
    renumbered.clear();
    stale = reviewIsStale(shown, rules.changes(pending, latest), decisions);
    return stale ? null : rules.apply(pending, decisions, latest, renumbered);
  });
  if (!saved) {
    sayItemDeleted(rules.type);
    return 'deleted';
  }
  return stale ? 'stale' : 'saved';
}
