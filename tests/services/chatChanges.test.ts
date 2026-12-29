import { afterEach, expect, it, vi } from 'vitest';
import { characterDb } from '../../src/db';
import type { VaultChat, VaultChatNode } from '../../src/db/characterTypes';
import { chatService } from '../../src/services/chat';

afterEach(() => vi.restoreAllMocks());

const chat: VaultChat = { id: 'chat', characterId: 'char', title: 'Chat 1', activeLeafId: 'b', createdAt: '', updatedAt: '' };
const node = (id: string, parentId: string | null): VaultChatNode => ({
  id, parentId, chatId: 'chat', role: 'user', swipes: [id], activeSwipe: 0, createdAt: id,
});

function saved(savedChat: VaultChat | undefined, nodes: VaultChatNode[]) {
  vi.spyOn(characterDb.chats, 'get').mockResolvedValue(savedChat as never);
  vi.spyOn(characterDb.chatNodes, 'where').mockReturnValue({ equals: () => ({ toArray: async () => nodes }) } as never);
}

it('reports nothing when only the order or the last opening differs', async () => {
  saved({ ...chat, lastOpenedAt: '2' }, [node('b', 'a'), node('a', null)]);
  expect(await chatService.loadChanges({ chat, nodes: [node('a', null), node('b', 'a')] })).toBeNull();
});

it('returns the saved chat once messages were deleted elsewhere', async () => {
  const latest = { chat: { ...chat, activeLeafId: 'a' }, nodes: [node('a', null)] };
  saved(latest.chat, latest.nodes);
  expect(await chatService.loadChanges({ chat, nodes: [node('a', null), node('b', 'a')] })).toEqual(latest);
});

it('returns nothing for a chat deleted elsewhere', async () => {
  saved(undefined, []);
  expect(await chatService.loadChanges({ chat, nodes: [node('a', null)] })).toBeNull();
});

it('saves no message after one that was deleted, or in a deleted chat', async () => {
  vi.spyOn(characterDb, 'transaction')
    .mockImplementation((async (...args: unknown[]) => (args.at(-1) as () => Promise<unknown>)()) as never);
  const add = vi.spyOn(characterDb.chatNodes, 'add').mockResolvedValue('new' as never);
  vi.spyOn(characterDb.chats, 'update').mockResolvedValue(1);
  vi.spyOn(characterDb.chatNodes, 'where').mockReturnValue({ equals: () => ({ toArray: async () => [] }) } as never);
  const getChat = vi.spyOn(characterDb.chats, 'get').mockResolvedValue(chat);
  const getNode = vi.spyOn(characterDb.chatNodes, 'get').mockResolvedValue(undefined as never);
  const send = () => chatService.addNode('chat', 'b', 'user', 'Hi', { userName: 'User' });

  expect(await send()).toBeNull();
  getNode.mockResolvedValue(node('b', null));
  getChat.mockResolvedValue(undefined as never);
  expect(await send()).toBeNull();
  expect(add).not.toHaveBeenCalled();
  getChat.mockResolvedValue(chat);
  expect((await send())?.parentId).toBe('b');
  expect(add).toHaveBeenCalledOnce();
});

it('writes over one swipe with its details, only while it still reads as expected', async () => {
  vi.spyOn(characterDb, 'transaction')
    .mockImplementation((async (...args: unknown[]) => (args.at(-1) as () => Promise<unknown>)()) as never);
  vi.spyOn(characterDb.chats, 'update').mockResolvedValue(1);
  const update = vi.spyOn(characterDb.chatNodes, 'update').mockResolvedValue(1);
  const saved = { ...node('b', 'a'), swipes: ['one', 'two'], activeSwipe: 1, reasoning: ['why one', 'why two'], activations: [['x'], ['y']] };
  vi.spyOn(characterDb.chatNodes, 'get').mockResolvedValue(saved);

  expect(await chatService.replaceSwipe('b', 0, 'new', {}, 'edited since')).toBeNull();
  expect(await chatService.replaceSwipe('b', 2, 'new')).toBeNull();
  expect(update).not.toHaveBeenCalled();
  expect(await chatService.replaceSwipe('b', 0, 'new', { activations: ['z'] }, 'one')).toMatchObject({
    swipes: ['new', 'two'], activeSwipe: 0, reasoning: [null, 'why two'], activations: [['z'], ['y']],
  });
});
