import { characterDb } from '../db/CharacterDatabase';
import {
  createEmptyCharacterBook,
  type CharacterBook,
  type CharacterSpec,
  type VaultLorebook,
} from '../db/characterTypes';
import { characterSnapshotService } from './CharacterSnapshotService';
import { announceSave, noteBookSave, noteCardSave, openEditorFor, queueSave, settleEditors } from './itemSaves';
import { lorebookAttachmentService } from './LorebookAttachmentService';
import { bookUpdateInput } from './LorebookService';
import { lorebookSnapshotService } from './LorebookSnapshotService';

/**
 * Saves that work whether or not the item is open in an editor. Each resolves false
 * when the item no longer exists.
 */

export function saveCard(
  id: string,
  build: (latest: { spec: CharacterSpec; book: CharacterBook }) => { spec?: CharacterSpec; book?: CharacterBook },
): Promise<boolean> {
  return queueSave(async () => {
    await settleEditors();
    const stored = await characterDb.getCharacter(id);
    if (!stored) return false;
    const syncedBook = openEditorFor('character', id)?.syncedBook?.() ?? stored.data.characterBook;
    const lorebookId = await lorebookAttachmentService.matchingVaultBook(id, syncedBook);

    let changed = false;
    const saved = await characterDb.updateCharacter(id, (latest) => {
      const { spec: latestSpec, characterBook, extensions } = latest.data;
      const update = build({ spec: latestSpec, book: characterBook ?? createEmptyCharacterBook(latest.name) });
      if (!update.spec && !update.book) return null;
      changed = true;
      const spec = update.spec ?? latestSpec;
      const book = update.book ?? characterBook;
      noteCardSave(latest, { spec, book });
      return { name: spec.name, data: { spec, characterBook: book, extensions } };
    });
    if (!changed) return true;
    announceSave({ type: 'character', item: saved });
    try {
      if (lorebookId && syncedBook && saved.data.characterBook) {
        await lorebookAttachmentService.pushCardBook(lorebookId, syncedBook, saved.data.characterBook, id);
      }
      openEditorFor('character', id)?.onBookSynced?.(saved.data.characterBook);
    } catch (error) {
      console.error('Failed to sync the lorebook to the linked vault book:', error);
    }
    return true;
  });
}

export function saveLorebook(
  id: string,
  build: (latest: CharacterBook) => CharacterBook | null,
): Promise<boolean> {
  return queueSave(async () => {
    await settleEditors();
    if (!(await characterDb.getLorebook(id))) return false;

    let before: VaultLorebook | undefined;
    const saved = await characterDb.updateLorebook(id, (latest) => {
      const book = build(latest.book);
      if (!book) return null;
      before = latest;
      noteBookSave(latest, book);
      return bookUpdateInput(book);
    });
    if (!before) return true;
    announceSave({ type: 'lorebook', item: saved });
    try {
      await lorebookAttachmentService.pushVaultBook(saved, before);
    } catch (error) {
      console.error('Failed to sync lorebook to linked characters:', error);
    }
    return true;
  });
}

export function snapshotCard(id: string): Promise<void> {
  return queueSave(async () => {
    await settleEditors();
    const character = await characterDb.getCharacter(id);
    if (character) await characterSnapshotService.createSnapshot(character, 'auto');
  });
}

export function snapshotLorebook(id: string): Promise<void> {
  return queueSave(async () => {
    await settleEditors();
    const lorebook = await characterDb.getLorebook(id);
    if (lorebook) await lorebookSnapshotService.createFromLorebook(lorebook, 'auto');
  });
}
