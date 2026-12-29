import { beforeEach, describe, expect, it, vi } from 'vitest';
import JSZip from 'jszip';
import type { Character, CharacterVaultSettings, VaultLorebook } from '../../src/db/characterTypes';

const attach = vi.fn(async () => undefined);
const writeEmbeddedToVault = vi.fn(async () => undefined);
const getCharacter = vi.fn();
const saveCustomContext = vi.fn(async () => undefined);
const importFromFile = vi.fn();
const createLorebook = vi.fn();

vi.mock('../../src/db/CharacterDatabase', () => ({
  characterDb: { setFavorite: vi.fn(async () => undefined), createLorebook, getCharacter },
}));

vi.mock('../../src/services/CharacterImportService', () => ({
  characterImportService: { importFromFile },
}));

vi.mock('../../src/services/CustomContextService', () => ({
  customContextService: { save: saveCustomContext },
}));

vi.mock('../../src/services/LorebookAttachmentService', () => ({
  lorebookAttachmentService: { attach, writeEmbeddedToVault },
}));

const { CharacterExportService } = await import('../../src/services/CharacterExportService');
const { buildSettingsBackup } = await import('../../src/services/SettingsBackupService');
const { vaultRestoreService } = await import('../../src/services/VaultRestoreService');

function makeCharacter(id: string, name: string): Character {
  return {
    id,
    name,
    imageData: '',
    thumbnailData: '',
    version: 1,
    createdAt: '2020-01-01T00:00:00.000Z',
    updatedAt: '2020-01-01T00:00:00.000Z',
    data: {
      spec: {
        name,
        description: '',
        personality: '',
        scenario: '',
        first_mes: '',
        mes_example: '',
        system_prompt: '',
        post_history_instructions: '',
        alternate_greetings: [],
        physical_description: '',
      },
      extensions: {},
    },
  };
}

function makeLorebook(id: string, name: string): VaultLorebook {
  return {
    id,
    name,
    tags: [],
    book: { name, entries: [], extensions: {} },
    version: 1,
    createdAt: '2020-01-01T00:00:00.000Z',
    updatedAt: '2020-01-01T00:00:00.000Z',
  };
}

const savedSettings: CharacterVaultSettings = {
  id: 'app-settings',
  ui: { theme: 'dark', editorFontSize: 16, sidebarWidth: 280 },
  version: 1,
};

async function exportVault(links: Record<string, string[]>): Promise<File> {
  const result = await new CharacterExportService().exportFullVaultAsZip(
    [makeCharacter('a', 'Ada'), makeCharacter('b', 'Bram'), makeCharacter('c', 'Cole')],
    [makeLorebook('book-1', 'World'), makeLorebook('book-2', 'Other')],
    buildSettingsBackup(savedSettings, false),
    { linkedCharacterIdsByLorebook: links },
  );
  return new File([result.blob as Blob], 'backup.zip');
}

describe('vault backup lorebook links', () => {
  beforeEach(() => {
    attach.mockClear();
    writeEmbeddedToVault.mockClear();
    saveCustomContext.mockClear();
    getCharacter.mockReset();
    importFromFile.mockReset();
    createLorebook.mockReset();
  });

  it('lists links by zip path and leaves out links to missing items', async () => {
    const file = await exportVault({ 'book-1': ['a', 'b', 'gone'], 'book-gone': ['c'] });
    const zip = await JSZip.loadAsync(await file.arrayBuffer());
    const manifest = JSON.parse(await zip.file('manifest.json')!.async('string'));
    expect(manifest.links).toHaveLength(2);
    for (const link of manifest.links) {
      expect(zip.file(link.character)).not.toBeNull();
      expect(link.lorebook).toMatch(/^lorebooks\/World\.json$/);
    }
  });

  it('leaves links out when nothing is linked', async () => {
    const file = await exportVault({});
    const zip = await JSZip.loadAsync(await file.arrayBuffer());
    const manifest = JSON.parse(await zip.file('manifest.json')!.async('string'));
    expect(manifest).not.toHaveProperty('links');
  });

  it('links restored characters to their restored lorebooks', async () => {
    const file = await exportVault({ 'book-1': ['a', 'c'] });
    importFromFile.mockImplementation(async (input: File) => ({
      success: true,
      character: makeCharacter(`new-${input.name}`, input.name),
    }));
    createLorebook.mockImplementation(async (input: { name: string }) =>
      makeLorebook(`new-${input.name}`, input.name),
    );

    const loaded = await vaultRestoreService.loadPreview(file);
    await vaultRestoreService.restore({ ...loaded, preview: { ...loaded.preview, settings: null } });

    const calls = (attach.mock.calls as unknown as [string, string][])
      .map(([characterId, lorebookId]) => `${characterId}>${lorebookId}`)
      .sort();
    expect(calls).toEqual(['new-ada.json>new-World', 'new-cole.json>new-World']);
  });

  it('copies one linked card book into the vault book after every link is in place', async () => {
    const file = await exportVault({ 'book-1': ['a', 'b', 'c'] });
    importFromFile.mockImplementation(async (input: File) => ({
      success: true,
      character: makeCharacter(`new-${input.name}`, input.name),
    }));
    createLorebook.mockImplementation(async (input: { name: string }) =>
      makeLorebook(`new-${input.name}`, input.name),
    );
    const embedded = { name: 'World', entries: [], extensions: {} };
    getCharacter.mockImplementation(async (id: string) => {
      const character = makeCharacter(id, id);
      if (id !== 'new-ada.json') character.data.characterBook = embedded;
      return character;
    });

    const loaded = await vaultRestoreService.loadPreview(file);
    await vaultRestoreService.restore({ ...loaded, preview: { ...loaded.preview, settings: null } });

    expect(attach).toHaveBeenCalledTimes(3);
    expect(writeEmbeddedToVault).toHaveBeenCalledTimes(1);
    const [lorebookId, book, , exceptId] = writeEmbeddedToVault.mock.calls[0] as unknown as [string, unknown, string, string];
    expect(lorebookId).toBe('new-World');
    expect(book).toBe(embedded);
    expect(exceptId).not.toBe('new-ada.json');
    expect(Math.max(...attach.mock.invocationCallOrder)).toBeLessThan(writeEmbeddedToVault.mock.invocationCallOrder[0]);
  });

  it('keeps the vault book when the linked card has its own entries', async () => {
    const file = await exportVault({ 'book-1': ['a', 'b'] });
    importFromFile.mockImplementation(async (input: File) => ({
      success: true,
      character: makeCharacter(`new-${input.name}`, input.name),
    }));
    const entry = (content: string) => ({
      id: 0, keys: ['harbor'], content, extensions: {}, enabled: true, insertion_order: 100,
    });
    createLorebook.mockImplementation(async (input: { name: string }) => ({
      ...makeLorebook(`new-${input.name}`, input.name),
      book: { name: input.name, entries: [entry('Vault text')], extensions: {} },
    }));
    getCharacter.mockImplementation(async (id: string) => {
      const character = makeCharacter(id, id);
      const content = id === 'new-ada.json' ? 'Card text' : 'Vault text';
      character.data.characterBook = { name: 'Own', entries: [entry(content)], extensions: { from: id } };
      return character;
    });

    const loaded = await vaultRestoreService.loadPreview(file);
    await vaultRestoreService.restore({ ...loaded, preview: { ...loaded.preview, settings: null } });

    expect(attach).toHaveBeenCalledTimes(2);
    expect(writeEmbeddedToVault).toHaveBeenCalledTimes(1);
    expect((writeEmbeddedToVault.mock.calls[0] as unknown[])[3]).toBe('new-bram.json');
  });

  it('skips links whose card failed to restore', async () => {
    const file = await exportVault({ 'book-1': ['a'] });
    importFromFile.mockResolvedValue({ success: false, error: 'bad card' });
    createLorebook.mockImplementation(async (input: { name: string }) => makeLorebook('x', input.name));

    const loaded = await vaultRestoreService.loadPreview(file);
    await vaultRestoreService.restore({ ...loaded, preview: { ...loaded.preview, settings: null } });
    expect(attach).not.toHaveBeenCalled();
  });

  it('restores lorebook names from the book, not the zip file name', async () => {
    const result = await new CharacterExportService().exportFullVaultAsZip(
      [],
      [makeLorebook('1', 'Kingdom: Lore?'), makeLorebook('2', 'Dup'), makeLorebook('3', 'Dup')],
      buildSettingsBackup(savedSettings, false),
    );
    createLorebook.mockImplementation(async (input: { name: string }) => makeLorebook('x', input.name));

    const loaded = await vaultRestoreService.loadPreview(new File([result.blob as Blob], 'backup.zip'));
    await vaultRestoreService.restore({ ...loaded, preview: { ...loaded.preview, settings: null } });

    const names = createLorebook.mock.calls.map(([input]) => (input as { name: string }).name).sort();
    expect(names).toEqual(['Dup', 'Dup', 'Kingdom: Lore?']);
  });

  it('falls back to the file name for World Info files without a name inside', async () => {
    const zip = new JSZip();
    zip.file('lorebooks/Old World.json', JSON.stringify({ entries: { 0: { uid: 0, key: ['a'], content: 'A' } } }));
    createLorebook.mockImplementation(async (input: { name: string }) => makeLorebook('x', input.name));

    const loaded = await vaultRestoreService.loadPreview(
      new File([await zip.generateAsync({ type: 'blob' })], 'backup.zip'),
    );
    await vaultRestoreService.restore(loaded);
    expect((createLorebook.mock.calls[0][0] as { name: string }).name).toBe('Old World');
  });

  it('keeps vault lorebook tags through backup and restore', async () => {
    const tagged = { ...makeLorebook('1', 'World'), tags: ['fantasy', 'map'] };
    const result = await new CharacterExportService().exportFullVaultAsZip(
      [],
      [tagged, makeLorebook('2', 'Plain')],
      buildSettingsBackup(savedSettings, false),
    );
    const file = new File([result.blob as Blob], 'backup.zip');
    const zip = await JSZip.loadAsync(await file.arrayBuffer());
    const manifest = JSON.parse(await zip.file('manifest.json')!.async('string'));
    expect(manifest.lorebookTags).toEqual({ 'lorebooks/World.json': ['fantasy', 'map'] });

    createLorebook.mockImplementation(async (input: { name: string }) => makeLorebook('x', input.name));
    const loaded = await vaultRestoreService.loadPreview(file);
    await vaultRestoreService.restore({ ...loaded, preview: { ...loaded.preview, settings: null } });

    const tagsByName = Object.fromEntries(
      createLorebook.mock.calls.map(([input]) => {
        const { name, tags } = input as { name: string; tags?: string[] };
        return [name, tags];
      }),
    );
    expect(tagsByName).toEqual({ World: ['fantasy', 'map'], Plain: undefined });
  });

  it('leaves lorebookTags out when no lorebook has tags', async () => {
    const file = await exportVault({});
    const zip = await JSZip.loadAsync(await file.arrayBuffer());
    const manifest = JSON.parse(await zip.file('manifest.json')!.async('string'));
    expect(manifest).not.toHaveProperty('lorebookTags');
  });

  it('keeps custom context notes for cards and lorebooks', async () => {
    const result = await new CharacterExportService().exportFullVaultAsZip(
      [makeCharacter('a', 'Ada'), makeCharacter('b', 'Bram')],
      [makeLorebook('book-1', 'World')],
      buildSettingsBackup(savedSettings, false),
      {
        characterCustomContext: { a: { content: 'Ada notes', enabled: false }, gone: { content: 'x', enabled: true } },
        lorebookCustomContext: { 'book-1': { content: 'World notes', enabled: true } },
      },
    );
    const file = new File([result.blob as Blob], 'backup.zip');
    const zip = await JSZip.loadAsync(await file.arrayBuffer());
    const manifest = JSON.parse(await zip.file('manifest.json')!.async('string'));
    expect(Object.keys(manifest.customContext).sort()).toEqual(['characters/ada.json', 'lorebooks/World.json']);

    importFromFile.mockImplementation(async (input: File) => ({
      success: true,
      character: makeCharacter(`new-${input.name}`, input.name),
    }));
    createLorebook.mockImplementation(async (input: { name: string }) =>
      makeLorebook(`new-${input.name}`, input.name),
    );
    const loaded = await vaultRestoreService.loadPreview(file);
    await vaultRestoreService.restore({ ...loaded, preview: { ...loaded.preview, settings: null } });

    expect(saveCustomContext.mock.calls).toEqual(
      expect.arrayContaining([
        ['new-ada.json', { content: 'Ada notes', enabled: false }, 'character'],
        ['new-World', { content: 'World notes', enabled: true }, 'lorebook'],
      ]),
    );
    expect(saveCustomContext).toHaveBeenCalledTimes(2);
  });

  it('leaves customContext out when there are no notes', async () => {
    const file = await exportVault({});
    const zip = await JSZip.loadAsync(await file.arrayBuffer());
    const manifest = JSON.parse(await zip.file('manifest.json')!.async('string'));
    expect(manifest).not.toHaveProperty('customContext');
  });
});
