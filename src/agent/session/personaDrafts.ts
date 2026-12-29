import type { PersonaEntry } from '../../db/characterTypes';
import { reviewStore } from '../../services/agentReviewStore';
import { setPersonaUncreated } from '../../services/chat/personaExists';
import { chatHistoryService } from '../../services/ChatHistoryService';
import type { PersonaReview } from '../hosts/persona/createHost';
import { discardAgentRun } from './sessions';

/** A persona that is not in the vault yet, left while the agent had work on it. */
export interface PersonaDraft {
  entry: PersonaEntry;
  makeActive: boolean;
}

const drafts = new Map<string, PersonaDraft>();
const listeners = new Set<() => void>();
let list: readonly PersonaDraft[] = [];

const warn = (event: BeforeUnloadEvent) => event.preventDefault();

function changed(): void {
  list = [...drafts.values()];
  if (drafts.size > 0) window.addEventListener('beforeunload', warn);
  else window.removeEventListener('beforeunload', warn);
  listeners.forEach((listener) => listener());
}

export function subscribePersonaDrafts(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export const keptPersonaDrafts = () => list;

export function keepPersonaDraft(draft: PersonaDraft): void {
  drafts.set(draft.entry.id, draft);
  changed();
}

/** It was created, so the vault has it now. */
export function releasePersonaDraft(id: string): void {
  if (drafts.delete(id)) changed();
}

/** Drafts whose review waits in the database. After a refresh that is all that is left of them. */
export async function reviewedPersonaDrafts(): Promise<PersonaDraft[]> {
  return (await reviewStore.personaReviews())
    .map((row) => row.items.find((item) => item.id === row.ownerId)?.payload as PersonaReview | undefined)
    .flatMap((review) => (review?.isNew ? [{ entry: review.original, makeActive: false }] : []));
}

export async function findPersonaDraft(id: string): Promise<PersonaDraft | undefined> {
  return drafts.get(id) ?? (await reviewedPersonaDrafts()).find(({ entry }) => entry.id === id);
}

/** Throws the draft away with its run, review and chat. */
export async function discardPersonaDraft(id: string): Promise<void> {
  const owner = { ownerType: 'persona', ownerId: id } as const;
  const runGone = await discardAgentRun('persona', id);
  releasePersonaDraft(id);
  setPersonaUncreated(id, false);
  runGone();
  await Promise.all([reviewStore.clear(owner), chatHistoryService.clear({ ...owner, panel: 'agent' })]);
}
