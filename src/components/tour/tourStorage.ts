// Not the old tutorial's key, so people who finished that one see the 2.0 tour once.
const STORAGE_KEY = 'charactervault-tour-completed';

export function isTourCompleted(): boolean {
  try {
    return localStorage.getItem(STORAGE_KEY) === 'true';
  } catch {
    return false;
  }
}

export function markTourCompleted(): void {
  try {
    localStorage.setItem(STORAGE_KEY, 'true');
  } catch {
    // Storage may be disabled; the tour then only stays closed for this visit.
  }
}
