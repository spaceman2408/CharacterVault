import { useCallback, useEffect, useRef } from 'react';
import type {
  AgentSkill,
  AIConfig,
  CharacterBook,
  CharacterSpec,
  ChatOwnerType,
  PromptSettings,
  SamplerSettings,
} from '../../db/characterTypes';
import { createCharacterHost } from '../hosts/character/createHost';
import type { CharacterHostPersist } from '../hosts/character/createHost';
import { cloneSpec } from '../hosts/character/fields';
import { applyCharacterReview, defaultDecisions, reviewCharacterChanges } from '../review/diff';
import type { CharacterReviewPayload } from '../review/types';
import { sayItemDeleted } from '../../services/agentReviewStore';
import { openInAnotherTab } from '../../utils/editingLocks';
import { CHARACTER_LOOKUP_TOOLS } from './notices';
import { useAgentSession, type UseAgentSessionReturn } from './useAgentSession';

/** Receives the latest saved card and returns what to write on top of it. Resolves false when the card is gone. */
export type PersistAgentCard = (
  build: (latest: { spec: CharacterSpec; book: CharacterBook }) => CharacterHostPersist,
) => Promise<boolean>;

export interface UseCharacterAgentOptions {
  aiConfig: AIConfig;
  samplerSettings: SamplerSettings;
  promptSettings: PromptSettings;
  getSpec: () => CharacterSpec;
  getBook: () => CharacterBook;
  persist: PersistAgentCard;
  getCustomContext: () => Promise<string | null>;
  flushDraft: () => void | Promise<void>;
  takeSnapshot: () => Promise<void>;
  shouldReview?: () => boolean;
  onPendingReview?: (pending: CharacterReviewPayload) => void;
  chatOwnerType: ChatOwnerType;
  chatOwnerId: string;
  keepEditsInContext?: boolean;
  skills?: readonly AgentSkill[];
}

export type UseCharacterAgentReturn = UseAgentSessionReturn;

export function useCharacterAgent(options: UseCharacterAgentOptions): UseCharacterAgentReturn {
  const {
    aiConfig,
    samplerSettings,
    promptSettings,
    getSpec,
    getBook,
    persist,
    getCustomContext,
    flushDraft,
    takeSnapshot,
    shouldReview,
    onPendingReview,
    chatOwnerType,
    chatOwnerId,
    keepEditsInContext,
    skills,
  } = options;

  const checkShouldReview = useCallback(() => shouldReview?.() ?? false, [shouldReview]);
  const forwardPendingReview = useCallback(
    (pending: CharacterReviewPayload) => onPendingReview?.(pending),
    [onPendingReview],
  );

  const noteRenumberedRef = useRef<(renumbered: ReadonlyMap<number, number>) => void>(() => {});
  const createHost = useCallback(() => {
    const originalSpec = cloneSpec(getSpec());
    const originalBook = structuredClone(getBook());
    return createCharacterHost({
      getSpec,
      getBook,
      persist: async (update) => {
        const renumbered = new Map<number, number>();
        const payload: CharacterReviewPayload = {
          originalSpec,
          proposedSpec: update.spec,
          originalBook,
          proposedBook: update.book,
        };
        if (await openInAnotherTab(chatOwnerId).catch(() => false)) {
          forwardPendingReview(payload);
          return;
        }
        let conflict = false;
        const saved = await persist((latest) => {
          renumbered.clear();
          const changes = reviewCharacterChanges(payload, latest);
          conflict = changes.some((change) => change.conflict);
          return conflict ? {} : applyCharacterReview(payload, defaultDecisions(changes), latest, renumbered);
        });
        if (!saved) {
          sayItemDeleted('character');
          throw new Error('This card was deleted, so nothing was saved.');
        }
        if (conflict) forwardPendingReview(payload);
        noteRenumberedRef.current(renumbered);
      },
      getCustomContext,
      skills,
      takeSnapshot,
      shouldReview: checkShouldReview,
      onPendingReview: forwardPendingReview,
    });
  }, [chatOwnerId, getBook, getCustomContext, getSpec, persist, takeSnapshot, checkShouldReview, forwardPendingReview, skills]);

  const session = useAgentSession({
    aiConfig,
    samplerSettings,
    promptSettings,
    flushDraft,
    lookupToolNames: CHARACTER_LOOKUP_TOOLS,
    createHost,
    chatOwnerType,
    chatOwnerId,
    chatPanel: 'agent',
    keepEditsInContext,
  });
  const { noteRenumberedEntries } = session;
  useEffect(() => {
    noteRenumberedRef.current = noteRenumberedEntries;
  }, [noteRenumberedEntries]);
  return session;
}
