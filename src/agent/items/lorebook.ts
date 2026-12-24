import type { CharacterBook } from '../../db/characterTypes';
import { basePromptTokens } from '../hosts/contextUsage';
import { formatEntryCatalog } from '../hosts/lorebook/catalog';
import { createLorebookHost, lorebookAgentToolSpecs } from '../hosts/lorebook/createHost';
import { buildLorebookAgentSystemPrompt } from '../hosts/lorebook/prompt';
import { usableSkills } from '../hosts/skills';
import { applyLorebookReview, diffLorebookReview, reviewLorebookChanges } from '../review/diff';
import type { LorebookReviewPayload } from '../review/types';
import { lorebookMentions, skillMentions } from '../ui/mentions';
import { LOREBOOK_LOOKUP_TOOLS } from '../ui/notices';
import { lorebookSuggestions } from '../ui/suggestions';
import { saveReview, saveRun } from './saves';
import type { AgentItem } from './types';
import { AGENT_NAME } from '../../utils/agentName';

/** Receives the latest saved book and returns the book to write, or null to skip. Resolves false when the lorebook is gone. */
export type SetAgentBook = (build: (latest: CharacterBook) => CharacterBook | null) => Promise<boolean>;

export interface LorebookItemOptions {
  id: string;
  /** The book on screen. */
  book: CharacterBook;
  /** The book when a run starts, with what `flushDraft` just saved. */
  getBook: () => CharacterBook;
  setBook: SetAgentBook;
  getCustomContext: () => Promise<string | null>;
  /** 0 when custom context is off or empty. */
  customContextChars: number;
  flushDraft: () => void | Promise<void>;
  takeSnapshot: () => Promise<void>;
}

export function lorebookItem(options: LorebookItemOptions): AgentItem<LorebookReviewPayload> {
  const { id, book, getBook, setBook, getCustomContext, customContextChars, flushDraft, takeSnapshot } = options;
  const rules = {
    type: 'lorebook' as const,
    id,
    changes: reviewLorebookChanges,
    apply: applyLorebookReview,
    write: setBook,
  };
  return {
    type: 'lorebook',
    id,
    emptyBody: 'Ask it to build or extend this book from custom context. It can add entries directly. Use Snapshots if you need to roll back.',
    contextLabels: [...(customContextChars > 0 ? ['Custom context'] : []), 'Entry catalog'],
    contextEmptyHint: `Custom context is optional. Enable it in the lorebook sidebar to give ${AGENT_NAME} source notes.`,
    composerHint: 'Stop, then Send to retry · Writes go into this book',
    suggestions: lorebookSuggestions(book, customContextChars > 0),
    mentions: (skills) => [...lorebookMentions(book), ...skillMentions(skills)],
    entries: book.entries,
    lookupTools: LOREBOOK_LOOKUP_TOOLS,
    flushDraft,
    createHost: (run) => {
      const originalBook = structuredClone(getBook());
      return createLorebookHost({
        id,
        getBook,
        setBook: (proposedBook) => saveRun(rules, { originalBook, proposedBook }, run),
        getCustomContext,
        skills: run.skills,
        takeSnapshot,
        shouldReview: run.shouldReview,
        onPendingReview: run.stage,
        vaultEdits: run.vaultEdits,
      });
    },
    basePromptTokens: (skills) => {
      const usable = usableSkills(skills);
      return basePromptTokens(
        buildLorebookAgentSystemPrompt([formatEntryCatalog(book)], usable), lorebookAgentToolSpecs(usable), customContextChars,
      );
    },
    isEmpty: (pending) => diffLorebookReview(pending).length === 0,
    changes: (pending) => reviewLorebookChanges(pending, book),
    applyReview: async (...review) => {
      await takeSnapshot();
      return saveReview(rules, ...review);
    },
  };
}
