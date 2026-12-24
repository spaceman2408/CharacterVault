import type { CharacterBook, CharacterSpec } from '../../db/characterTypes';
import { formatFieldCatalog } from '../hosts/character/catalog';
import { characterAgentToolSpecs, createCharacterHost, type CharacterHostPersist } from '../hosts/character/createHost';
import { cloneSpec } from '../hosts/character/fields';
import { buildCharacterAgentSystemPrompt } from '../hosts/character/prompt';
import { basePromptTokens } from '../hosts/contextUsage';
import { formatEntryCatalog } from '../hosts/lorebook/catalog';
import { usableSkills } from '../hosts/skills';
import { applyCharacterReview, diffCharacterReview, reviewCharacterChanges } from '../review/diff';
import type { CharacterReviewPayload } from '../review/types';
import { characterMentions, skillMentions } from '../ui/mentions';
import { CHARACTER_LOOKUP_TOOLS } from '../ui/notices';
import { characterSuggestions } from '../ui/suggestions';
import { saveReview, saveRun } from './saves';
import type { AgentItem } from './types';
import { AGENT_NAME } from '../../utils/agentName';

type Card = { spec: CharacterSpec; book: CharacterBook };

/** Receives the latest saved card and returns what to write on top of it. Resolves false when the card is gone. */
export type PersistAgentCard = (build: (latest: Card) => CharacterHostPersist) => Promise<boolean>;

export interface CharacterItemOptions extends Card {
  id: string;
  persist: PersistAgentCard;
  getCustomContext: () => Promise<string | null>;
  /** 0 when custom context is off or empty. */
  customContextChars: number;
  flushDraft: () => void | Promise<void>;
  takeSnapshot: () => Promise<void>;
}

export function characterItem(options: CharacterItemOptions): AgentItem<CharacterReviewPayload> {
  const { id, spec, book, persist, getCustomContext, customContextChars, flushDraft, takeSnapshot } = options;
  const rules = {
    type: 'character' as const,
    id,
    changes: reviewCharacterChanges,
    apply: applyCharacterReview,
    write: (build: (latest: Card) => CharacterHostPersist | null) => persist((latest) => build(latest) ?? {}),
  };
  return {
    type: 'character',
    id,
    emptyBody: 'Ask it to fill or revise this card from custom context. It writes spec fields, greetings, and the embedded lorebook. Use Snapshots if you need to roll back.',
    contextLabels: [...(customContextChars > 0 ? ['Custom context'] : []), 'Field catalog', 'Entry catalog'],
    contextEmptyHint: `Custom context is optional. Enable it in the AI Context panel to give ${AGENT_NAME} source notes.`,
    composerHint: 'Stop, then Send to retry · Writes go into this card',
    suggestions: characterSuggestions(spec, book, customContextChars > 0),
    mentions: (skills) => [...characterMentions(spec, book), ...skillMentions(skills)],
    entries: book.entries,
    lookupTools: CHARACTER_LOOKUP_TOOLS,
    flushDraft,
    createHost: (run) => {
      const originalSpec = cloneSpec(spec);
      const originalBook = structuredClone(book);
      return createCharacterHost({
        id,
        getSpec: () => spec,
        getBook: () => book,
        persist: (update) => saveRun(rules, {
          originalSpec, proposedSpec: update.spec, originalBook, proposedBook: update.book,
        }, run),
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
      const catalogs = [formatFieldCatalog(spec), formatEntryCatalog(book)];
      return basePromptTokens(buildCharacterAgentSystemPrompt(catalogs, usable), characterAgentToolSpecs(usable), customContextChars);
    },
    isEmpty: (pending) => diffCharacterReview(pending).length === 0,
    changes: (pending) => reviewCharacterChanges(pending, { spec, book }),
    applyReview: async (...review) => {
      await takeSnapshot();
      return saveReview(rules, ...review);
    },
  };
}
