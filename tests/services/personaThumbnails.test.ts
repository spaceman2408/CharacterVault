import { afterEach, expect, it, vi } from 'vitest';

vi.mock('../../src/utils/thumbnail', () => ({ generatePortraitThumbnail: vi.fn(async () => 'data:image/webp;base64,T') }));

const { characterDb } = await import('../../src/db/CharacterDatabase');
const { ensurePersonaThumbnails } = await import('../../src/services/chat/personaVault');
const { characterSettingsService } = await import('../../src/services/CharacterSettingsService');
const { DEFAULT_CHARACTER_VAULT_SETTINGS } = await import('../../src/db/characterTypes');

const portrait = 'data:image/png;base64,' + 'A'.repeat(200);

afterEach(() => vi.restoreAllMocks());

function runTransactions() {
  vi.spyOn(characterDb, 'transaction').mockImplementation((async (...args: unknown[]) => (args.at(-1) as () => unknown)()) as never);
}

it('stores a smaller thumbnail for personas with a portrait', async () => {
  runTransactions();
  vi.spyOn(characterDb.personaPortraits, 'get').mockImplementation((async (id: string) => (id === 'a' ? portrait : undefined)) as never);
  const put = vi.spyOn(characterDb.personaThumbnails, 'put').mockResolvedValue('a');
  await ensurePersonaThumbnails(['a', 'none']);
  expect(put).toHaveBeenCalledOnce();
  expect(put).toHaveBeenCalledWith('data:image/webp;base64,T', 'a');
});

it('drops thumbnails of removed or replaced portraits when settings save', async () => {
  runTransactions();
  const keys = (ids: string[]) => ({ primaryKeys: async () => ids }) as never;
  vi.spyOn(characterDb.personaPortraits, 'toCollection').mockReturnValue(keys(['a', 'b', 'gone']));
  vi.spyOn(characterDb.personaThumbnails, 'toCollection').mockReturnValue(keys(['a', 'b', 'gone']));
  vi.spyOn(characterDb.personaPortraits, 'bulkDelete').mockResolvedValue();
  vi.spyOn(characterDb.personaPortraits, 'bulkPut').mockResolvedValue('b');
  vi.spyOn(characterDb.settings, 'put').mockResolvedValue('app-settings');
  const dropped = vi.spyOn(characterDb.personaThumbnails, 'bulkDelete').mockResolvedValue();
  const items = [
    { id: 'a', name: 'A', description: '', avatar: portrait },
    { id: 'b', name: 'B', description: '', avatar: portrait + 'B' },
  ];
  const before = { version: 1 as const, activeId: 'a', items: [items[0], { ...items[1], avatar: portrait }] };
  const settings = { ...DEFAULT_CHARACTER_VAULT_SETTINGS, chat: { ...DEFAULT_CHARACTER_VAULT_SETTINGS.chat, personaLibrary: { ...before, items } } };
  await characterSettingsService.saveSettings(settings as never, before);
  expect(dropped).toHaveBeenCalledWith(['b', 'gone']);
});
