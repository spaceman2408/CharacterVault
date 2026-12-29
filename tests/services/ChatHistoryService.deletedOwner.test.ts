import { beforeEach, expect, it, vi } from 'vitest';
import type { StoredChatMessage } from '../../src/db/characterTypes';

const disk = vi.hoisted(() => ({ items: new Set<string>(), rows: [] as string[] }));

vi.mock('../../src/db', () => {
  const items = { where: () => ({ equals: (id: string) => ({ count: async () => (disk.items.has(id) ? 1 : 0) }) }) };
  return {
    characterDb: {
      characters: items,
      lorebooks: items,
      settings: {
        get: async () => ({ chat: { personaLibrary: { version: 1, activeId: 'kept', items: [{ id: 'kept', name: '', description: '' }] } } }),
      },
      transaction: async (...args: unknown[]) => (args.at(-1) as () => Promise<void>)(),
      chatMessages: {
        put: async (row: StoredChatMessage) => { disk.rows.push(row.id); },
        where: () => ({ between: () => ({ count: async () => 0 }) }),
      },
    },
  };
});

import { setPersonaUncreated } from '../../src/services/chat/personaExists';
import { ChatHistoryService } from '../../src/services/ChatHistoryService';

beforeEach(() => {
  disk.items.clear();
  disk.rows = [];
});

const row = (ownerId: string, ownerType: StoredChatMessage['ownerType']): StoredChatMessage =>
  ({ id: ownerId, ownerType, ownerId, panel: 'agent', seq: 1, role: 'assistant', content: 'Hi', timestamp: 1 });

it.each(['character', 'lorebook', 'persona'] as const)('saves chat rows only while their %s exists', async (ownerType) => {
  disk.items.add('kept');
  const service = new ChatHistoryService();
  await service.put(row('kept', ownerType));
  await service.put(row('deleted', ownerType));
  expect(disk.rows).toEqual(['kept']);
});

it('saves the chat of a persona that is not created yet', async () => {
  setPersonaUncreated('new', true);
  await new ChatHistoryService().put(row('new', 'persona'));
  setPersonaUncreated('new', false);
  await new ChatHistoryService().put(row('new', 'persona'));
  expect(disk.rows).toEqual(['new']);
});
