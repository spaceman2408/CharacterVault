import { afterEach, expect, it, vi } from 'vitest';
import { characterDb } from '../../src/db';
import { chatService } from '../../src/services/chat';

afterEach(() => vi.restoreAllMocks());

const chat = {
  id: 'older', characterId: 'card', title: 'Older', activeLeafId: null,
  createdAt: '2026-01-01', updatedAt: '2026-01-01',
};

it('previews only active messages, using the selected swipe and saved speaker names', async () => {
  vi.spyOn(chatService, 'listChats').mockResolvedValue([
    { ...chat, activeLeafId: 'reply' },
    { ...chat, id: 'empty' },
    { ...chat, id: 'other', activeLeafId: 'mine' },
    { ...chat, id: 'missing', activeLeafId: 'gone' },
  ]);
  const node = { parentId: null, userName: 'Sam', createdAt: chat.createdAt };
  const read = vi.spyOn(characterDb.chatNodes, 'bulkGet').mockResolvedValue([
    { ...node, id: 'reply', chatId: chat.id, role: 'character', swipes: ['old', '*{{char}} waves.*\nHi {{user}}!'], activeSwipe: 1 },
    { ...node, id: 'mine', chatId: 'other', role: 'user', swipes: ['Hello'], activeSwipe: 0 },
    undefined,
  ]);
  const rows = await chatService.listChatPreviews('card', 'Ava');
  expect(read).toHaveBeenCalledWith(['reply', 'mine', 'gone']);
  expect(rows.map(row => row.preview)).toEqual([
    { speaker: 'Ava', text: 'Ava waves. Hi Sam!' },
    undefined,
    { speaker: 'Sam', text: 'Hello' },
    undefined,
  ]);
});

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
