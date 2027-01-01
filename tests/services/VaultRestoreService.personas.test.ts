import { expect, it, vi } from 'vitest';
import { DEFAULT_CHARACTER_VAULT_SETTINGS, type CharacterVaultSettings, type PersonaLibrary } from '../../src/db/characterTypes';
import { characterExportService } from '../../src/services/CharacterExportService';
import { characterSettingsService } from '../../src/services/CharacterSettingsService';
import { normalizeChatSettings } from '../../src/services/chat/chatPresets';
import { buildSettingsBackup } from '../../src/services/SettingsBackupService';
import { vaultRestoreService } from '../../src/services/VaultRestoreService';

let settings: CharacterVaultSettings = { ...DEFAULT_CHARACTER_VAULT_SETTINGS, id: 'app-settings' };
const portraits = new Map<string, string>();
const thumbnails = new Set(['pilot']);

vi.mock('../../src/db/CharacterDatabase', () => ({
  thumbnailKey: (type: string, id: string) => `${type}:${id}`,
  characterDb: {
    transaction: (_mode: string, _tables: unknown[], run: () => unknown) => run(),
    getSettings: async () => structuredClone(settings),
    settings: { put: async (value: CharacterVaultSettings) => { settings = structuredClone(value); } },
    personaPortraits: {
      toCollection: () => ({ primaryKeys: async () => [...portraits.keys()] }),
      bulkPut: async (images: string[], ids: string[]) => ids.forEach((id, i) => portraits.set(id, images[i])),
      bulkGet: async (ids: string[]) => ids.map(id => portraits.get(id)),
    },
    thumbnails: {
      where: () => ({ startsWith: () => ({ primaryKeys: async () => [...thumbnails] }) }),
      bulkDelete: async (ids: string[]) => ids.forEach(id => thumbnails.delete(id)),
    },
  },
}));

it('restores the linked active persona, replaces its portrait and invalidates its thumbnail', async () => {
  portraits.set('pilot', 'data:image/png;base64,b2xk');
  const library: PersonaLibrary = {
    version: 1,
    activeId: 'pilot',
    items: [
      { id: 'guest', name: 'Guest', description: '' },
      {
        id: 'pilot', name: 'Sam', title: 'Captain', description: 'A test pilot.',
        avatar: 'data:image/png;base64,bmV3',
        link: { profile: 'local', key: 'sam.png', digest: 'saved', metadata: { position: 1 } },
      },
    ],
  };
  const chat = normalizeChatSettings({ personaLibrary: library });
  const backup = buildSettingsBackup({ ...settings, chat }, false);
  const result = await characterExportService.exportFullVaultAsZip([], [], backup);
  const loaded = await vaultRestoreService.loadPreview(new File([result.blob!], 'backup.zip'));
  expect(await vaultRestoreService.restore(loaded)).toMatchObject({ settingsApplied: true, errors: [] });

  expect(thumbnails.has('pilot')).toBe(false);
  expect(settings.chat?.personaLibrary.items[1].avatar).toBeUndefined();
  const restored = await characterSettingsService.getSettings({ includePortraits: true });
  expect(restored.chat?.personaLibrary).toEqual(library);
  expect(restored.chat?.persona).toEqual({ name: 'Sam', description: 'A test pilot.' });
});
