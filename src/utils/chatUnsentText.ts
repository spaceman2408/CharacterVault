const PREFIX = 'cv-chat-unsent:';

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

export function clearUnsentText(chatIds: readonly string[]): void {
  for (const id of chatIds) saveUnsentText(id, '');
}
