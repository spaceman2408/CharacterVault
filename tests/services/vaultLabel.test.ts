import { beforeEach, describe, expect, it, vi } from 'vitest';
import JSZip from 'jszip';
import type { Character, CharacterVaultSettings } from '../../src/db/characterTypes';

const updateCharacter = vi.fn(async () => undefined);
const importFromFile = vi.fn();

vi.mock('../../src/db/CharacterDatabase', async (original) => ({
  ...(await original<typeof import('../../src/db/CharacterDatabase')>()),
  characterDb: { updateCharacter },
}));
vi.mock('../../src/services/CharacterImportService', () => ({ characterImportService: { importFromFile } }));

const { mergeCharacterUpdate, toCharacterListItem } = await import('../../src/db/CharacterDatabase');
const { CharacterExportService } = await import('../../src/services/CharacterExportService');
const { buildSettingsBackup } = await import('../../src/services/SettingsBackupService');
const { vaultRestoreService } = await import('../../src/services/VaultRestoreService');

function faye(id: string, vaultLabel?: string): Character {
  return {
    id, name: 'Faye', vaultLabel, imageData: '', thumbnailData: '', version: 1,
    createdAt: '2020-01-01T00:00:00.000Z', updatedAt: '2020-01-01T00:00:00.000Z',
    data: {
      spec: {
        name: 'Faye', description: '', personality: '', scenario: '', first_mes: '', mes_example: '',
        system_prompt: '', post_history_instructions: '', alternate_greetings: [], physical_description: '',
      },
      extensions: {},
    },
  };
}
const settings: CharacterVaultSettings = {
  id: 'app-settings', ui: { theme: 'dark', editorFontSize: 16, sidebarWidth: 280 }, version: 1,
};
async function backup(characters: Character[]): Promise<File> {
  const { blob } = await new CharacterExportService().exportFullVaultAsZip(characters, [], buildSettingsBackup(settings, false));
  return new File([blob as Blob], 'backup.zip');
}

describe('vault label', () => {
  beforeEach(() => {
    updateCharacter.mockClear();
    importFromFile.mockReset();
  });

  it('survives other edits, and an empty one clears it', () => {
    const labeled = mergeCharacterUpdate(faye('a'), { vaultLabel: 'Main' }, 'now');
    expect(labeled.vaultLabel).toBe('Main');
    expect(mergeCharacterUpdate(labeled, { name: 'Fay' }, 'now').vaultLabel).toBe('Main');
    expect(toCharacterListItem(mergeCharacterUpdate(labeled, { vaultLabel: ' ' }, 'now')).vaultLabel).toBeUndefined();
  });

  it('stays out of every exported card', async () => {
    const service = new CharacterExportService();
    const card = faye('a', 'Secret label');
    const pixel = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';
    const exports = [
      await service.exportAsJSON(card),
      await service.exportAsPNG({ ...card, imageData: pixel }),
      await service.exportAsCharacterVault(card),
    ];
    for (const result of exports) {
      expect(result.success).toBe(true);
      const text = await (result.blob as Blob).text();
      const chunks = (text.match(/[A-Za-z0-9+/]{80,}=*/g) ?? []).map((part) => Buffer.from(part, 'base64').toString());
      expect([text, ...chunks].join('\n')).not.toContain('Secret label');
    }
  });

  it('is kept by a vault backup, beside the cards and not in them', async () => {
    const file = await backup([faye('a', 'Main'), faye('b')]);
    const zip = await JSZip.loadAsync(await file.arrayBuffer());
    const { vaultLabels } = JSON.parse(await zip.file('manifest.json')!.async('string'));
    const [path] = Object.keys(vaultLabels);
    expect(vaultLabels).toEqual({ [path]: 'Main' });
    expect(await zip.file(path)!.async('string')).not.toContain('Main');

    importFromFile.mockImplementation(async (card: File) => ({ success: true, character: { id: `restored ${card.name}` } }));
    const loaded = await vaultRestoreService.loadPreview(file);
    await vaultRestoreService.restore({ ...loaded, preview: { ...loaded.preview, settings: null } });
    expect(updateCharacter.mock.calls).toEqual([[`restored ${path.split('/').pop()}`, { vaultLabel: 'Main' }]]);
  });
});
