import { afterEach, describe, expect, it, vi } from 'vitest';
import { characterDb } from '../../src/db';
import type { VaultChat, VaultChatNode } from '../../src/db/characterTypes';
import { buildChatTree, chatBranches, chatService, unmarkedBranches } from '../../src/services/chat';

afterEach(() => vi.restoreAllMocks());

let clock = 0;
const node = (id: string, parentId: string | null, branch?: VaultChatNode['branch']): VaultChatNode => ({
  id, parentId, chatId: 'chat', role: 'user', swipes: [id], activeSwipe: 0,
  createdAt: String(++clock).padStart(6, '0'), ...(branch ? { branch } : {}),
});
const outline = (nodes: VaultChatNode[], visits?: Record<string, string>) =>
  chatBranches(buildChatTree(nodes), visits).list.map((branch) => ({
    id: branch.id, parent: branch.parent?.id ?? null, split: branch.splitNumber, own: branch.nodes.map((n) => n.id).join(' '),
  }));

describe('chatBranches', () => {
  it('keeps the main chat whole and hangs each branch off the one it left', () => {
    const nodes = [
      node('m1', null), node('m2', 'm1'), node('m3', 'm2'), node('m4', 'm3'),
      node('late1', 'm3', {}), node('early1', 'm1', { name: ' Victory route ' }), node('early2', 'early1'), node('early3', 'early2'),
      node('deep1', 'early2', {}), node('deeper1', 'deep1', {}),
    ];
    const { list, byMessage } = chatBranches(buildChatTree(nodes));
    expect(outline(nodes)).toEqual([
      { id: 'm1', parent: null, split: 0, own: 'm1 m2 m3 m4' },
      { id: 'late1', parent: 'm1', split: 3, own: 'late1' },
      { id: 'early1', parent: 'm1', split: 1, own: 'early1 early2 early3' },
      { id: 'deep1', parent: 'early1', split: 3, own: 'deep1' },
      { id: 'deeper1', parent: 'deep1', split: 4, own: 'deeper1' },
    ]);
    expect(list[2].name).toBe('Victory route');
    expect(list[1].name).toBeUndefined();
    expect(byMessage.get('early3')).toBe(list[2]);
    expect(byMessage.size).toBe(nodes.length);
  });

  it('leaves the main chat short, not replaced, when the rest of it is deleted', () => {
    const nodes = [node('m1', null), node('b1', 'm1', {}), node('b2', 'b1')];
    expect(outline(nodes).map((b) => b.own)).toEqual(['m1', 'b1 b2']);
    expect(outline([...nodes, node('again', 'm1')]).map((b) => b.own)).toEqual(['m1 again', 'b1 b2']);
  });

  it('treats the oldest first message as the main chat', () => {
    expect(outline([node('a', null), node('b', null), node('c', 'b')])).toEqual([
      { id: 'a', parent: null, split: 0, own: 'a' },
      { id: 'b', parent: 'a', split: 0, own: 'b c' },
    ]);
    expect(outline([])).toEqual([]);
  });

  it('dates a branch by its own messages only', () => {
    const nodes = [node('m1', null), node('m2', 'm1'), node('b1', 'm1', {})];
    const used = (visits?: Record<string, string>) => chatBranches(buildChatTree(nodes), visits).list.map((b) => b.lastUsed);
    expect(used()).toEqual([nodes[1].createdAt, nodes[2].createdAt]);
    expect(used({ b1: '9' })).toEqual([nodes[1].createdAt, '9']);
  });

  it('ignores a mark or name that is not valid', () => {
    const bad = (id: string, branch: unknown) => ({ ...node(id, 'm1'), branch }) as VaultChatNode;
    const nodes = [node('m1', null), bad('m2', 'yes'), bad('b1', { name: 5 })];
    expect(outline(nodes).map((b) => b.own)).toEqual(['m1 m2', 'b1']);
    expect(chatBranches(buildChatTree(nodes)).list[1].name).toBeUndefined();
  });

  it('handles a very long chat', () => {
    const nodes = Array.from({ length: 10_000 }, (_, i) => node(`n${i}`, i ? `n${i - 1}` : null));
    expect(chatBranches(buildChatTree(nodes)).list[0].nodes).toHaveLength(10_000);
  });
});

it('finds older splits without marks, leaving the oldest reply on its line', () => {
  const nodes = [node('m1', null), node('m2', 'm1'), node('b1', 'm1'), node('c1', 'm1'), node('b2', 'b1'), node('d1', 'b1')];
  expect(unmarkedBranches(buildChatTree(nodes))).toEqual(['b1', 'c1', 'd1']);
  const marked = nodes.map((n) => (['b1', 'c1', 'd1'].includes(n.id) ? { ...n, branch: {} } : n));
  expect(unmarkedBranches(buildChatTree(marked))).toEqual([]);
});

describe('chatService', () => {
  const chat: VaultChat = { id: 'chat', characterId: 'card', title: 'Chat 1', activeLeafId: 'm2', createdAt: '', updatedAt: 'before' };
  function saved(nodes: VaultChatNode[]) {
    vi.spyOn(characterDb, 'transaction')
      .mockImplementation((async (...args: unknown[]) => (args.at(-1) as () => Promise<unknown>)()) as never);
    vi.spyOn(characterDb.chats, 'get').mockResolvedValue(chat);
    vi.spyOn(characterDb.chatNodes, 'get').mockImplementation((async (id: string) => nodes.find((n) => n.id === id)) as never);
    vi.spyOn(characterDb.chatNodes, 'where').mockReturnValue({ equals: () => ({ toArray: async () => nodes }) } as never);
    vi.spyOn(characterDb.chatNodes, 'add').mockResolvedValue('' as never);
    return {
      updateChat: vi.spyOn(characterDb.chats, 'update').mockResolvedValue(1),
      mark: vi.spyOn(characterDb.chatNodes, 'bulkUpdate').mockResolvedValue(1),
    };
  }
  const add = (parentId: string) => chatService.addNode('chat', parentId, 'user', 'Hi', { userName: 'User' });

  it('marks a new message as a branch only when its line already goes on', async () => {
    saved([node('m1', null), node('m2', 'm1'), node('b1', 'm2', {})]);
    expect((await add('m1'))?.branch).toEqual({});
    expect((await add('m2'))?.branch).toBeUndefined();
    expect((await add('b1'))?.branch).toBeUndefined();
  });

  it('marks the branches of an older chat once, without touching its edit time', async () => {
    const nodes = [node('m1', null), node('m2', 'm1'), node('b1', 'm1')];
    const { updateChat, mark } = saved(nodes);
    const loaded = await chatService.loadChat('chat');
    expect(mark).toHaveBeenCalledExactlyOnceWith([{ key: 'b1', changes: { branch: {} } }]);
    expect(loaded?.nodes.map((n) => n.branch)).toEqual([undefined, undefined, {}]);
    expect(updateChat).toHaveBeenCalledExactlyOnceWith('chat', { lastOpenedAt: expect.any(String) });

    vi.restoreAllMocks();
    const again = saved(loaded!.nodes);
    await chatService.loadChat('chat');
    expect(again.mark).not.toHaveBeenCalled();
  });
});

it('saves a branch name on its own, and clears it back to a bare mark', async () => {
  const update = vi.spyOn(characterDb.chatNodes, 'update').mockResolvedValue(1);
  vi.spyOn(characterDb.chatNodes, 'get').mockResolvedValue(undefined as never);
  await chatService.renameBranch('d', ' Victory ');
  await chatService.renameBranch('d', '  ');
  expect(update.mock.calls).toEqual([['d', { branch: { name: 'Victory' } }], ['d', { branch: {} }]]);
});
