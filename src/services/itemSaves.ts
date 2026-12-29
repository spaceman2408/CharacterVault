import type {
  Character,
  CharacterBook,
  CharacterSpec,
  UpdateCharacterInput,
  UpdateVaultLorebookInput,
  VaultLorebook,
} from '../db/characterTypes';
import { mergeBookEdits, mergeCardEdits } from './mergeEdits';

export type SavedItem =
  | { type: 'character'; item: Character }
  | { type: 'lorebook'; item: VaultLorebook };

type ItemType = SavedItem['type'];

/** What the page showing an item gives the background saves of that item. */
export interface OpenEditor {
  type: ItemType;
  id: string;
  /** Saves what the user typed. Runs inside the queue, so it must not wait for a queued save. */
  flush: () => Promise<void>;
  /** Writes linked lorebook updates that are still waiting. Also runs inside the queue. */
  syncLinks: () => Promise<void>;
  onSaved: (saved: SavedItem) => void;
  /** Cards: the lorebook as of the last link sync, and a note that a newer one was synced. */
  syncedBook?: () => CharacterBook | undefined;
  onBookSynced?: (book: CharacterBook | undefined) => void;
}

interface CardContent {
  spec: CharacterSpec;
  book: CharacterBook | undefined;
}

interface UnseenSave {
  /** `updatedAt` of the version it was written over. */
  over: string;
  carryCard?: (latest: CardContent) => CardContent;
  carryBook?: (latest: CharacterBook) => CharacterBook;
}

interface Registration {
  editor: OpenEditor;
  unseen: UnseenSave[];
}

const editors = new Set<Registration>();
const listeners = new Set<(saved: SavedItem) => void>();
let tail: Promise<unknown> = Promise.resolve();

/** Runs background and linked saves one at a time. A task must not call this itself. */
export function queueSave<T>(task: () => Promise<T>): Promise<T> {
  const run = tail.then(task);
  tail = run.catch(() => undefined);
  return run;
}

/** Called inside the queue, so a background save starts from everything the user has typed. */
export async function settleEditors(): Promise<void> {
  for (const { editor } of [...editors]) {
    await editor.flush();
    await editor.syncLinks();
  }
}

/** The newest one: an editor that was just left can still be saving its last edits. */
function registrationFor(type: ItemType, id: string): Registration | undefined {
  return [...editors].reverse().find(({ editor }) => editor.type === type && editor.id === id);
}

export function openEditorFor(type: ItemType, id: string): OpenEditor | undefined {
  return registrationFor(type, id)?.editor;
}

/** Leaving keeps the editor registered until its last edits are saved. */
export function registerEditor(editor: OpenEditor): () => void {
  const registration: Registration = { editor, unseen: [] };
  editors.add(registration);
  return () => {
    void queueSave(async () => {
      try {
        await editor.flush();
        await editor.syncLinks();
      } catch (error) {
        console.error('Failed to save an editor after leaving it:', error);
      } finally {
        editors.delete(registration);
      }
    });
  };
}

export function subscribeSaves(listener: (saved: SavedItem) => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function announceSave(saved: SavedItem): void {
  for (const { editor } of [...editors]) {
    if (editor.type === saved.type && editor.id === saved.item.id) editor.onSaved(saved);
  }
  listeners.forEach((listener) => listener(saved));
}

function noteUnseen(type: ItemType, id: string, save: UnseenSave): void {
  for (const { editor, unseen } of editors) {
    if (editor.type === type && editor.id === id) unseen.push(save);
  }
}

/** Call inside the transaction that writes, so an editor save landing right after it already knows. */
export function noteCardSave(before: Character, after: CardContent): void {
  const original: CardContent = { spec: before.data.spec, book: before.data.characterBook };
  noteUnseen('character', before.id, {
    over: before.updatedAt,
    carryCard: (latest) => mergeCardEdits(original, after, latest),
  });
}

export function noteBookSave(before: VaultLorebook, after: CharacterBook): void {
  noteUnseen('lorebook', before.id, {
    over: before.updatedAt,
    carryBook: (latest) => mergeBookEdits(before.book, after, latest),
  });
}

function unseenSince(type: ItemType, id: string, shownAt: string): UnseenSave[] {
  const found = registrationFor(type, id);
  if (!found) return [];
  found.unseen = found.unseen.filter((save) => shownAt <= save.over);
  return found.unseen;
}

/**
 * An editor writes the whole card, built from the version it showed. Puts background saves
 * it had not shown yet back in; where both changed the same thing, the user's edit wins.
 */
export function carryIntoCardSave(id: string, input: UpdateCharacterInput, shownAt: string | undefined): UpdateCharacterInput {
  const { data } = input;
  if (!shownAt || !data?.spec) return input;
  const saves = unseenSince('character', id, shownAt);
  if (saves.length === 0) return input;
  const hasBook = 'characterBook' in data;
  let content: CardContent = { spec: data.spec, book: data.characterBook };
  for (const { carryCard } of saves) if (carryCard) content = carryCard(content);
  return {
    ...input,
    ...(input.name !== undefined && { name: content.spec.name }),
    data: { ...data, spec: content.spec, ...(hasBook && { characterBook: content.book }) },
  };
}

export function carryIntoBookSave(
  id: string,
  input: UpdateVaultLorebookInput,
  shownAt: string | undefined,
): UpdateVaultLorebookInput {
  if (!shownAt || !input.book) return input;
  let { book } = input;
  for (const { carryBook } of unseenSince('lorebook', id, shownAt)) if (carryBook) book = carryBook(book);
  if (book === input.book) return input;
  return {
    ...input,
    book,
    ...(input.name === input.book.name?.trim() && { name: book.name?.trim() || input.name }),
    ...(input.description === input.book.description && { description: book.description }),
  };
}
