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
