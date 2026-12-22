const PREFIX = 'cv-chat-unsent:';
const EDIT_PREFIX = 'cv-chat-edit:';

/** Text typed in a chat's message box but not sent, kept in this browser only. */
export function loadUnsentText(chatId: string): string {
  try {
    return localStorage.getItem(PREFIX + chatId) ?? '';
  } catch {
    return '';
  }
}

export function saveUnsentText(chatId: string, text: string): void {
  try {
    if (text) localStorage.setItem(PREFIX + chatId, text);
    else localStorage.removeItem(PREFIX + chatId);
  } catch {
    // Storage full or blocked: the text still lives in the box until the page closes.
  }
}

const editKey = (chatId: string, nodeId: string) => `${EDIT_PREFIX}${chatId}:${nodeId}`;

/** An unfinished edit of a message, or null when there is none or the message has changed since. */
export function loadUnsavedEdit(chatId: string, nodeId: string, original: string): string | null {
  try {
    const saved = JSON.parse(localStorage.getItem(editKey(chatId, nodeId)) ?? 'null') as { original?: unknown; text?: unknown } | null;
    return saved?.original === original && typeof saved.text === 'string' ? saved.text : null;
  } catch {
    return null;
  }
}

/** Null forgets the edit. */
export function saveUnsavedEdit(chatId: string, nodeId: string, original: string, text: string | null): void {
  try {
    if (text === null || text === original) localStorage.removeItem(editKey(chatId, nodeId));
    else localStorage.setItem(editKey(chatId, nodeId), JSON.stringify({ original, text }));
  } catch {
    // Storage full or blocked: the edit still lives in its editor until the page closes.
  }
}

export function clearUnsentText(chatIds: readonly string[]): void {
  for (const id of chatIds) saveUnsentText(id, '');
  try {
    for (const key of Object.keys(localStorage)) {
      if (chatIds.some((id) => key.startsWith(`${EDIT_PREFIX}${id}:`))) localStorage.removeItem(key);
    }
  } catch {
    // Storage blocked: nothing was kept.
  }
}
