import {
  applyCharacterReview,
  applyLorebookReview,
  defaultDecisions,
  reviewCharacterChanges,
  reviewLorebookChanges,
} from '../agent/review/diff';
import { createEmptyCharacterBook, type CharacterBook, type CharacterSpec } from '../db/characterTypes';

interface CardContent {
  spec: CharacterSpec;
  book: CharacterBook | undefined;
}

/** Applies what changed between `before` and `after` to `latest`. Where both changed the same thing, `latest` wins. */
export function mergeBookEdits(before: CharacterBook, after: CharacterBook, latest: CharacterBook): CharacterBook {
  const payload = { originalBook: before, proposedBook: after };
  return applyLorebookReview(payload, defaultDecisions(reviewLorebookChanges(payload, latest)), latest) ?? latest;
}

export function mergeCardEdits(before: CardContent, after: CardContent, latest: CardContent): CardContent {
  const empty = createEmptyCharacterBook(latest.spec.name);
  const base = { spec: latest.spec, book: latest.book ?? empty };
  const payload = {
    originalSpec: before.spec,
    proposedSpec: after.spec,
    originalBook: before.book ?? empty,
    proposedBook: after.book ?? empty,
  };
  const merged = applyCharacterReview(payload, defaultDecisions(reviewCharacterChanges(payload, base)), base);
  return { spec: merged.spec ?? latest.spec, book: merged.book ?? latest.book };
}
