// @vitest-environment jsdom
import { act, cleanup, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { characterDb } from '../../../src/db/CharacterDatabase';
import { DEFAULT_GUIDE_PROMPT, DEFAULT_SETTINGS, type Character, type VaultChatNode } from '../../../src/db/characterTypes';
import type { ChatOpening } from '../../../src/pages/chat/chatOpening';
import { useChatSession } from '../../../src/pages/chat/useChatSession';
import { AIService } from '../../../src/services/AIService';
import { characterSettingsService } from '../../../src/services/CharacterSettingsService';
import { chatService, normalizeChatSettings } from '../../../src/services/chat';
import { restoredLeafState } from '../../../src/services/chat/chatTree';

vi.mock('dexie-react-hooks', () => ({ useLiveQuery: (_query: unknown, _deps: unknown, initial: unknown) => initial }));

const character = {
  id: 'char', name: 'Marlow', data: { spec: { name: 'Marlow', description: 'A keeper.' } },
} as unknown as Character;

const node = (id: string, parentId: string | null, role: VaultChatNode['role'], text: string): VaultChatNode => ({
  id, parentId, chatId: 'chat', role, userName: 'User', swipes: [text], activeSwipe: 0, createdAt: id,
});

const chat = { id: 'chat', characterId: 'char', title: 'Chat 1', activeLeafId: 'b', createdAt: '', updatedAt: '' };
const nodes = [node('a', null, 'character', 'Hi.'), node('b', 'a', 'user', 'Hello.')];

const opening: ChatOpening = {
  character, loaded: { chat, nodes }, settingsRow: undefined, attached: [], portraits: new Map(),
};

type OnChunk = (chunk: { content?: string; reasoning?: string }) => void;

const open = () => renderHook(() => useChatSession(opening, character)).result;

beforeEach(() => {
  vi.spyOn(characterSettingsService, 'getAISettings').mockResolvedValue({ ...DEFAULT_SETTINGS.ai, baseUrl: 'http://ai.test/v1', modelId: 'm' });
  vi.spyOn(characterSettingsService, 'getSamplerSettings').mockResolvedValue(DEFAULT_SETTINGS.sampler);
  vi.spyOn(characterSettingsService, 'getChatSettings').mockResolvedValue(normalizeChatSettings(undefined));
  vi.spyOn(characterDb, 'getCharacter').mockResolvedValue(character);
  vi.spyOn(characterDb.characterLorebookAttachments, 'get').mockResolvedValue(undefined);
  vi.spyOn(characterDb.lorebooks, 'bulkGet').mockResolvedValue([]);
  vi.spyOn(characterDb.chats, 'get').mockResolvedValue(chat);
  vi.spyOn(chatService, 'loadChanges').mockResolvedValue(null);
  vi.spyOn(chatService, 'renameChat').mockResolvedValue();
  vi.spyOn(chatService, 'addNode').mockImplementation(async (_chat, parentId, role, text) => node('new', parentId, role, text));
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

it('names a new chat after the first message, before the reply', async () => {
  vi.spyOn(AIService.prototype, 'chat').mockRejectedValue(new Error('offline'));
  const started = { ...opening, loaded: { chat: { ...chat, activeLeafId: 'a' }, nodes: [nodes[0]] } };
  const { result } = renderHook(() => useChatSession(started, character));
  await act(() => result.current.send('Is *anyone* there?'));
  expect(chatService.renameChat).toHaveBeenCalledExactlyOnceWith('chat', 'Is anyone there?');
  expect(result.current.chat?.title).toBe('Is anyone there?');
});

it('keeps the part of a reply that arrived before the connection dropped', async () => {
  vi.spyOn(AIService.prototype, 'chat').mockImplementation(async (_messages, _tools, onChunk?: OnChunk) => {
    onChunk?.({ content: 'The light went ' });
    onChunk?.({ content: 'out.' });
    throw new Error('network error');
  });
  const session = open();
  await act(() => session.current.generate());
  expect(chatService.addNode).toHaveBeenCalledWith('chat', 'b', 'character', 'The light went out.', expect.anything());
  expect(session.current.path.at(-1)?.swipes).toEqual(['The light went out.']);
  expect(session.current.error).toBe('The reply was cut off: network error');
});

it('saves nothing when a request fails before any text arrives', async () => {
  vi.spyOn(AIService.prototype, 'chat').mockRejectedValue(new Error('Rate limit exceeded'));
  const session = open();
  await act(() => session.current.generate());
  expect(chatService.addNode).not.toHaveBeenCalled();
  expect(session.current.error).toBe('Rate limit exceeded');
});

it('sends no request when Stop is pressed before it leaves', async () => {
  const request = vi.spyOn(AIService.prototype, 'chat');
  const session = open();
  await act(async () => {
    const reply = session.current.generate();
    session.current.stop();
    await reply;
  });
  expect(request).not.toHaveBeenCalled();
  expect(session.current.isGenerating).toBe(false);
  expect(session.current.error).toBeNull();
});

const changedElsewhere = { chat: { ...chat, activeLeafId: 'a' }, nodes: [nodes[0]] };

it('shows what another tab changed when this one is used again', async () => {
  vi.mocked(chatService.loadChanges).mockResolvedValue(changedElsewhere);
  const session = open();
  await act(async () => void window.dispatchEvent(new Event('focus')));
  expect(session.current.path.map((n) => n.id)).toEqual(['a']);
});

it('attaches a sent message to the chat as it is now, not to a message deleted in another tab', async () => {
  vi.mocked(chatService.loadChanges).mockResolvedValue(changedElsewhere);
  vi.spyOn(AIService.prototype, 'chat').mockRejectedValue(new Error('offline'));
  const session = open();
  await act(() => session.current.send('Still there?'));
  expect(chatService.addNode).toHaveBeenCalledWith('chat', 'a', 'user', 'Still there?', undefined);
});

it('drops a reply whose message was deleted in another tab, and catches up', async () => {
  vi.mocked(chatService.addNode).mockResolvedValue(null);
  vi.mocked(chatService.loadChanges).mockResolvedValue(changedElsewhere);
  vi.spyOn(AIService.prototype, 'chat').mockResolvedValue({ content: 'Too late.' } as never);
  const session = open();
  await act(() => session.current.generate());
  expect(session.current.error).toBe("This was deleted in another tab, so the reply wasn't saved.");
  expect(session.current.path.map((n) => n.id)).toEqual(['a']);
});

it('waits for the reply to finish before showing changes from another tab', async () => {
  vi.mocked(chatService.loadChanges).mockResolvedValue(changedElsewhere);
  vi.spyOn(AIService.prototype, 'chat').mockImplementation(async () => {
    window.dispatchEvent(new Event('focus'));
    expect(chatService.loadChanges).not.toHaveBeenCalled();
    return { content: 'Done.' } as never;
  });
  const session = open();
  await act(() => session.current.generate());
  expect(chatService.loadChanges).toHaveBeenCalledOnce();
});

it('reports a message as unsent when the chat was deleted in another tab', async () => {
  vi.mocked(chatService.addNode).mockResolvedValue(null);
  const request = vi.spyOn(AIService.prototype, 'chat');
  const session = open();
  let sent: boolean | undefined;
  await act(async () => {
    sent = await session.current.send('Hello?');
  });
  expect(sent).toBe(false);
  expect(request).not.toHaveBeenCalled();
  expect(session.current.error).toBe("This was deleted in another tab, so your message wasn't sent.");
});

it('asks for no reply in a chat deleted in another tab', async () => {
  vi.mocked(characterDb.chats.get).mockResolvedValue(undefined as never);
  const request = vi.spyOn(AIService.prototype, 'chat');
  const session = open();
  await act(() => session.current.generate());
  expect(request).not.toHaveBeenCalled();
  expect(session.current.error).toBe('This was deleted in another tab, so nothing was sent.');
});

it('opens a branch at its own last message, not in a branch that came off it', async () => {
  vi.spyOn(chatService, 'setActiveLeaf').mockResolvedValue(null);
  const branched = [...nodes, node('c', 'b', 'character', 'Main ends.'), { ...node('d', 'b', 'character', 'Twig.'), branch: {} }];
  const { result } = renderHook(() => useChatSession(
    { ...opening, loaded: { chat: { ...chat, activeLeafId: 'd', leafVisits: { b: '8', d: '9' } }, nodes: branched } }, character));
  await act(() => result.current.openBranch('a'));
  expect(result.current.path.map((n) => n.id)).toEqual(['a', 'b', 'c']);
  expect(chatService.setActiveLeaf).toHaveBeenCalledWith('chat', 'c', true);
});

const withBranches = [
  ...nodes, node('c', 'b', 'character', 'Main ends.'),
  { ...node('d', 'a', 'user', 'Route.'), branch: { name: 'Route' } }, node('e', 'd', 'character', 'Route ends.'),
  { ...node('f', 'd', 'character', 'Twig.'), branch: {} },
];

function openAt(activeLeafId: string) {
  vi.spyOn(chatService, 'deleteNodes').mockResolvedValue(null);
  vi.spyOn(chatService, 'restoreNodes').mockImplementation(async (_id, _nodes, before, stay) => restoredLeafState({ activeLeafId: 'c' }, before, stay));
  return renderHook(() => useChatSession({ ...opening, loaded: { chat: { ...chat, activeLeafId }, nodes: withBranches } }, character)).result;
}
const shown = (session: { current: { path: VaultChatNode[] } }) => session.current.path.map((n) => n.id).join('');

it.each(['e', 'f'])('moves to the end of the parent branch when the one being shown is deleted (%s)', async (leaf) => {
  const session = openAt(leaf);
  await act(() => session.current.deleteBranch('d'));
  expect(vi.mocked(chatService.deleteNodes).mock.calls[0][1].slice().sort()).toEqual(['d', 'e', 'f']);
  expect([shown(session), session.current.deletedCount, session.current.undoMoves]).toEqual(['abc', 3, true]);
  await act(() => session.current.undoDelete());
  expect(shown(session)).toBe(leaf === 'e' ? 'ade' : 'adf');
  expect(session.current.tree.byId.get('d')?.branch?.name).toBe('Route');
});

it('stays put when another branch is deleted, and when that is undone', async () => {
  const session = openAt('b');
  await act(() => session.current.deleteBranch('d'));
  expect([shown(session), session.current.deletedCount, session.current.undoMoves]).toEqual(['ab', 3, false]);
  expect(vi.mocked(chatService.deleteNodes).mock.calls[0][2]).toBe('b');
  await act(() => session.current.undoDelete());
  expect(chatService.restoreNodes).toHaveBeenCalledWith('chat', expect.anything(), expect.anything(), true);
  expect(shown(session)).toBe('abc');
});

it('never deletes the main chat as a branch, nor part of one', async () => {
  const session = openAt('b');
  await act(() => session.current.deleteBranch('a'));
  await act(() => session.current.deleteBranch('e'));
  expect(chatService.deleteNodes).not.toHaveBeenCalled();
});

it('shows a new branch name, and catches up when the branch is gone', async () => {
  const session = openAt('b');
  const rename = vi.spyOn(chatService, 'renameBranch').mockResolvedValue({ ...withBranches[3], branch: { name: 'New' } });
  await act(() => session.current.renameBranch('d', 'New'));
  expect(session.current.tree.byId.get('d')?.branch).toEqual({ name: 'New' });
  rename.mockResolvedValue(null);
  vi.mocked(chatService.loadChanges).mockResolvedValue(changedElsewhere);
  await act(() => session.current.renameBranch('d', 'Newer'));
  expect(shown(session)).toBe('a');
});

describe('guides', () => {
  const reply = { ...node('c', 'b', 'character', 'First.'), swipes: ['First.', 'Second.'], activeSwipe: 1, reasoning: [null, 'Because.'] };
  const openReply = () => renderHook(() => useChatSession(
    { ...opening, loaded: { chat: { ...chat, activeLeafId: 'c' }, nodes: [...nodes, reply] } }, character)).result;
  const answer = (content: string) => vi.spyOn(AIService.prototype, 'chat').mockResolvedValue({ content } as never);
  const lastMessage = (request: { mock: { calls: unknown[][] } }) => (request.mock.calls[0][0] as { content: string }[]).at(-1)?.content;

  beforeEach(() => {
    vi.spyOn(chatService, 'addSwipe').mockImplementation(async (_id, text) => ({ ...reply, swipes: [...reply.swipes, text], activeSwipe: 2 }));
    vi.spyOn(chatService, 'replaceSwipe').mockImplementation(async (_id, index, text) => ({
      ...reply, swipes: reply.swipes.map((swipe, i) => (i === index ? text : swipe)), activeSwipe: index,
    }));
  });

  it('sends the text as an instruction and never as a message', async () => {
    const request = answer('Guided.');
    const session = open();
    await act(() => session.current.guide('reply', 'She lies'));
    expect(lastMessage(request)).toBe(DEFAULT_GUIDE_PROMPT.replace('{{input}}', 'She lies'));
    expect(chatService.addNode).toHaveBeenCalledOnce();
    expect(chatService.addNode).toHaveBeenCalledWith('chat', 'b', 'character', 'Guided.', expect.anything());
  });

  it('impersonates in the chosen person, with or without text', async () => {
    vi.mocked(characterSettingsService.getChatSettings).mockResolvedValue(normalizeChatSettings({ impersonatePerson: 'third' }));
    const request = answer('User waves.');
    const session = open();
    await act(() => session.current.impersonate(''));
    expect(lastMessage(request)).toBe('Write only as User, in third person perspective from User, using third-person pronouns for User. What User does in this reply:');
  });

  it('uses its own model for guides and impersonate only', async () => {
    const guideModel = { baseUrl: 'https://smart.test/v1', modelId: 'smart' };
    vi.mocked(characterSettingsService.getChatSettings).mockResolvedValue(normalizeChatSettings({ guideModel }));
    const used: string[] = [];
    vi.spyOn(AIService.prototype, 'chat').mockImplementation(async function (this: AIService) {
      used.push((this as unknown as { config: { modelId: string } }).config.modelId);
      return { content: 'Hi.' } as never;
    });
    const session = open();
    await act(() => session.current.impersonate('wave'));
    await act(() => session.current.guide('reply', 'She lies'));
    await act(() => session.current.regenerate());
    expect(used.slice(0, 2)).toEqual(['smart', 'smart']);
    expect(used).toHaveLength(3);
    expect(used[2]).not.toBe('smart');
  });

  it('leaves impersonate as it was while guides are off', async () => {
    vi.mocked(characterSettingsService.getChatSettings).mockResolvedValue(normalizeChatSettings({ guides: false }));
    const request = answer('I wave.');
    const session = open();
    await act(() => session.current.impersonate(''));
    expect(lastMessage(request)).toMatch(/^\[Write your next reply from the point of view of User/);
  });

  it('replaces the reply being shown, and brings it back on undo', async () => {
    answer('Third.');
    const session = openReply();
    await act(() => session.current.guide('regenerate', 'She lies'));
    expect(session.current.path.at(-1)?.swipes).toEqual(['First.', 'Third.']);
    expect(session.current.canUndoReplace).toBe(true);
    await act(() => session.current.undoReplace());
    expect(chatService.replaceSwipe).toHaveBeenLastCalledWith('c', 1, 'Second.', expect.objectContaining({ reasoning: 'Because.' }), 'Third.');
    expect(session.current.path.at(-1)?.swipes).toEqual(['First.', 'Second.']);
    expect(session.current.canUndoReplace).toBe(false);
  });

  it('offers a deleted swipe back until it is restored, dismissed or a new reply starts', async () => {
    answer('Third.');
    const session = openReply();
    vi.spyOn(chatService, 'deleteSwipe').mockImplementation(async () => ({ ...reply, swipes: ['First.'], activeSwipe: 0 }));
    const restore = vi.spyOn(chatService, 'restoreSwipe').mockImplementation(async (before) => before);

    await act(() => session.current.deleteSwipe('c'));
    expect(session.current.path.at(-1)?.swipes).toEqual(['First.']);
    expect(session.current.canUndoSwipe).toBe(true);
    await act(() => session.current.undoDeleteSwipe());
    expect(restore).toHaveBeenCalledWith(expect.objectContaining({ id: 'c', activeSwipe: 1, swipes: ['First.', 'Second.'] }));
    expect(session.current.path.at(-1)?.swipes).toEqual(['First.', 'Second.']);
    expect(session.current.canUndoSwipe).toBe(false);

    await act(() => session.current.deleteSwipe('c'));
    await act(() => session.current.regenerate());
    expect(session.current.canUndoSwipe).toBe(false);
  });

  it.each(['stopped', 'cut off'])('keeps the old reply when the new one is %s', async (end) => {
    const session = openReply();
    vi.spyOn(AIService.prototype, 'chat').mockImplementation(async (_messages, _tools, onChunk?: OnChunk) => {
      onChunk?.({ content: 'Half a' });
      if (end === 'stopped') session.current.stop();
      throw new Error('gone');
    });
    await act(() => session.current.guide('regenerate', 'She lies'));
    expect(chatService.replaceSwipe).not.toHaveBeenCalled();
    expect(session.current.path.at(-1)?.swipes).toEqual(['First.', 'Second.', 'Half a']);
  });

  it('keeps the old reply when the chat was left before the new one arrived', async () => {
    let leave = () => {};
    vi.spyOn(AIService.prototype, 'chat').mockImplementation(async (_messages, _tools, onChunk?: OnChunk) => {
      onChunk?.({ content: 'Half a' });
      leave();
      return { content: 'Half a reply.' } as never;
    });
    const { result, unmount } = renderHook(() => useChatSession(
      { ...opening, loaded: { chat: { ...chat, activeLeafId: 'c' }, nodes: [...nodes, reply] } }, character));
    leave = unmount;
    await result.current.guide('regenerate', 'She lies');
    expect(chatService.replaceSwipe).not.toHaveBeenCalled();
    expect(chatService.addSwipe).toHaveBeenCalledWith('c', 'Half a', expect.anything());
  });

  it('never rewrites the greeting', async () => {
    const request = answer('No.');
    const { result } = renderHook(() => useChatSession(
      { ...opening, loaded: { chat: { ...chat, activeLeafId: 'a' }, nodes: [nodes[0]] } }, character));
    await act(() => result.current.guide('regenerate', 'Shorter'));
    await act(() => result.current.guide('swipe', 'Shorter'));
    expect(request).not.toHaveBeenCalled();
  });
});
