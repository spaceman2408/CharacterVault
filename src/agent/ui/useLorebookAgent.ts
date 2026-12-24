import { useCallback, useEffect, useRef } from 'react';
import type {
  AgentSkill,
  AIConfig,
  CharacterBook,
  ChatOwnerType,
  PromptSettings,
  SamplerSettings,
} from '../../db/characterTypes';
import { createLorebookHost } from '../hosts/lorebook/createHost';
import { applyLorebookReview, defaultDecisions, reviewLorebookChanges } from '../review/diff';
import type { LorebookReviewPayload } from '../review/types';
import { sayItemDeleted } from '../../services/agentReviewStore';
import { openInAnotherTab } from '../../utils/editingLocks';
import { LOREBOOK_LOOKUP_TOOLS } from './notices';
import {
  lastUserMessageIndex,
  useAgentSession,
  type UseAgentSessionReturn,
} from './useAgentSession';

export { lastUserMessageIndex };

/** Receives the latest saved book and returns the book to write, or null to skip. Resolves false when the lorebook is gone. */
export type SetAgentBook = (build: (latest: CharacterBook) => CharacterBook | null) => Promise<boolean>;

export interface UseLorebookAgentOptions {
  aiConfig: AIConfig;
  samplerSettings: SamplerSettings;
  promptSettings: PromptSettings;
  getBook: () => CharacterBook;
  setBook: SetAgentBook;
  getCustomContext: () => Promise<string | null>;
  flushDraft: () => void | Promise<void>;
  takeSnapshot: () => Promise<void>;
  shouldReview?: () => boolean;
  onPendingReview?: (pending: LorebookReviewPayload) => void;
  chatOwnerType: ChatOwnerType;
  chatOwnerId: string;
  keepEditsInContext?: boolean;
  skills?: readonly AgentSkill[];
}

export type UseLorebookAgentReturn = UseAgentSessionReturn;

export function useLorebookAgent(options: UseLorebookAgentOptions): UseLorebookAgentReturn {
  const {
    aiConfig,
    samplerSettings,
    promptSettings,
    getBook,
    setBook,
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
    (pending: LorebookReviewPayload) => onPendingReview?.(pending),
    [onPendingReview],
  );

  const noteRenumberedRef = useRef<(renumbered: ReadonlyMap<number, number>) => void>(() => {});
  const createHost = useCallback(() => {
    const originalBook = structuredClone(getBook());
    return createLorebookHost({
      getBook,
      setBook: async (proposedBook) => {
        const renumbered = new Map<number, number>();
        const payload: LorebookReviewPayload = { originalBook, proposedBook };
        if (await openInAnotherTab(chatOwnerId).catch(() => false)) {
          forwardPendingReview(payload);
          return;
        }
        let conflict = false;
        const saved = await setBook((latest) => {
          renumbered.clear();
          const changes = reviewLorebookChanges(payload, latest);
          conflict = changes.some((change) => change.conflict);
          return conflict ? null : applyLorebookReview(payload, defaultDecisions(changes), latest, renumbered);
        });
        if (!saved) {
          sayItemDeleted('lorebook');
          throw new Error('This lorebook was deleted, so nothing was saved.');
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
  }, [chatOwnerId, getBook, getCustomContext, setBook, takeSnapshot, checkShouldReview, forwardPendingReview, skills]);

  const session = useAgentSession({
    aiConfig,
    samplerSettings,
    promptSettings,
    flushDraft,
    lookupToolNames: LOREBOOK_LOOKUP_TOOLS,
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
