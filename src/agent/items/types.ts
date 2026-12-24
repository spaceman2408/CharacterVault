import type { ComposerMention } from '../../components/ai/composerMentions';
import type { AgentSkill, ChatOwnerType, LorebookEntry } from '../../db/characterTypes';
import type { AgentHost } from '../core/types';
import type { VaultEdits } from '../hosts/vault/edits';
import type { AgentReviewChange, ReviewDecisions } from '../review/types';

/** A run's way back to its chat, which may no longer be on screen when it ends. */
export interface ItemRun<P> {
  skills: readonly AgentSkill[];
  shouldReview: () => boolean;
  stage: (pending: P) => void;
  noteRenumbered: (renumbered: ReadonlyMap<number, number>) => void;
  /** Collects changes to other items. */
  vaultEdits: VaultEdits;
}

export type ReviewResult = 'saved' | 'deleted' | 'stale';

/**
 * Everything the agent chat needs to know about the item it works on. `P` is what a waiting
 * review stores. Build it in a `useMemo`: a new object means the item changed.
 */
export interface AgentItem<P> {
  type: ChatOwnerType;
  id: string;
  emptyBody: string;
  contextLabels: string[];
  contextEmptyHint: string;
  composerHint: string;
  suggestions: readonly string[];
  mentions: (skills: readonly AgentSkill[]) => ComposerMention[];
  /** Names the entry a tool is working on. */
  entries: LorebookEntry[];
  lookupTools: ReadonlySet<string>;
  /** Nothing is ever saved without a review. */
  alwaysReview?: boolean;
  createHost: (run: ItemRun<P>) => AgentHost;
  /** Saves what is being typed, so a run starts from it. */
  flushDraft: () => void | Promise<void>;
  basePromptTokens: (skills: readonly AgentSkill[]) => number;
  isEmpty: (pending: P) => boolean;
  /** Set when the item is not in the vault yet, so a review without changes to it still keeps the draft. */
  draftReview?: () => P;
  /** Compared with the item as it is now. */
  changes: (pending: P) => AgentReviewChange[];
  applyReview: (
    pending: P,
    shown: AgentReviewChange[],
    decisions: ReviewDecisions,
    renumbered: Map<number, number>,
  ) => Promise<ReviewResult>;
}
