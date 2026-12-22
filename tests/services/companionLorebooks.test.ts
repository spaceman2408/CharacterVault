// @vitest-environment jsdom
import { beforeEach, expect, it, vi } from 'vitest';
import { characterDb } from '../../src/db/CharacterDatabase';
import type { CharacterBook, CreateVaultLorebookInput, LorebookEntry, UpdateVaultLorebookInput, VaultLorebook } from '../../src/db/characterTypes';
import type { Connection } from '../../src/services/companion/connection';
import {
  fetchTavernLorebooks, importTavernLorebooks, listTavernLorebooks, matchingLorebooks, sendLorebook,
} from '../../src/services/companion/lorebooks';

const db = vi.hoisted(() => ({
  books: new Map<string, unknown>(),
  snapshots: [] as { payload: { book: unknown } }[],
  embedded: new Map<string, unknown>(),
}));

vi.mock('../../src/db/CharacterDatabase', async importOriginal => {
  const { mergeLorebookUpdate } = await importOriginal<typeof import('../../src/db/CharacterDatabase')>();
  return {
    toLorebookListItem: (item: unknown) => item,
    characterDb: {
      getLorebook: async (id: string) => db.books.get(id),
      getAllLorebookListItems: async () => [...db.books.values()],
      createLorebook: async (input: CreateVaultLorebookInput) => {
        const created = { id: crypto.randomUUID(), tags: [], description: '', ...input };
        db.books.set(created.id, created);
        return created;
      },
      updateLorebook: async (id: string, input: UpdateVaultLorebookInput) => {
        const updated = mergeLorebookUpdate(db.books.get(id) as VaultLorebook, input, 'now');
        db.books.set(id, updated);
        return updated;
      },
      createLorebookSnapshot: async (input: { payload: { book: unknown } }) => { db.snapshots.push(input); return input; },
      getCharacterIdsLinkedToLorebook: async () => ['linked'],
      updateCharacterEmbeddedBook: async (id: string, book: unknown) => { db.embedded.set(id, book); return true; },
    },
  };
});

function connect(reply: unknown) {
  const request = vi.fn(async (method: string, payload?: unknown) => { void method; void payload; return reply; });
  return { connection: { request } as unknown as Connection, request };
}

const entry = (content: string): LorebookEntry => ({
  id: 0, keys: ['a'], secondary_keys: [], comment: '', content, constant: false, selective: false,
  insertion_order: 100, position: 'before_char', enabled: true, case_sensitive: false, name: '', extensions: {},
});
const book = (content: string, extra: Partial<CharacterBook> = {}): CharacterBook => ({ entries: [entry(content)], extensions: {}, ...extra });
const world = (content: unknown) => ({ entries: { 0: { uid: 0, key: ['a'], keysecondary: [], content, order: 100, position: 0, disable: false } } });

beforeEach(() => {
  db.books.clear();
  db.embedded.clear();
  db.snapshots.length = 0;
});

it('keeps only valid names and books from SillyTavern', async () => {
  expect(await listTavernLorebooks(connect({ names: ['b', 'a', 'a', '../x', 3, ' '] }).connection)).toEqual(['a', 'b']);
  await expect(listTavernLorebooks(connect(null).connection)).rejects.toThrow(/Invalid/);
  const { connection } = connect({ items: [
    { name: 'Good', data: world('x') },
    { name: 'Bad', data: world({}) },
    { name: 'Unasked', data: world('x') },
  ] });
  const result = await fetchTavernLorebooks(connection, ['Good', 'Bad']);
  expect(result.items.map(item => item.name)).toEqual(['Good']);
  expect(result.items[0].book.entries[0].content).toBe('x');
  expect(result.skipped).toEqual(['Bad']);
});

it('replaces a matching lorebook, keeps its Vault details, snapshots it and updates linked characters', async () => {
  const old = await characterDb.createLorebook({ name: 'Foo: Bar', description: 'Mine', tags: ['t'], book: book('old', { token_budget: 500 }) });
  expect(matchingLorebooks([old], 'foo_ bar')).toEqual([old]);

  await importTavernLorebooks([{ name: 'Foo_ Bar', book: book('new', { name: '', description: '', token_budget: undefined }) }], 'replace');

  const saved = (await characterDb.getLorebook(old.id))!;
  expect(saved).toMatchObject({ name: 'Foo: Bar', description: 'Mine', tags: ['t'], book: { token_budget: 500 } });
  expect(saved.book.entries[0].content).toBe('new');
  expect(await characterDb.getAllLorebookListItems()).toHaveLength(1);
  expect(db.snapshots.map(({ payload }) => (payload.book as CharacterBook).entries[0].content)).toEqual(['old']);
  expect((db.embedded.get('linked') as CharacterBook).entries[0].content).toBe('new');
});

it('adds a numbered copy when keeping both or when several lorebooks share the name', async () => {
  await characterDb.createLorebook({ name: 'Same', book: book('one') });
  await importTavernLorebooks([{ name: 'Same', book: book('two') }], 'copy');
  await characterDb.createLorebook({ name: 'same', book: book('three') });
  await importTavernLorebooks([{ name: 'Same', book: book('four') }], 'replace');
  expect((await characterDb.getAllLorebookListItems()).map(item => item.name).sort()).toEqual(['Same', 'Same (2)', 'Same (3)', 'same']);
});

it('reports a taken name instead of sending over it', async () => {
  const lorebook = await characterDb.createLorebook({ name: 'Foo: Bar', book: book('x') });
  const { connection, request } = connect({ exists: 'foo_ bar' });
  expect(await sendLorebook(connection, lorebook)).toEqual({ exists: 'foo_ bar' });
  expect(request).toHaveBeenCalledWith('lorebooks.save', expect.objectContaining({ name: 'Foo_ Bar', clash: undefined }));
  request.mockResolvedValueOnce({ name: 'foo_ bar' });
  expect(await sendLorebook(connection, lorebook, 'replace')).toEqual({ name: 'foo_ bar' });
  await expect(sendLorebook(connect({}).connection, lorebook)).rejects.toThrow(/Check World Info/);
});
