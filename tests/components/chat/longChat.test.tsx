// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import type { Character, VaultChatNode } from '../../../src/db/characterTypes';
import { ChatPage } from '../../../src/pages/chat/ChatPage';
import { chatService } from '../../../src/services/chat';
import { saveUnsavedSummary } from '../../../src/utils/chatUnsentText';

const { nodes } = vi.hoisted(() => ({ nodes: [] as VaultChatNode[] }));

vi.mock('dexie-react-hooks', () => ({ useLiveQuery: (_query: unknown, _deps: unknown, initial: unknown) => initial }));
vi.mock('../../../src/pages/chat/ChatPageHeader', () => ({
  ChatPageHeader: ({ children }: { children: React.ReactNode }) => <header>{children}</header>,
}));
vi.mock('../../../src/pages/chat/chatOpening', async (original) => {
  const character = { id: 'char', name: 'Marlow', data: { spec: { name: 'Marlow' } } } as unknown as Character;
  const chat = { id: 'chat', characterId: 'char', title: 'Chat 1', activeLeafId: 'm249', createdAt: '', updatedAt: '' };
  let opening: Promise<unknown> | undefined;
  return {
    ...(await original<object>()),
    openChat: () => (opening ??= Promise.resolve({ character, loaded: { chat, nodes: [...nodes] }, settingsRow: undefined, attached: [], portraits: new Map() })),
    releaseOpening: () => { opening = undefined; },
  };
});

const node = (i: number, parent = i - 1, id = `m${i}`) =>
  ({
    id, parentId: parent < 0 ? null : `m${parent}`, chatId: 'chat', role: i % 2 ? 'user' : 'character', userName: 'User',
    swipes: [`text ${id}`], activeSwipe: 0, createdAt: String(i).padStart(4, '0'),
  }) as VaultChatNode;

const open = () => act(async () => {
  render(
    <MemoryRouter initialEntries={['/chat/char/chat']}>
      <Routes><Route path="/chat/:characterId/:chatId" element={<ChatPage />} /></Routes>
    </MemoryRouter>,
  );
});

beforeEach(() => {
  nodes.splice(0, nodes.length, ...Array.from({ length: 250 }, (_, i) => node(i)));
  vi.stubGlobal('ResizeObserver', class { observe() {} disconnect() {} });
  vi.stubGlobal('CSS', { escape: (text: string) => text });
  vi.stubGlobal('matchMedia', () => ({ matches: true, addEventListener() {}, removeEventListener() {} }));
  Element.prototype.scrollIntoView = vi.fn();
});

afterEach(() => {
  cleanup();
  localStorage.clear();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

const shown = () => [...document.querySelectorAll('[data-message]')].map((el) => el.getAttribute('data-message'));
const earlier = () => screen.queryByRole('button', { name: 'Show earlier messages' });

it('draws the latest messages first and the rest on request', async () => {
  await open();
  expect([shown().length, shown()[0], shown().at(-1)]).toEqual([100, 'm150', 'm249']);
  fireEvent.click(earlier()!);
  expect([shown().length, shown()[0]]).toEqual([200, 'm50']);
  fireEvent.click(earlier()!);
  expect([shown().length, shown()[0]]).toEqual([250, 'm0']);
  expect(earlier()).toBeNull();
});

it('goes back to the latest messages after undoing a large delete', async () => {
  vi.spyOn(chatService, 'deleteNodes').mockResolvedValue(undefined as never);
  vi.spyOn(chatService, 'restoreNodes').mockImplementation(async (_id, _nodes, before) => ({ ...before, activeLeafId: 'm249' }) as never);
  await open();
  fireEvent.click(earlier()!);
  const target = document.querySelector('[data-message="m120"]')!;
  fireEvent.click(target.querySelector('[aria-label="Delete this and all messages after"]')!);
  await act(async () => void fireEvent.click(screen.getByRole('button', { name: 'Delete 130 messages' })));
  expect([shown().length, shown().at(-1)]).toEqual([100, 'm119']);
  await act(async () => void fireEvent.click(screen.getByRole('button', { name: 'Undo' })));
  expect([shown().length, shown().at(-1)]).toEqual([100, 'm249']);
});

it('reaches back to an unsaved summary so it can be finished', async () => {
  saveUnsavedSummary('chat', 'm10', 'm80', 'Half a summary');
  await open();
  expect(shown()[0]).toBe('m80');
  expect(screen.getByDisplayValue('Half a summary')).toBeTruthy();
});

it('reaches back to a summary opened from the Branches panel', async () => {
  nodes[140] = { ...nodes[140], summary: { startId: 'm5', text: 'Early on.' } };
  nodes.push(node(50, 49, 'twig'), node(100, 99, 'a-twig'));
  vi.spyOn(chatService, 'setActiveLeaf').mockResolvedValue(undefined as never);
  await open();
  expect(document.querySelector('[data-summary="m140"]')).toBeNull();
  fireEvent.click(screen.getByRole('button', { name: 'Branches' }));
  await act(async () => void fireEvent.click(screen.getAllByRole('button', { name: /View messages/ })[1]));
  expect(document.querySelector('[data-summary="m140"]')).not.toBeNull();
  expect(shown()).toContain('m50');
});
