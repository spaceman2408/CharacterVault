import { afterEach, expect, it, vi } from 'vitest';

vi.mock('../../src/utils/thumbnail', () => ({ generatePortraitThumbnail: vi.fn(async () => 'data:image/webp;base64,T') }));

const { generatePortraitThumbnail } = await import('../../src/utils/thumbnail');
const { characterDb } = await import('../../src/db/CharacterDatabase');
const { activatePersona, commitPersonas, ensurePersonaThumbnails, savePersona } = await import('../../src/services/chat/personaVault');
const { characterSettingsService } = await import('../../src/services/CharacterSettingsService');
const { DEFAULT_CHARACTER_VAULT_SETTINGS } = await import('../../src/db/characterTypes');

const portrait = 'data:image/png;base64,' + 'A'.repeat(200);

afterEach(() => vi.restoreAllMocks());

function runTransactions() {
  vi.spyOn(characterDb, 'transaction').mockImplementation((async (...args: unknown[]) => (args.at(-1) as () => unknown)()) as never);
}

it('includes every nested settings table when creating a persona without a portrait', async () => {
  runTransactions();
  vi.spyOn(characterSettingsService, 'getSettings').mockResolvedValue({ ...DEFAULT_CHARACTER_VAULT_SETTINGS, id: 'app-settings' });
  const empty = { primaryKeys: async () => [] };
  vi.spyOn(characterDb.personaPortraits, 'toCollection').mockReturnValue(empty as never);
  vi.spyOn(characterDb.thumbnails, 'where').mockReturnValue({ startsWith: () => empty } as never);
  const put = vi.spyOn(characterDb.settings, 'put').mockResolvedValue('app-settings');
  const entry = { id: 'new', name: 'Pilot', description: '' };

  await commitPersonas(current => savePersona(current, entry, false));

  const [parent, nested] = vi.mocked(characterDb.transaction).mock.calls;
  const tables = (args: unknown[]) => args.slice(1, -1).flat();
  expect(tables(parent)).toEqual(expect.arrayContaining(tables(nested)));
  expect(put.mock.calls[0][0].chat?.personaLibrary.items).toContainEqual(expect.objectContaining(entry));
});

it('stores a smaller thumbnail for personas with a portrait', async () => {
  runTransactions();
  vi.spyOn(characterDb.personaPortraits, 'get').mockImplementation((async (id: string) => (id === 'a' ? portrait : undefined)) as never);
  const put = vi.spyOn(characterDb.thumbnails, 'put').mockResolvedValue('a');
  await ensurePersonaThumbnails(['a', 'none']);
  expect(put).toHaveBeenCalledOnce();
  expect(put).toHaveBeenCalledWith({ image: 'data:image/webp;base64,T' }, 'persona:a');
});

it('uses the newest portrait when it is replaced while the thumbnail is made', async () => {
  runTransactions();
  const newer = portrait + 'B';
  vi.spyOn(characterDb.personaPortraits, 'get').mockResolvedValueOnce(portrait).mockResolvedValue(newer);
  const put = vi.spyOn(characterDb.thumbnails, 'put').mockResolvedValue('a');
  const made = vi.mocked(generatePortraitThumbnail);
  made.mockClear();
  await ensurePersonaThumbnails(['a']);
  expect(made.mock.calls).toEqual([[portrait], [newer]]);
  expect(put).toHaveBeenCalledOnce();
});

it('drops thumbnails of removed or replaced portraits when settings save', async () => {
  runTransactions();
  const keys = (ids: string[]) => ({ primaryKeys: async () => ids }) as never;
  vi.spyOn(characterDb.personaPortraits, 'toCollection').mockReturnValue(keys(['a', 'b', 'gone']));
  vi.spyOn(characterDb.thumbnails, 'where').mockReturnValue({ startsWith: () => keys(['persona:a', 'persona:b', 'persona:gone']) } as never);
  vi.spyOn(characterDb.personaPortraits, 'bulkDelete').mockResolvedValue();
  vi.spyOn(characterDb.personaPortraits, 'bulkPut').mockResolvedValue('b');
  vi.spyOn(characterDb.settings, 'put').mockResolvedValue('app-settings');
  const dropped = vi.spyOn(characterDb.thumbnails, 'bulkDelete').mockResolvedValue();
  const items = [
    { id: 'a', name: 'A', description: '', avatar: portrait },
    { id: 'b', name: 'B', description: '', avatar: portrait + 'B' },
  ];
  const before = { version: 1 as const, activeId: 'a', items: [items[0], { ...items[1], avatar: portrait }] };
  const settings = { ...DEFAULT_CHARACTER_VAULT_SETTINGS, chat: { ...DEFAULT_CHARACTER_VAULT_SETTINGS.chat, personaLibrary: { ...before, items } } };
  await characterSettingsService.saveSettings(settings as never, before);
  expect(dropped).toHaveBeenCalledWith(['persona:b', 'persona:gone']);
});

it('switches the active persona without loading portraits', async () => {
  runTransactions();
  const items = [{ id: 'a', name: 'A', description: '' }, { id: 'b', name: 'B', description: '' }];
  const chat = { ...DEFAULT_CHARACTER_VAULT_SETTINGS.chat, personaLibrary: { version: 1 as const, activeId: 'a', items } };
  vi.spyOn(characterDb.settings, 'get').mockResolvedValue({ ...DEFAULT_CHARACTER_VAULT_SETTINGS, id: 'app-settings', chat } as never);
  const portraits = vi.spyOn(characterDb.personaPortraits, 'bulkGet');
  const put = vi.spyOn(characterDb.settings, 'put').mockResolvedValue('app-settings');

  await activatePersona('b');
  expect(put.mock.calls.at(-1)?.[0].chat).toMatchObject({ persona: { name: 'B' }, personaLibrary: { activeId: 'b', items } });
  expect(portraits).not.toHaveBeenCalled();
  await expect(activatePersona('gone')).rejects.toThrow('no longer exists');
});
