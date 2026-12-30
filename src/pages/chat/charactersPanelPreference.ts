const KEY = 'cv-chat-characters-open';

/** Whether the character panel was left open beside the chat on this device. */
export function loadCharactersOpen(): boolean {
  try {
    return localStorage.getItem(KEY) === '1';
  } catch {
    return false;
  }
}

export function saveCharactersOpen(open: boolean): void {
  try {
    localStorage.setItem(KEY, open ? '1' : '0');
  } catch {
    // Storage full or blocked: the panel still opens, it just isn't remembered.
  }
}
