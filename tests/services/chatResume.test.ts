import { afterEach, expect, it, vi } from 'vitest';
import { characterDb } from '../../src/db';
import { chatService } from '../../src/services/chat';

afterEach(() => vi.restoreAllMocks());

const chat = {
  id: 'older', characterId: 'card', title: 'Older', activeLeafId: null,
  createdAt: '2026-01-01', updatedAt: '2026-01-01',
};

it('remembers viewing a chat without changing its edit time', async () => {
  vi.spyOn(characterDb.chats, 'get').mockResolvedValue(chat);
  vi.spyOn(characterDb.chatNodes, 'where').mockReturnValue({
    equals: () => ({ toArray: async () => [] }),
  } as never);
  const update = vi.spyOn(characterDb.chats, 'update').mockResolvedValue(1);
  const loaded = await chatService.loadChat(chat.id);
  expect(update).toHaveBeenCalledWith(chat.id, { lastOpenedAt: expect.any(String) });
  expect(loaded?.chat.updatedAt).toBe(chat.updatedAt);
});

it('resumes the last viewed chat, falling back to the newest edit or the list', async () => {
  const newer = { ...chat, id: 'newer', updatedAt: '2026-02-01' };
  const list = vi.spyOn(chatService, 'listChats')
    .mockResolvedValueOnce([{ ...newer, lastOpenedAt: '2026-02-02' }, { ...chat, lastOpenedAt: '2026-02-03' }])
    .mockResolvedValueOnce([newer, chat])
    .mockResolvedValueOnce([]);
  expect(await chatService.lastChatId('card')).toBe('older');
  expect(list).toHaveBeenCalledWith('card');
  expect(await chatService.lastChatId('card')).toBe('newer');
  expect(await chatService.lastChatId('card')).toBeUndefined();
});
