import { useCallback, useEffect, useRef, useState } from 'react';
import type { ChatOwnerType, StoredReviewItem } from '../../db/characterTypes';
import { reviewStore } from '../../services/agentReviewStore';
import type { ItemEdit } from '../hosts/vault/edits';
import { dropDecisionDraft } from '../review/decisionDraft';
import { dropHeldReview, heldReview, holdReview, subscribeHeldReviews } from '../session/heldReviews';

export interface WaitingReview<T> {
  /** Changes to the chat's own item. */
  own?: T;
  others: ItemEdit[];
}

export interface PendingReview<T> {
  review: (WaitingReview<T> & { id: string }) | null;
  open: boolean;
  setOpen: (open: boolean) => void;
  /** True while leaving the page would lose the review. */
  unsaved: boolean;
  /** Shows the review and saves it. Resolves false when it could not be saved. */
  hold: (review: WaitingReview<T>) => Promise<boolean>;
  settle: () => void;
}

function toStored<T>(type: ChatOwnerType, id: string, { own, others }: WaitingReview<T>): StoredReviewItem[] {
  return [...(own === undefined ? [] : [{ type, id, payload: own }]), ...others];
}

function fromStored<T>(id: string, items: StoredReviewItem[]): WaitingReview<T> {
  return {
    own: items.find((item) => item.id === id)?.payload as T | undefined,
    others: items.filter((item) => item.id !== id).map((item) => ({ ...item, name: item.name ?? '' })),
  };
}

/**
 * The review waiting in one agent chat, kept across leaving and refreshing.
 */
export function usePendingReview<T>(
  ownerType: ChatOwnerType,
  ownerId: string,
  hasChanges: (payload: T) => boolean,
): PendingReview<T> {
  const [review, setReview] = useState<PendingReview<T>['review']>(null);
  const [open, setOpen] = useState(false);
  const [unsaved, setUnsaved] = useState(false);
  const currentRef = useRef<{ id: string; saved: boolean } | null>(null);
  const hasChangesRef = useRef(hasChanges);
  useEffect(() => {
    hasChangesRef.current = hasChanges;
  }, [hasChanges]);

  const drop = useCallback(() => {
    currentRef.current = null;
    setReview(null);
    setOpen(false);
    setUnsaved(false);
  }, []);

  useEffect(() => {
    const owner = { ownerType, ownerId };
    const read = (items: StoredReviewItem[]): WaitingReview<T> | null => {
      const found = fromStored<T>(ownerId, items);
      return found.others.length > 0 || (found.own !== undefined && hasChangesRef.current(found.own)) ? found : null;
    };
    const showHeld = (open: boolean) => {
      const held = heldReview(owner);
      if (!held) return;
      if (held.id === currentRef.current?.id) {
        currentRef.current.saved = held.saved;
        setUnsaved(!held.saved);
        return;
      }
      const waiting = read(held.items);
      if (!waiting) {
        dropHeldReview(owner);
        return;
      }
      currentRef.current = { id: held.id, saved: held.saved };
      setReview({ ...waiting, id: held.id });
      setOpen(open);
      setUnsaved(!held.saved);
    };
    showHeld(false);
    const stopHeld = subscribeHeldReviews(() => showHeld(true));
    const stop = reviewStore.watch(owner, (row) => {
      const current = currentRef.current;
      if (!row) {
        // Settled in another tab. A review still being saved is not in the store yet.
        if (current?.saved) drop();
        return;
      }
      if (row.id === current?.id) {
        current.saved = true;
        setUnsaved(false);
        return;
      }
      if (current && !current.saved) return;
      const waiting = read(row.items);
      if (!waiting) {
        void reviewStore.clear(owner);
        return;
      }
      currentRef.current = { id: row.id, saved: true };
      setReview({ ...waiting, id: row.id });
      setUnsaved(false);
    });
    return () => {
      stopHeld();
      stop();
      drop();
    };
  }, [drop, ownerId, ownerType]);

  const hold = useCallback(
    (next: WaitingReview<T>) => holdReview(ownerType, ownerId, toStored(ownerType, ownerId, next)),
    [ownerId, ownerType],
  );

  const settle = useCallback(() => {
    if (currentRef.current) dropDecisionDraft(currentRef.current.id);
    drop();
    dropHeldReview({ ownerType, ownerId });
    void reviewStore.clear({ ownerType, ownerId });
  }, [drop, ownerId, ownerType]);

  return { review, open, setOpen, unsaved, hold, settle };
}
