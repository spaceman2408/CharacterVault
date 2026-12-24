import { useCallback, useEffect, useRef, useState } from 'react';
import type { ChatOwnerType } from '../../db/characterTypes';
import { generateMessageId } from '../../components/ai/utils';
import { reviewStore } from '../../services/agentReviewStore';
import { dropHeldReview, heldReview, holdReview, subscribeHeldReviews } from '../session/heldReviews';

export interface PendingReview<T> {
  review: T | null;
  open: boolean;
  setOpen: (open: boolean) => void;
  /** True while leaving the page would lose the review. */
  unsaved: boolean;
  /** Shows the review and saves it. Resolves false when it could not be saved. */
  hold: (payload: T) => Promise<boolean>;
  settle: () => void;
}

/**
 * The review waiting in one agent chat, kept across leaving and refreshing.
 * Without an `ownerId` it lives in memory only.
 */
export function usePendingReview<T>(
  ownerType: ChatOwnerType,
  ownerId: string,
  hasChanges: (payload: T) => boolean,
): PendingReview<T> {
  const [review, setReview] = useState<T | null>(null);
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
    if (!ownerId) return;
    const owner = { ownerType, ownerId };
    const showHeld = (open: boolean) => {
      const held = heldReview(owner);
      if (!held) return;
      if (held.id === currentRef.current?.id) {
        currentRef.current.saved = held.saved;
        setUnsaved(!held.saved);
        return;
      }
      if (!hasChangesRef.current(held.payload as T)) {
        dropHeldReview(owner);
        return;
      }
      currentRef.current = { id: held.id, saved: held.saved };
      setReview(held.payload as T);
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
      const payload = row.items[0]?.payload as T | undefined;
      if (current && !current.saved) return;
      if (payload === undefined || !hasChangesRef.current(payload)) {
        void reviewStore.clear(owner);
        return;
      }
      currentRef.current = { id: row.id, saved: true };
      setReview(payload);
      setUnsaved(false);
    });
    return () => {
      stopHeld();
      stop();
      drop();
    };
  }, [drop, ownerId, ownerType]);

  const hold = useCallback(async (payload: T) => {
    if (ownerId) return holdReview(ownerType, ownerId, payload);
    currentRef.current = { id: generateMessageId(), saved: false };
    setReview(payload);
    setOpen(true);
    setUnsaved(true);
    return false;
  }, [ownerId, ownerType]);

  const settle = useCallback(() => {
    drop();
    if (!ownerId) return;
    dropHeldReview({ ownerType, ownerId });
    void reviewStore.clear({ ownerType, ownerId });
  }, [drop, ownerId, ownerType]);

  return { review, open, setOpen, unsaved, hold, settle };
}
