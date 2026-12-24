import { beforeEach, expect, it, vi } from 'vitest';
import type { StoredChatMessage } from '../../src/db/characterTypes';

const disk = vi.hoisted(() => ({ items: new Set<string>(), rows: [] as string[] }));

vi.mock('../../src/db', () => {
  const items = { where: () => ({ equals: (id: string) => ({ count: async () => (disk.items.has(id) ? 1 : 0) }) }) };
  return {
    characterDb: {
      characters: items,
      lorebooks: items,
      transaction: async (...args: unknown[]) => (args.at(-1) as () => Promise<void>)(),
      chatMessages: {
        put: async (row: StoredChatMessage) => { disk.rows.push(row.id); },
        where: () => ({ between: () => ({ count: async () => 0 }) }),
      },
    },
  };
});

import { ChatHistoryService } from '../../src/services/ChatHistoryService';

beforeEach(() => {
  disk.items.clear();
  disk.rows = [];
});

it.each(['character', 'lorebook', 'persona'] as const)('saves chat rows only while their %s exists', async (ownerType) => {
  disk.items.add('kept');
  const row = (ownerId: string): StoredChatMessage =>
    ({ id: ownerId, ownerType, ownerId, panel: 'agent', seq: 1, role: 'assistant', content: 'Hi', timestamp: 1 });
  const service = new ChatHistoryService();
  await service.put(row('kept'));
  await service.put(row('deleted'));
  // Personas live outside this database, so there is nothing to check them against.
  expect(disk.rows).toEqual(ownerType === 'persona' ? ['kept', 'deleted'] : ['kept']);
});
