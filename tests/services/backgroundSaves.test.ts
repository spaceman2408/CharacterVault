import { beforeEach, describe, expect, it, vi } from 'vitest';
import type {
  Character,
  CharacterBook,
  LorebookEntry,
  UpdateCharacterInput,
  UpdateVaultLorebookInput,
  VaultLorebook,
} from '../../src/db/characterTypes';

const disk = vi.hoisted(() => ({
  cards: new Map<string, unknown>(),
  books: new Map<string, unknown>(),
  links: new Map<string, string>(),
  snapshots: [] as string[],
  clock: 0,
}));

vi.mock('../../src/db/CharacterDatabase', async (importOriginal) => {
  const { mergeCharacterUpdate, mergeLorebookUpdate } = await importOriginal<typeof import('../../src/db/CharacterDatabase')>();
  const tick = () => new Promise((resolve) => setTimeout(resolve, 0));
  const now = () => `t${String(disk.clock += 1).padStart(6, '0')}`;
  const read = <T>(rows: Map<string, unknown>, id: string) => structuredClone(rows.get(id)) as T | undefined;
  return {
    toCharacterListItem: (card: unknown) => card,
    toLorebookListItem: (book: unknown) => book,
    characterDb: {
      getCharacter: async (id: string) => { await tick(); return read<Character>(disk.cards, id); },
      getLorebook: async (id: string) => { await tick(); return read<VaultLorebook>(disk.books, id); },
      // Read, build and write with nothing in between, like one transaction.
      updateCharacter: async (id: string, input: UpdateCharacterInput | ((stored: Character) => UpdateCharacterInput | null)) => {
        await tick();
        const stored = read<Character>(disk.cards, id);
        if (!stored) throw new Error('not found');
        const update = typeof input === 'function' ? input(stored) : input;
        if (!update) return stored;
        const saved = mergeCharacterUpdate(stored, update, now());
        disk.cards.set(id, structuredClone(saved));
        await tick();
        return saved;
      },
      updateLorebook: async (id: string, input: UpdateVaultLorebookInput | ((stored: VaultLorebook) => UpdateVaultLorebookInput | null)) => {
        await tick();
        const stored = read<VaultLorebook>(disk.books, id);
        if (!stored) throw new Error('not found');
        const update = typeof input === 'function' ? input(stored) : input;
        if (!update) return stored;
        const saved = mergeLorebookUpdate(stored, update, now());
        disk.books.set(id, structuredClone(saved));
        await tick();
        return saved;
      },
      updateCharacterEmbeddedBook: async (id: string, build: (stored: Character) => CharacterBook) => {
        await tick();
        const stored = read<Character>(disk.cards, id);
        if (!stored) return null;
        const saved = { ...stored, updatedAt: now(), data: { ...stored.data, characterBook: build(stored) } };
        disk.cards.set(id, structuredClone(saved));
        await tick();
        return saved;
      },
      getCharacterLorebookAttachments: async (id: string) => {
        await tick();
        const link = disk.links.get(id);
        return link ? { characterId: id, lorebookIds: [link], updatedAt: '' } : undefined;
      },
      getCharacterIdsLinkedToLorebook: async (bookId: string) =>
        [...disk.links].filter(([, link]) => link === bookId).map(([id]) => id),
      createSnapshot: async (input: { characterId: string }) => { disk.snapshots.push(input.characterId); },
      createLorebookSnapshot: async (input: { lorebookId: string }) => { disk.snapshots.push(input.lorebookId); },
    },
  };
});

import { characterDb } from '../../src/db/CharacterDatabase';
import { saveCard, saveLorebook, snapshotCard, snapshotLorebook } from '../../src/services/backgroundSaves';
import {
  carryIntoBookSave,
  carryIntoCardSave,
  openEditorFor,
  queueSave,
  registerEditor,
  subscribeSaves,
  type SavedItem,
} from '../../src/services/itemSaves';
import { lorebookAttachmentService } from '../../src/services/LorebookAttachmentService';

const entry = (id: number, content: string): LorebookEntry => ({
  id, keys: [`key${id}`], secondary_keys: [], comment: `Entry ${id}`, name: `Entry ${id}`, content, constant: false,
  selective: false, insertion_order: 100, position: 'before_char', enabled: true, case_sensitive: false, extensions: {},
});
const shared = (): CharacterBook => ({ name: 'Harbor', description: '', extensions: {}, entries: [entry(0, 'docks'), entry(1, 'inn')] });

function addCard(id: string, book: CharacterBook | undefined = shared()) {
  disk.cards.set(id, {
    id, name: id, imageData: '', thumbnailData: '', createdAt: '', updatedAt: 't000000',
    data: { spec: { name: id, description: 'old', personality: 'calm', scenario: '', first_mes: '', mes_example: '' }, characterBook: book, extensions: {} },
  });
}
function addBook(id: string, book = shared()) {
  disk.books.set(id, { id, name: 'Harbor', description: '', tags: [], version: 1, createdAt: '', updatedAt: 't000000', book });
}
const card = (id: string) => disk.cards.get(id) as Character;
const text = (book: CharacterBook | undefined) => Object.fromEntries((book?.entries ?? []).map(({ id, content }) => [id, content]));
const cardText = (id: string) => text(card(id).data.characterBook);
const bookText = (id: string) => text((disk.books.get(id) as VaultLorebook).book);
const change = (book: CharacterBook, id: number, content: string): CharacterBook => ({
  ...book, entries: book.entries.map((item) => (item.id === id ? { ...item, content } : item)),
});
/** What a run's save does: puts its one change on the latest version. */
const vegaCard = (id: string, entryId: number, content: string) =>
  saveCard(id, ({ book }) => ({ book: change(book, entryId, content) }));
const vegaBook = (id: string, entryId: number, content: string) =>
  saveLorebook(id, (book) => change(book, entryId, content));

const cleanups: (() => void)[] = [];

/** The lorebook workspace: whole-book saves built from what it shows, and a delayed push to linked cards. */
function openBookEditor(id: string) {
  let shown = structuredClone(disk.books.get(id)) as VaultLorebook;
  let typed: CharacterBook | null = null;
  let due = false;
  const commit = async () => {
    if (!typed) return;
    const [book, shownAt] = [typed, shown.updatedAt];
    typed = null;
    due = true;
    await characterDb.updateLorebook(id, () => carryIntoBookSave(id, { book, name: book.name, description: book.description }, shownAt));
  };
  const sync = async () => {
    if (!due) return;
    due = false;
    const saved = await characterDb.getLorebook(id);
    if (saved) await lorebookAttachmentService.pushVaultBook(saved);
  };
  const saves: SavedItem[] = [];
  const release = registerEditor({ type: 'lorebook', id, flush: commit, syncLinks: sync, onSaved: (saved) => saves.push(saved) });
  cleanups.push(release);
  return {
    release, saves, commit,
    type: (entryId: number, content: string) => { typed = change(shown.book, entryId, content); },
    render: () => { shown = structuredClone(disk.books.get(id)) as VaultLorebook; },
    pushLater: () => queueSave(sync),
  };
}

/** The card workspace, for its lorebook. */
function openCardEditor(id: string) {
  let shown = structuredClone(card(id));
  let synced = shown.data.characterBook;
  let latest = synced;
  let typed: CharacterBook | null = null;
  let syncing: Promise<unknown> = Promise.resolve();
  const sync = async () => {
    const next = latest;
    await lorebookAttachmentService.syncSavedEmbedded(id, synced, next);
    synced = next;
  };
  const commit = async () => {
    if (!typed) return;
    const input = { data: { ...shown.data, characterBook: typed } };
    const shownAt = shown.updatedAt;
    typed = null;
    const saved = await characterDb.updateCharacter(id, () => carryIntoCardSave(id, input, shownAt));
    latest = saved.data.characterBook;
    syncing = queueSave(sync);
  };
  const release = registerEditor({
    type: 'character', id, flush: commit, syncLinks: async () => { if (latest !== synced) await sync(); },
    onSaved: (saved) => { if (saved.type === 'character') latest = saved.item.data.characterBook; },
    syncedBook: () => synced,
    onBookSynced: (book) => { synced = book; },
  });
  cleanups.push(release);
  return {
    release, commit, synced: () => syncing,
    type: (entryId: number, content: string) => { typed = change(shown.data.characterBook!, entryId, content); },
    render: () => { shown = structuredClone(card(id)); },
  };
}

beforeEach(async () => {
  cleanups.splice(0).forEach((release) => release());
  await queueSave(async () => undefined);
  disk.cards.clear();
  disk.books.clear();
  disk.links.clear();
  disk.snapshots.length = 0;
  addCard('mira');
  addCard('tomas');
  addBook('harbor');
  disk.links.set('mira', 'harbor').set('tomas', 'harbor');
});

describe('saving a card or lorebook that may not be open', () => {
  it('saves and tells the app', async () => {
    const seen: string[] = [];
    cleanups.push(subscribeSaves(({ type, item }) => seen.push(`${type}:${item.id}`)));
    const saved = await saveCard('mira', ({ spec }) => ({ spec: { ...spec, name: 'Mirabel', description: 'new' } }));
    expect(saved).toBe(true);
    expect(card('mira').name).toBe('Mirabel');
    expect(card('mira').data.spec).toMatchObject({ description: 'new', personality: 'calm' });
    expect(seen).toEqual(['character:mira']);
  });

  it('writes nothing when there is nothing to change', async () => {
    const before = structuredClone(card('mira'));
    expect(await saveCard('mira', () => ({}))).toBe(true);
    expect(await saveLorebook('harbor', () => null)).toBe(true);
    expect(card('mira')).toEqual(before);
  });

  it('reports a deleted item and does not bring it back', async () => {
    disk.cards.delete('mira');
    disk.books.delete('harbor');
    expect(await vegaCard('mira', 0, 'x')).toBe(false);
    expect(await vegaBook('harbor', 0, 'x')).toBe(false);
    await snapshotCard('mira');
    await snapshotLorebook('harbor');
    expect(disk.cards.has('mira')).toBe(false);
    expect(disk.books.has('harbor')).toBe(false);
    expect(disk.snapshots).toEqual([]);
  });

  it('carries on after a save that failed', async () => {
    await expect(saveCard('mira', () => { throw new Error('full'); })).rejects.toThrow('full');
    expect(await vegaCard('mira', 0, 'piers')).toBe(true);
  });
});

describe('linked lorebooks', () => {
  const everywhere = () => [cardText('mira'), cardText('tomas'), bookText('harbor')];

  it('copies a card save to the lorebook and the other cards', async () => {
    await vegaCard('mira', 0, 'piers');
    expect(everywhere()).toEqual(Array(3).fill({ 0: 'piers', 1: 'inn' }));
  });

  it('copies a lorebook save to every card', async () => {
    await vegaBook('harbor', 1, 'tavern');
    expect(everywhere()).toEqual(Array(3).fill({ 0: 'docks', 1: 'tavern' }));
  });

  it.each([
    ['a card and its lorebook', () => [vegaCard('mira', 0, 'piers'), vegaBook('harbor', 1, 'tavern')]],
    ['a lorebook and its card', () => [vegaBook('harbor', 1, 'tavern'), vegaCard('mira', 0, 'piers')]],
    ['two cards sharing it', () => [vegaCard('mira', 0, 'piers'), vegaCard('tomas', 1, 'tavern')]],
  ])('keeps both runs when %s finish together', async (_name, runs) => {
    await Promise.all(runs());
    expect(everywhere()).toEqual(Array(3).fill({ 0: 'piers', 1: 'tavern' }));
  });

  it('keeps what you just typed in the open lorebook when a linked card saves', async () => {
    const editor = openBookEditor('harbor');
    editor.type(1, 'my tavern');
    await vegaCard('mira', 0, 'piers');
    expect(everywhere()).toEqual(Array(3).fill({ 0: 'piers', 1: 'my tavern' }));
  });

  it('keeps a lorebook edit saved but not yet copied to the cards', async () => {
    const editor = openBookEditor('harbor');
    editor.type(1, 'my tavern');
    await editor.commit();
    await vegaCard('mira', 0, 'piers');
    await editor.pushLater();
    expect(everywhere()).toEqual(Array(3).fill({ 0: 'piers', 1: 'my tavern' }));
  });

  it('keeps what you just typed in the open card when its lorebook saves', async () => {
    const editor = openCardEditor('mira');
    editor.type(0, 'my docks');
    await vegaBook('harbor', 1, 'tavern');
    await editor.synced();
    expect(everywhere()).toEqual(Array(3).fill({ 0: 'my docks', 1: 'tavern' }));
  });

  it('keeps an edit you made on the old text while the save was landing', async () => {
    const editor = openBookEditor('harbor');
    const stop = subscribeSaves((saved) => {
      if (saved.type !== 'lorebook') return;
      stop();
      editor.type(1, 'my tavern');
      void editor.commit();
    });
    await vegaBook('harbor', 0, 'piers');
    await editor.pushLater();
    expect(everywhere()).toEqual(Array(3).fill({ 0: 'piers', 1: 'my tavern' }));
  });

  it('keeps an edit you made on the old card while the save was landing', async () => {
    const editor = openCardEditor('mira');
    const stop = subscribeSaves((saved) => {
      if (saved.type !== 'character' || saved.item.id !== 'mira') return;
      stop();
      editor.type(1, 'my tavern');
      void editor.commit();
    });
    await saveCard('mira', ({ spec, book }) => ({ spec: { ...spec, name: 'Mirabel', description: 'new' }, book: change(book, 0, 'piers') }));
    await editor.synced();
    await queueSave(async () => undefined);
    expect(everywhere()).toEqual(Array(3).fill({ 0: 'piers', 1: 'my tavern' }));
    expect(card('mira').data.spec.description).toBe('new');
  });

  const once = (match: (saved: SavedItem) => boolean, run: () => void) => {
    const stop = subscribeSaves((saved) => {
      if (!match(saved)) return;
      stop();
      run();
    });
  };

  it.each(['character', 'lorebook'])('keeps typing in the open lorebook right after the %s part of a card save', async (part) => {
    const editor = openBookEditor('harbor');
    once((saved) => saved.type === part, () => {
      editor.type(1, 'my tavern');
      void editor.commit();
    });
    await vegaCard('mira', 0, 'piers');
    await editor.pushLater();
    expect(everywhere()).toEqual(Array(3).fill({ 0: 'piers', 1: 'my tavern' }));
  });

  it.each(['lorebook', 'character'])('keeps typing in the open card right after the %s part of a lorebook save', async (part) => {
    const editor = openCardEditor('mira');
    once((saved) => saved.type === part && (part === 'lorebook' || saved.item.id === 'mira'), () => {
      editor.type(1, 'my tavern');
      void editor.commit();
    });
    await vegaBook('harbor', 0, 'piers');
    await editor.synced();
    await queueSave(async () => undefined);
    expect(everywhere()).toEqual(Array(3).fill({ 0: 'piers', 1: 'my tavern' }));
  });

  it('copies both when you save the card yourself just before the run does', async () => {
    const editor = openCardEditor('mira');
    editor.type(1, 'my tavern');
    let committed = false;
    cleanups.push(registerEditor({
      type: 'character', id: 'other', flush: async () => {}, onSaved: () => {},
      syncLinks: async () => {
        if (committed) return;
        committed = true;
        editor.type(1, 'my tavern too');
        void editor.commit();
      },
    }));
    await vegaCard('mira', 0, 'piers');
    expect(everywhere()).toEqual(Array(3).fill({ 0: 'piers', 1: 'my tavern too' }));
  });

  it('lets your edit win when both changed the same entry', async () => {
    const editor = openBookEditor('harbor');
    await vegaBook('harbor', 0, 'piers');
    editor.type(0, 'my docks');
    await editor.commit();
    expect(bookText('harbor')).toEqual({ 0: 'my docks', 1: 'inn' });
  });

  it('does not put an older save back once you have seen it and changed it', async () => {
    const editor = openBookEditor('harbor');
    await saveLorebook('harbor', (book) => ({ ...book, entries: [...book.entries, entry(2, 'lighthouse')] }));
    editor.render();
    await characterDb.updateLorebook('harbor', () => carryIntoBookSave(
      'harbor', { book: shared() }, (disk.books.get('harbor') as VaultLorebook).updatedAt,
    ));
    expect(bookText('harbor')).toEqual({ 0: 'docks', 1: 'inn' });
  });

  it('leaves the lorebook alone when the card has its own entries', async () => {
    addCard('mira', change(shared(), 0, 'my own docks'));
    await vegaCard('mira', 1, 'tavern');
    expect(cardText('mira')).toEqual({ 0: 'my own docks', 1: 'tavern' });
    expect(bookText('harbor')).toEqual({ 0: 'docks', 1: 'inn' });
    expect(cardText('tomas')).toEqual({ 0: 'docks', 1: 'inn' });
  });

  it('uses the links as they are when it saves', async () => {
    addBook('coast', shared());
    disk.links.set('mira', 'coast');
    await vegaCard('mira', 0, 'piers');
    expect(bookText('coast')).toEqual({ 0: 'piers', 1: 'inn' });
    expect(bookText('harbor')).toEqual({ 0: 'docks', 1: 'inn' });
    disk.links.delete('mira');
    await vegaCard('mira', 1, 'tavern');
    expect(bookText('coast')).toEqual({ 0: 'piers', 1: 'inn' });
  });

  it('does not recreate a deleted lorebook', async () => {
    disk.books.delete('harbor');
    expect(await vegaCard('mira', 0, 'piers')).toBe(true);
    expect(cardText('mira')).toEqual({ 0: 'piers', 1: 'inn' });
    expect(disk.books.size).toBe(0);
  });

  it('skips a deleted card', async () => {
    disk.cards.delete('mira');
    expect(await vegaBook('harbor', 0, 'piers')).toBe(true);
    expect(disk.cards.has('mira')).toBe(false);
    expect(cardText('tomas')).toEqual({ 0: 'piers', 1: 'inn' });
  });
});

describe('leaving an editor', () => {
  it('saves what was typed before a run that finishes right after', async () => {
    const editor = openBookEditor('harbor');
    editor.type(1, 'my tavern');
    editor.release();
    await vegaBook('harbor', 0, 'piers');
    expect(bookText('harbor')).toEqual({ 0: 'piers', 1: 'my tavern' });
    expect(openEditorFor('lorebook', 'harbor')).toBeUndefined();
  });
});
