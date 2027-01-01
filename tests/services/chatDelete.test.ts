import { afterEach, describe, expect, it, vi } from 'vitest';
import { characterDb } from '../../src/db';
import { buildChatTree, chatService, subtreeSizes } from '../../src/services/chat';
import type { VaultChatNode } from '../../src/db/characterTypes';

afterEach(() => vi.restoreAllMocks());

describe('chatService.deleteChats', () => {
  it('removes every chosen chat and its messages in one transaction', async () => {
    const transaction = vi
      .spyOn(characterDb, 'transaction')
      .mockImplementation((async (...args: unknown[]) => (args.at(-1) as () => Promise<void>)()) as never);
    const deleteNodes = vi.fn().mockResolvedValue(2);
    const anyOf = vi.fn().mockReturnValue({ delete: deleteNodes });
    vi.spyOn(characterDb.chatNodes, 'where').mockReturnValue({ anyOf } as never);
    const bulkDelete = vi.spyOn(characterDb.chats, 'bulkDelete').mockResolvedValue(undefined);

    await chatService.deleteChats(['a', 'b']);

    expect(transaction).toHaveBeenCalledTimes(1);
    expect(anyOf).toHaveBeenCalledWith(['a', 'b']);
    expect(deleteNodes).toHaveBeenCalled();
    expect(bulkDelete).toHaveBeenCalledWith(['a', 'b']);
  });

  it('does nothing when no chat is chosen', async () => {
    const transaction = vi.spyOn(characterDb, 'transaction');
    await chatService.deleteChats([]);
    expect(transaction).not.toHaveBeenCalled();
  });
});

const node = (id: string, parentId: string | null): VaultChatNode => ({
  id, parentId, chatId: 'chat', role: 'user', swipes: [id], activeSwipe: 0, createdAt: id,
});

it('counts a message and everything after it on every branch', () => {
  const sizes = subtreeSizes(buildChatTree([node('a', null), node('b', 'a'), node('c', 'b'), node('d', 'a')]));
  expect(Object.fromEntries(sizes)).toEqual({ a: 4, b: 2, c: 1, d: 1 });
});

describe('chatService.restoreNodes', () => {
  const before = { activeLeafId: 'c', previousLeafId: 'd', leafVisits: { c: '1', b: '1' } };

  function mockChat(chat: unknown) {
    vi.spyOn(characterDb, 'transaction')
      .mockImplementation((async (...args: unknown[]) => (args.at(-1) as () => Promise<unknown>)()) as never);
    vi.spyOn(characterDb.chats, 'get').mockResolvedValue(chat as never);
    return {
      put: vi.spyOn(characterDb.chatNodes, 'bulkPut').mockResolvedValue('c' as never),
      update: vi.spyOn(characterDb.chats, 'update').mockResolvedValue(1),
    };
  }

  it('returns the messages and the position, keeping visits made since', async () => {
    const { put, update } = mockChat({ id: 'chat', activeLeafId: 'a', previousLeafId: null, leafVisits: { a: '2' } });
    const nodes = [node('b', 'a'), node('c', 'b')];
    const state = await chatService.restoreNodes('chat', nodes, before);
    expect(state).toEqual({ activeLeafId: 'c', previousLeafId: 'd', leafVisits: { a: '2', b: '1', c: '1' } });
    expect(put).toHaveBeenCalledWith(nodes);
    expect(update).toHaveBeenCalledWith('chat', expect.objectContaining(state!));
  });

  it('writes nothing when the chat is gone', async () => {
    const { put } = mockChat(undefined);
    expect(await chatService.restoreNodes('chat', [node('b', 'a')], before)).toBeNull();
    expect(put).not.toHaveBeenCalled();
  });
});

it('puts a deleted swipe back in its place with its extras', async () => {
  let saved: VaultChatNode = {
    ...node('b', 'a'), role: 'character', swipes: ['one', 'two', 'three'], activeSwipe: 1,
    activations: [null, ['book:1'], null], reasoning: [null, 'why', 'so'],
  };
  const before = saved;
  vi.spyOn(characterDb, 'transaction')
    .mockImplementation((async (...args: unknown[]) => (args.at(-1) as () => Promise<unknown>)()) as never);
  vi.spyOn(characterDb.chatNodes, 'get').mockImplementation((async () => saved) as never);
  vi.spyOn(characterDb.chatNodes, 'update').mockImplementation((async (_id: string, patch: Partial<VaultChatNode>) => {
    saved = { ...saved, ...patch };
  }) as never);
  vi.spyOn(characterDb.chats, 'update').mockResolvedValue(1);

  await chatService.deleteSwipe('b', 1);
  expect(saved.swipes).toEqual(['one', 'three']);
  await chatService.restoreSwipe(before);
  expect(saved).toEqual({ ...before, stats: [null, null, null] });
});
