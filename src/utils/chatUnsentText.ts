const PREFIX = 'cv-chat-unsent:';
const EDIT_PREFIX = 'cv-chat-edit:';
const GUIDES_PREFIX = 'cv-chat-guides:';
const AI_TEXT_PREFIX = 'cv-chat-ai-text:';
const GUIDES_KEPT = 10;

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

const NEW_SUMMARY = 'new-summary';

/** A summary being written for a range that has none yet. */
export function loadUnsavedSummary(chatId: string): { startId: string; endId: string; text: string } | null {
  try {
    const saved = JSON.parse(localStorage.getItem(editKey(chatId, NEW_SUMMARY)) ?? 'null') as { original?: unknown; text?: unknown } | null;
    if (typeof saved?.original !== 'string' || typeof saved.text !== 'string') return null;
    const [startId, endId] = saved.original.split('|');
    return startId && endId ? { startId, endId, text: saved.text } : null;
  } catch {
    return null;
  }
}

/** Blank text forgets it. */
export function saveUnsavedSummary(chatId: string, startId: string, endId: string, text: string): void {
  saveUnsavedEdit(chatId, NEW_SUMMARY, `${startId}|${endId}`, text.trim() ? text : null);
}

/** Remembers the text the AI put in the message box, so it isn't kept as something the user typed. */
export function saveAIText(chatId: string, text: string): void {
  try {
    localStorage.setItem(AI_TEXT_PREFIX + chatId, text.trim());
  } catch {
    // Storage full or blocked: the text may show up under Recover text.
  }
}

function isAIText(chatId: string, text: string): boolean {
  try {
    return localStorage.getItem(AI_TEXT_PREFIX + chatId) === text;
  } catch {
    return false;
  }
}

/** Text the user typed and used as a guide, or took out of the box, newest first. */
export function loadRecentGuides(chatId: string): string[] {
  try {
    const saved: unknown = JSON.parse(localStorage.getItem(GUIDES_PREFIX + chatId) ?? '[]');
    return Array.isArray(saved) ? saved.filter((text) => typeof text === 'string') : [];
  } catch {
    return [];
  }
}

export function addRecentGuide(chatId: string, recent: readonly string[], text: string): string[] {
  const added = text.trim();
  if (!added || isAIText(chatId, added)) return [...recent];
  const next = [added, ...recent.filter((item) => item !== added)].slice(0, GUIDES_KEPT);
  try {
    localStorage.setItem(GUIDES_PREFIX + chatId, JSON.stringify(next));
  } catch {
    // Storage full or blocked: the list still lives in the page until it closes.
  }
  return next;
}

export function clearUnsentText(chatIds: readonly string[]): void {
  for (const id of chatIds) saveUnsentText(id, '');
  try {
    for (const id of chatIds) {
      localStorage.removeItem(GUIDES_PREFIX + id);
      localStorage.removeItem(AI_TEXT_PREFIX + id);
    }
    for (const key of Object.keys(localStorage)) {
      if (chatIds.some((id) => key.startsWith(`${EDIT_PREFIX}${id}:`))) localStorage.removeItem(key);
    }
  } catch {
    // Storage blocked: nothing was kept.
  }
}
