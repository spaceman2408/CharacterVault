import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { characterDb } from '../../src/db';
import { createEmptyCharacterBook } from '../../src/db/characterTypes';
import { reviewStore } from '../../src/services/agentReviewStore';

type Row = { id: string };
const tables = ['characters', 'characterListIndex', 'lorebooks', 'lorebookListIndex', 'snapshots', 'snapshotIndex',
  'lorebookSnapshots', 'lorebookSnapshotIndex', 'storedImages', 'agentReviews'] as const;
let disk: Record<string, Map<unknown, unknown>>;

/** Transactions run one after another, as in IndexedDB; reads outside one do not wait for them. */
beforeEach(() => {
  disk = {};
  let last: Promise<unknown> = Promise.resolve();
  vi.spyOn(characterDb, 'transaction').mockImplementation(((...args: unknown[]) => {
    const body = args.at(-1) as () => Promise<unknown>;
    const run = last.then(body);
    last = run.catch(() => undefined);
    return run;
  }) as never);
  for (const name of tables) {
    const rows = disk[name] = new Map();
    const table = characterDb[name] as never as Record<string, (...args: never[]) => unknown>;
    const keyOf = (row: Row) => row.id;
    vi.spyOn(table, 'get').mockImplementation((async (id: string) => structuredClone(rows.get(id))) as never);
    vi.spyOn(table, 'put').mockImplementation((async (row: Row) => { rows.set(keyOf(row), row); }) as never);
    vi.spyOn(table, 'add').mockImplementation((async (row: Row) => { rows.set(keyOf(row), row); }) as never);
    vi.spyOn(table, 'where').mockReturnValue({
      equals: (id: string) => ({ count: async () => (rows.has(id) ? 1 : 0) }),
      between: () => ({ last: async () => undefined, toArray: async () => [], reverse: () => ({ toArray: async () => [] }) }),
    } as never);
  }
  vi.spyOn(characterDb, 'pruneSnapshotsForCharacter').mockResolvedValue();
  vi.spyOn(characterDb, 'pruneLorebookSnapshots').mockResolvedValue();
  const spec = { name: 'Mira', description: 'Old', personality: '', scenario: '', first_mes: '', mes_example: '' };
  disk.characters.set('x', { id: 'x', name: 'Mira', data: { spec }, createdAt: '', updatedAt: '' });
  disk.lorebooks.set('x', { id: 'x', name: 'Harbor', tags: [], book: createEmptyCharacterBook('Harbor'), createdAt: '', updatedAt: '' });
});
afterEach(() => vi.restoreAllMocks());

const removeAll = () => characterDb.transaction('rw', characterDb.characters, async () => {
  for (const name of tables) disk[name].clear();
});
const payload = { name: 'Mira', tags: [], book: createEmptyCharacterBook('Harbor'), imageData: 'data', thumbnailData: '' };

describe('deleting an item while something saves to it', () => {
  it.each([
    ['a card', () => characterDb.updateCharacter('x', { name: 'New' })],
    ['a card field', () => characterDb.updateSpecField('x', 'description', 'New')],
    ['a linked lorebook copy', () => characterDb.updateCharacterEmbeddedBook('x', createEmptyCharacterBook('New'))],
    ['a lorebook', () => characterDb.updateLorebook('x', { name: 'New' })],
    ['a card snapshot', () => characterDb.createSnapshot({ characterId: 'x', source: 'auto', payload, payloadHash: 'h', imageHash: 'i' } as never)],
    ['a lorebook snapshot', () => characterDb.createLorebookSnapshot({ lorebookId: 'x', source: 'auto', payload, payloadHash: 'h' } as never)],
    ['a waiting card review', () => reviewStore.save({ ownerType: 'character', ownerId: 'x', id: 'x', createdAt: '', items: [] })],
    ['a waiting lorebook review', () => reviewStore.save({ ownerType: 'lorebook', ownerId: 'x', id: 'x', createdAt: '', items: [] })],
  ])('leaves nothing behind for %s, whichever comes first', async (_name, save) => {
    const first = save().catch(() => undefined);
    await Promise.all([removeAll(), first]);
    await save().catch(() => undefined);
    const left = Object.entries(disk).filter(([, rows]) => rows.size > 0).map(([name]) => name);
    expect(left).toEqual([]);
  });

  it('still saves a card and a lorebook that are there', async () => {
    const card = await characterDb.updateSpecField('x', 'description', 'New');
    expect(card.data.spec.description).toBe('New');
    expect(disk.characterListIndex.has('x')).toBe(true);
    expect((await characterDb.updateLorebook('x', { name: 'New' })).name).toBe('New');
    await expect(characterDb.updateCharacter('gone', {})).rejects.toThrow('not found');
  });
});
