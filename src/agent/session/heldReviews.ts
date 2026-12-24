import { generateMessageId } from '../../components/ai/utils';
import type { ChatOwnerType } from '../../db/characterTypes';
import { reviewStore, type ReviewOwner } from '../../services/agentReviewStore';

/** A review from this tab, until it is stored. A run can finish while nothing shows its item. */
export interface HeldReview {
  id: string;
  payload: unknown;
  saved: boolean;
}

const held = new Map<string, HeldReview & { owner: ReviewOwner }>();
const listeners = new Set<() => void>();

const keyFor = ({ ownerType, ownerId }: ReviewOwner) => `${ownerType}:${ownerId}`;
const notify = () => listeners.forEach((listener) => listener());

export function heldReview(owner: ReviewOwner): HeldReview | undefined {
  return held.get(keyFor(owner));
}

export function hasUnsavedReviews(): boolean {
  return [...held.values()].some((review) => !review.saved);
}

export function unsavedReviewOwners(): ReviewOwner[] {
  return [...held.values()].filter((review) => !review.saved).map((review) => review.owner);
}

export function subscribeHeldReviews(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/** Resolves false when it could not be stored; it then lasts until the tab closes. */
export async function holdReview(ownerType: ChatOwnerType, ownerId: string, payload: unknown): Promise<boolean> {
  const owner = { ownerType, ownerId };
  const review = { owner, id: generateMessageId(), payload, saved: false };
  held.set(keyFor(owner), review);
  notify();
  review.saved = await reviewStore.save({
    ...owner,
    id: review.id,
    createdAt: new Date().toISOString(),
    items: [{ type: ownerType, id: ownerId, payload }],
  });
  if (review.saved && held.get(keyFor(owner)) === review) held.delete(keyFor(owner));
  notify();
  return review.saved;
}

export function dropHeldReview(owner: ReviewOwner): void {
  if (held.delete(keyFor(owner))) notify();
}
