import type { Table } from 'dexie';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { characterDb } from '../../src/db';
import { setPersonaUncreated } from '../../src/services/chat/personaExists';
import { reviewStore } from '../../src/services/agentReviewStore';
import { showEphemeralToast } from '../../src/utils/ephemeralToast';

vi.mock('../../src/utils/ephemeralToast', () => ({ showEphemeralToast: vi.fn() }));
afterEach(() => vi.restoreAllMocks());

function chain(): unknown {
  const query: Record<string, unknown> = {
    delete: async () => 0, toArray: async () => [], primaryKeys: async () => [],
  };
  query.equals = () => query;
  return query;
}

describe('waiting reviews', () => {
  it.each([
    ['character', () => characterDb.deleteCharacter('x')],
    ['lorebook', () => characterDb.deleteLorebook('x')],
  ])('go with their deleted %s, in the same transaction', async (type, remove) => {
    let tables: unknown[] = [];
    vi.spyOn(characterDb, 'transaction').mockImplementation((async (_mode: string, list: unknown[], body: () => Promise<void>) => {
      tables = list;
      await body();
    }) as never);
    for (const table of characterDb.tables) {
      const own = (characterDb as unknown as Record<string, Table>)[table.name];
      vi.spyOn(own, 'where').mockReturnValue(chain() as never);
      vi.spyOn(own, 'delete').mockResolvedValue(undefined as never);
      vi.spyOn(own, 'get').mockResolvedValue(undefined as never);
      vi.spyOn(own, 'toArray').mockResolvedValue([] as never);
    }
    const gone = vi.spyOn(characterDb.agentReviews, 'delete').mockResolvedValue(undefined as never);
    await remove();
    expect(tables).toContain(characterDb.agentReviews);
    expect(gone).toHaveBeenCalledWith([type, 'x']);
  });

  it('warns when one cannot be saved', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    vi.spyOn(characterDb.agentReviews, 'put').mockRejectedValue(new Error('full'));
    const saved = await reviewStore.save({ ownerType: 'character', ownerId: 'x', id: 'r', createdAt: '', items: [] });
    expect(saved).toBe(false);
    expect(showEphemeralToast).toHaveBeenCalledWith(expect.objectContaining({ title: 'Review not saved' }));
  });

  it.each([[false, 0], [true, 1]])('drops one for a deleted persona, but keeps one for a new persona (new = %s)', async (isNew, puts) => {
    setPersonaUncreated('x', isNew);
    vi.spyOn(characterDb, 'transaction').mockImplementation((async (...args: unknown[]) => (args.at(-1) as () => Promise<void>)()) as never);
    vi.spyOn(characterDb.settings, 'get').mockResolvedValue(undefined as never);
    const put = vi.spyOn(characterDb.agentReviews, 'put').mockResolvedValue(undefined as never);
    await reviewStore.save({ ownerType: 'persona', ownerId: 'x', id: 'r', createdAt: '', items: [] });
    expect(put).toHaveBeenCalledTimes(puts);
    setPersonaUncreated('x', false);
  });

  it('drops one for an item that was deleted, and says so', async () => {
    vi.spyOn(characterDb, 'transaction').mockImplementation((async (...args: unknown[]) => (args.at(-1) as () => Promise<void>)()) as never);
    vi.spyOn(characterDb.characters, 'where').mockReturnValue({ equals: () => ({ count: async () => 0 }) } as never);
    const put = vi.spyOn(characterDb.agentReviews, 'put').mockResolvedValue(undefined as never);
    const saved = await reviewStore.save({ ownerType: 'character', ownerId: 'x', id: 'r', createdAt: '', items: [] });
    expect(saved).toBe(true);
    expect(put).not.toHaveBeenCalled();
    expect(showEphemeralToast).toHaveBeenCalledWith(expect.objectContaining({ message: 'This card was deleted.' }));
  });
});
