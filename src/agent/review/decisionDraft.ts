import type { ReviewDecisions } from './types';

export interface DecisionDraft {
  /** The rows it was made for. */
  rowsKey: string;
  decisions: ReviewDecisions;
}

const keyFor = (reviewId: string) => `cv-agent-review-draft:${reviewId}`;

/** What the user decided and rewrote in a review that is not applied yet. Lasts as long as the tab. */
export function readDecisionDraft(reviewId: string): DecisionDraft | null {
  try {
    return JSON.parse(sessionStorage.getItem(keyFor(reviewId)) ?? 'null') as DecisionDraft | null;
  } catch {
    return null;
  }
}

export function keepDecisionDraft(reviewId: string, draft: DecisionDraft): void {
  try {
    sessionStorage.setItem(keyFor(reviewId), JSON.stringify(draft));
  } catch {
    // Storage is full or blocked: the open review still has everything.
  }
}

export function dropDecisionDraft(reviewId: string): void {
  try {
    sessionStorage.removeItem(keyFor(reviewId));
  } catch {
    // Nothing was kept either.
  }
}
