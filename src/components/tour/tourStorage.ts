const STORAGE_KEY = 'charactervault-tutorial-completed';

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
