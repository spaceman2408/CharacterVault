// @vitest-environment jsdom
import { act, cleanup, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { characterDb } from '../../../src/db/CharacterDatabase';
import { DEFAULT_SETTINGS, type Character, type VaultChatNode } from '../../../src/db/characterTypes';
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
  vi.spyOn(chatService, 'addNode').mockImplementation(async (_chat, parentId, role, text) => node('new', parentId, role, text));
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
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
