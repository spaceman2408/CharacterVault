import { liveQuery } from 'dexie';
import { useEffect, useState } from 'react';
import type { ItemEdit } from '../hosts/vault/edits';
import { loadOtherReview, type OtherReview } from '../items/others';

const NO_REVIEWS: OtherReview[] = [];

/** A review's changes to items that are not open, compared with each item as it is now. Undefined while loading. */
export function useOtherReviews(edits: ItemEdit[] | undefined): OtherReview[] | undefined {
  const [loaded, setLoaded] = useState<{ edits?: ItemEdit[]; reviews: OtherReview[] }>({ reviews: NO_REVIEWS });
  useEffect(() => {
    if (!edits?.length) return;
    const subscription = liveQuery(() => Promise.all(edits.map(loadOtherReview))).subscribe({
      next: (reviews) => setLoaded({ edits, reviews }),
      error: (error) => console.error('Failed to compare the waiting review:', error),
    });
    return () => subscription.unsubscribe();
  }, [edits]);
  if (!edits?.length) return NO_REVIEWS;
  if (loaded.edits === edits) return loaded.reviews;
  // After part of a review was saved, the rest is already loaded. A gap here would close the open review.
  const known = edits.flatMap((edit) => loaded.reviews.find(({ id, payload }) => id === edit.id && payload === edit.payload) ?? []);
  return known.length === edits.length ? known : undefined;
}
