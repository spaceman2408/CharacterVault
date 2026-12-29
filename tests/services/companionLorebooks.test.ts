// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { characterDb } from '../../src/db/CharacterDatabase';
import type { CharacterBook, CreateVaultLorebookInput, LorebookEntry, TavernLorebookLink, UpdateVaultLorebookInput, VaultLorebook } from '../../src/db/characterTypes';
import type { Connection } from '../../src/services/companion/connection';
import {
  fetchTavernLorebooks, importTavernLorebooks, listTavernLorebooks, matchingLorebooks, receiveTavernLorebook, sendLorebook,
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
      updateLorebook: async (
        id: string,
        input: UpdateVaultLorebookInput | ((stored: VaultLorebook) => UpdateVaultLorebookInput),
      ) => {
        const stored = db.books.get(id) as VaultLorebook;
        const updated = mergeLorebookUpdate(stored, typeof input === 'function' ? input(stored) : input, 'now');
        db.books.set(id, updated);
        return updated;
      },
      createLorebookSnapshot: async (input: { payload: { book: unknown } }) => { db.snapshots.push(input); return input; },
      setLorebookTavernLink: async (id: string, tavern: TavernLorebookLink) => {
        for (const [key, value] of db.books) {
          const item = value as VaultLorebook;
          if (key === id) db.books.set(key, { ...item, tavern });
          else if (item.tavern?.name === tavern.name) db.books.set(key, { ...item, tavern: undefined });
        }
      },
      getCharacterIdsLinkedToLorebook: async () => ['linked'],
      updateCharacterEmbeddedBook: async (id: string, build: (stored: unknown) => unknown) => {
        const stored = { id, updatedAt: '', data: { spec: {} } };
        db.embedded.set(id, build(stored));
        return stored;
      },
    },
  };
});

function connect(reply: unknown) {
  const request = vi.fn(async (method: string, payload?: unknown) => { void method; void payload; return reply; });
  return { connection: { request, profile } as unknown as Connection, request };
}

const profile = 'http://127.0.0.1:8000/fixture';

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

  await importTavernLorebooks([{ name: 'Foo_ Bar', book: book('new', { name: '', description: '', token_budget: undefined }) }], 'replace', profile);

  const saved = (await characterDb.getLorebook(old.id))!;
  expect(saved).toMatchObject({ name: 'Foo: Bar', description: 'Mine', tags: ['t'], book: { token_budget: 500 } });
  expect(saved.book.entries[0].content).toBe('new');
  expect(await characterDb.getAllLorebookListItems()).toHaveLength(1);
  expect(db.snapshots.map(({ payload }) => (payload.book as CharacterBook).entries[0].content)).toEqual(['old']);
  expect((db.embedded.get('linked') as CharacterBook).entries[0].content).toBe('new');
});

it('adds a numbered copy when keeping both or when several lorebooks share the name', async () => {
  await characterDb.createLorebook({ name: 'Same', book: book('one') });
  await importTavernLorebooks([{ name: 'Same', book: book('two') }], 'copy', profile);
  await characterDb.createLorebook({ name: 'same', book: book('three') });
  await importTavernLorebooks([{ name: 'Same', book: book('four') }], 'replace', profile);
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

describe('sent from SillyTavern', () => {
  const push = (content: string, clash?: string, name = 'Realm') => receiveTavernLorebook({ name, data: world(content), clash }, profile);
  const contents = async () => (await characterDb.getAllLorebookListItems() as unknown as VaultLorebook[])
    .map(item => [item.name, item.book.entries[0].content]);
  const edit = async (content: string) => {
    const [{ id, book: current }] = await characterDb.getAllLorebookListItems() as unknown as VaultLorebook[];
    await characterDb.updateLorebook(id, { book: { ...current, entries: [entry(content)] } });
  };

  it('adds once, then updates while the Vault copy is untouched, even after a rename', async () => {
    expect(await push('one')).toEqual({ status: 'added' });
    expect(await push('one')).toEqual({ status: 'unchanged' });
    const [{ id }] = await characterDb.getAllLorebookListItems();
    await characterDb.updateLorebook(id, { name: 'My realm' });
    expect(await push('two')).toEqual({ status: 'updated' });
    expect(await contents()).toEqual([['My realm', 'two']]);
    expect(db.snapshots).toHaveLength(1);
    expect((db.embedded.get('linked') as CharacterBook).entries[0].content).toBe('two');
  });

  it('updates the same lorebook when SillyTavern is opened at its other local address', async () => {
    await push('one');
    const other = profile.replace('127.0.0.1', 'localhost');
    expect(await receiveTavernLorebook({ name: 'Realm', data: world('two') }, other)).toEqual({ status: 'updated' });
    expect(await contents()).toEqual([['Realm', 'two']]);
  });

  it('asks before replacing Vault edits and leaves them when SillyTavern has nothing new', async () => {
    await push('one');
    await edit('mine');
    expect(await push('one')).toEqual({ status: 'unchanged' });
    expect(await push('two')).toEqual({ status: 'conflict' });
    expect(await contents()).toEqual([['Realm', 'mine']]);
    expect(await push('two', 'replace')).toEqual({ status: 'updated' });
    expect(await contents()).toEqual([['Realm', 'two']]);
  });

  it('ignores the character filter SillyTavern 1.20 rewrites on load, but not a changed one', async () => {
    const old = (isExclude: boolean, names: string[], tags: string[]) => ({ isExclude, names, tags });
    const item = (type: string, name: string, state: string) => ({ type, name, state });
    const forms: [unknown, unknown][] = [
      [undefined, []],
      [old(false, [], []), []],
      [old(false, ['a'], []), [item('character', 'a', 'oneOf')]],
      [old(false, ['a'], ['t']), [item('character', 'a', 'oneOf'), item('tag', 't', 'required')]],
      [old(true, ['a'], ['t']), [item('character', 'a', 'excluded'), item('tag', 't', 'excluded')]],
    ];
    const send = (characterFilter: unknown) => {
      const data = world('one');
      Object.assign(data.entries[0], characterFilter === undefined ? {} : { characterFilter });
      return receiveTavernLorebook({ name: 'Realm', data }, profile);
    };
    for (const [before, after] of forms) {
      db.books.clear();
      await send(before);
      expect(await send(after)).toEqual({ status: 'unchanged' });
      await edit('mine');
      expect(await send(after)).toEqual({ status: 'unchanged' });
      expect(await send([item('persona', 'me.png', 'required')])).toEqual({ status: 'conflict' });
    }
    expect(db.snapshots).toHaveLength(0);
  });

  it('keeps an unrelated lorebook of the same name and updates the copy from then on', async () => {
    await characterDb.createLorebook({ name: 'Realm', book: book('other') });
    expect(await push('one')).toEqual({ status: 'conflict' });
    expect(await push('one', 'copy')).toEqual({ status: 'added' });
    expect(await push('two')).toEqual({ status: 'updated' });
    expect(await contents()).toEqual([['Realm', 'other'], ['Realm (2)', 'two']]);
  });

  it('updates a lorebook the Vault exported earlier without asking', async () => {
    const lorebook = await characterDb.createLorebook({ name: 'Realm', book: book('one') });
    await sendLorebook(connect({ name: 'Realm' }).connection, lorebook);
    expect(await push('two')).toEqual({ status: 'updated' });
  });

  it('refuses to update a lorebook or linked card that is open in an editor', async () => {
    await push('one');
    for (const id of ['linked', (await characterDb.getAllLorebookListItems())[0].id]) {
      vi.stubGlobal('navigator', { locks: { query: async () => ({ held: [{ name: 'cv.editing:' + id }] }) } });
      await expect(push('two')).rejects.toThrow('Close Realm');
    }
    vi.unstubAllGlobals();
    expect(await contents()).toEqual([['Realm', 'one']]);
  });

  it('rejects a malformed lorebook', async () => {
    await expect(push('x', undefined, '../x')).rejects.toThrow('Expected');
    await expect(receiveTavernLorebook({ name: 'x', data: world({}) }, profile)).rejects.toThrow('Expected');
  });
});
