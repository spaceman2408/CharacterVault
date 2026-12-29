export type BranchView = 'panel' | 'map';

const KEY = 'cv-chat-branches-view';

/** The view of the branches used last on this device. */
export function loadBranchView(): BranchView {
  try {
    return localStorage.getItem(KEY) === 'map' ? 'map' : 'panel';
  } catch {
    return 'panel';
  }
}

export function saveBranchView(view: BranchView): void {
  try {
    localStorage.setItem(KEY, view);
  } catch {
    // Storage full or blocked: the view still changes, it just isn't remembered.
  }
}
