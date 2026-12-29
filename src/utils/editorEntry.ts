export interface EditorEntry {
  id: number;
  /** On small screens the entry covers the list; false when the list was showing. */
  open: boolean;
}

const entryKey = (characterId: string) => `cv.editor.entry.${characterId}`;
const greetingKey = (characterId: string) => `cv.editor.greeting.${characterId}`;

function remember(key: string, entry: EditorEntry): void {
  try {
    sessionStorage.setItem(key, JSON.stringify(entry));
  } catch {
    // Storage may be disabled in this browser.
  }
}

function recall(key: string): EditorEntry | undefined {
  try {
    const saved = JSON.parse(sessionStorage.getItem(key) ?? 'null') as Partial<EditorEntry> | null;
    return typeof saved?.id === 'number' ? { id: saved.id, open: saved.open === true } : undefined;
  } catch {
    return undefined;
  }
}

/** The lorebook entry the character editor reopens on when it is entered from chat. */
export function rememberEditorEntry(characterId: string, entry: EditorEntry): void {
  remember(entryKey(characterId), entry);
}

export function recallEditorEntry(characterId: string): EditorEntry | undefined {
  return recall(entryKey(characterId));
}

/** The same for greetings, where `id` is the greeting's index. */
export function rememberEditorGreeting(characterId: string, greeting: EditorEntry): void {
  remember(greetingKey(characterId), greeting);
}

export function recallEditorGreeting(characterId: string): EditorEntry | undefined {
  return recall(greetingKey(characterId));
}
