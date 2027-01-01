import { describe, afterEach, expect, it, vi } from 'vitest';
import { characterDb } from '../../src/db';
import { chatService } from '../../src/services/chat';
import { firstMessageTitle, nextChatTitle } from '../../src/services/chat/ChatService';

afterEach(() => vi.restoreAllMocks());

const chat = {
  id: 'older', characterId: 'card', title: 'Older', activeLeafId: null,
  createdAt: '2026-01-01', updatedAt: '2026-01-01',
};

function mockCounts(counts: Record<string, number>) {
  vi.spyOn(characterDb.chatNodes, 'where').mockReturnValue({
    equals: (id: string) => ({ count: async () => counts[id] ?? 0 }),
  } as never);
}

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
  mockCounts({});
  const rows = await chatService.listChatPreviews('card', 'Ava');
  expect(read).toHaveBeenCalledWith(['reply', 'mine', 'gone']);
  expect(rows.map(row => row.preview)).toEqual([
    { speaker: 'Ava', text: 'Ava waves. Hi Sam!' },
    undefined,
    { speaker: 'Sam', text: 'Hello' },
    undefined,
  ]);
});

it('counts messages and names the persona locked to a chat, else the one last written with', async () => {
  vi.spyOn(chatService, 'listChats').mockResolvedValue([
    { ...chat, id: 'locked', activeLeafId: 'a', personaId: 'kai' },
    { ...chat, id: 'unlocked', activeLeafId: 'b' },
    { ...chat, id: 'deleted', activeLeafId: 'c', personaId: 'gone' },
    { ...chat, id: 'empty' },
  ]);
  const node = { chatId: 'x', parentId: null, role: 'character', userName: 'Sam', createdAt: chat.createdAt, swipes: ['Hi'], activeSwipe: 0 } as const;
  vi.spyOn(characterDb.chatNodes, 'bulkGet').mockResolvedValue(
    ['a', 'b', 'c'].map(id => ({ ...node, swipes: ['Hi'], id })),
  );
  vi.spyOn(characterDb.settings, 'get').mockResolvedValue({
    chat: { personaLibrary: { version: 1, activeId: 'me', items: [
      { id: 'me', name: 'Me', description: '' }, { id: 'kai', name: 'Kai', description: '' },
    ] } },
  } as never);
  mockCounts({ locked: 12, unlocked: 1 });
  const rows = await chatService.listChatPreviews('card', 'Ava');
  expect(rows.map(row => [row.messageCount, row.persona])).toEqual([[12, 'Kai'], [1, 'Sam'], [0, 'Sam'], [0, undefined]]);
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

it('numbers a new chat past every existing one', () => {
  const titled = (...titles: string[]) => nextChatTitle(titles.map(title => ({ title })));
  expect(titled()).toBe('Chat 1');
  expect(titled('Chat 2', 'Chat 3')).toBe('Chat 4');
  expect(titled('Rooftop', 'Chat 12', 'Chat 7 copy')).toBe('Chat 13');
});

describe('firstMessageTitle', () => {
  const message = (text: string, role: 'user' | 'character' = 'user') => ({
    id: text, chatId: 'chat', parentId: null, role, swipes: [text], activeSwipe: 0, createdAt: '',
  });
  const title = (text: string, chatTitle = 'Chat 2', before = [message('Hi.', 'character')]) =>
    firstMessageTitle({ title: chatTitle }, before, message(text), { char: 'Faye', user: 'Sam' });

  it('uses the first message, without formatting and cut at a word', () => {
    expect(title('*waves* Hello, {{char}}!')).toBe('waves Hello, Faye!');
    expect(title('I push open the tavern door and look around for anyone I know.')).toBe('I push open the tavern door and look around for…');
  });

  it('leaves a name you chose, and a chat you already wrote in', () => {
    expect(title('Hello', 'My chat')).toBeUndefined();
    expect(title('Hello', 'Chat 2', [message('Earlier')])).toBeUndefined();
  });
});
