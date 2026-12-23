import { expect, it, vi } from 'vitest';
import JSZip from 'jszip';
import type { VaultChat, VaultChatNode } from '../../src/db/characterTypes';

const add = vi.fn();
const bulkAdd = vi.fn();
vi.mock('../../src/db/CharacterDatabase', () => ({
  characterDb: {
    transaction: (_mode: string, _tables: unknown[], run: () => unknown) => run(),
    characters: { get: async (id: string) => id === 'new' },
    chats: { get: async (id: string) => id === 'taken', add },
    chatNodes: { bulkGet: async (keys: string[]) => keys.map((key) => key === 'occupied'), bulkAdd },
  },
}));
vi.mock('../../src/services/CharacterImportService', () => ({
  characterImportService: { importFromFile: async () => ({ success: true, character: { id: 'new' } }) },
}));
const { vaultRestoreService } = await import('../../src/services/VaultRestoreService');

it('remaps chat owners, restores whole branches and skips missing owners, cycles and collisions', async () => {
  const zip = new JSZip();
  const path = 'characters/A.json';
  zip.file(path, '{}');
  const chat: VaultChat = {
    id: 'ok', characterId: 'old', title: 'Test', activeLeafId: 'b', previousLeafId: 'c',
    personaId: 'locked', createdAt: 'today', updatedAt: 'today',
    authorsNote: { text: 'note', position: 'chat', depth: 2, role: 0 },
  };
  const node: VaultChatNode = {
    chatId: 'ok', id: 'a', parentId: null, role: 'character', swipes: ['first', 'next'],
    activeSwipe: 1, reasoning: [null, 'thought'], createdAt: 'today',
  };
  const nodes = [node, { ...node, id: 'b', parentId: 'a', summary: { startId: 'a', text: 'They met.' } }, { ...node, id: 'c', parentId: 'a', branch: { name: 'Victory route' } }];
  zip.file('manifest.json', JSON.stringify({ kind: 'charactervault-full-backup', version: 1, counts: { chats: 5 } }));
  zip.file('chats.json', JSON.stringify({
    characterPaths: { old: path },
    chats: [chat, { ...chat, id: 'taken', activeLeafId: null }, { ...chat, id: 'missing', characterId: 'gone', activeLeafId: null },
      { ...chat, id: 'collision', activeLeafId: 'occupied' }, { ...chat, id: 'loop', activeLeafId: 'a' }],
    chatNodes: [...nodes, { ...node, chatId: 'collision', id: 'occupied' }, { ...node, chatId: 'loop', parentId: 'a' }],
  }));
  const file = new File([await zip.generateAsync({ type: 'arraybuffer' })], 'backup.zip');
  const loaded = await vaultRestoreService.loadPreview(file);
  expect(loaded.preview.characterPaths).toEqual([path]);
  expect(await vaultRestoreService.restore(loaded)).toMatchObject({ chatsImported: 1, chatsSkipped: 4 });
  expect(add).toHaveBeenCalledExactlyOnceWith({ ...chat, characterId: 'new' });
  expect(bulkAdd).toHaveBeenCalledExactlyOnceWith(nodes);
});
