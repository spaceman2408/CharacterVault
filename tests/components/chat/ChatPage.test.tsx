// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import type { Character, VaultChatNode } from '../../../src/db/characterTypes';
import { ChatPage } from '../../../src/pages/chat/ChatPage';
import { chatService } from '../../../src/services/chat';
import { characterSettingsService } from '../../../src/services/CharacterSettingsService';

vi.mock('dexie-react-hooks', () => ({ useLiveQuery: (_query: unknown, _deps: unknown, initial: unknown) => initial }));
vi.mock('../../../src/pages/chat/ChatPageHeader', () => ({ ChatPageHeader: () => null }));
vi.mock('../../../src/pages/chat/chatOpening', async (original) => {
  const node = (id: string, parentId: string | null, role: string, swipes: string[]) =>
    ({ id, parentId, chatId: 'chat', role, userName: 'User', swipes, activeSwipe: swipes.length - 1, createdAt: id }) as VaultChatNode;
  const character = { id: 'char', name: 'Marlow', data: { spec: { name: 'Marlow' } } } as unknown as Character;
  const chat = { id: 'chat', characterId: 'char', title: 'Chat 1', activeLeafId: 'c', createdAt: '', updatedAt: '' };
  const nodes = [node('a', null, 'character', ['Hi.']), node('b', 'a', 'user', ['Hello.']), node('c', 'b', 'character', ['One', 'Two'])];
  const opening = Promise.resolve({ character, loaded: { chat, nodes }, settingsRow: undefined, attached: [], portraits: new Map() });
  return { ...(await original<object>()), openChat: () => opening, releaseOpening: () => undefined };
});

Element.prototype.scrollIntoView = vi.fn();

let setActiveSwipe: ReturnType<typeof vi.spyOn>;

beforeEach(async () => {
  vi.stubGlobal('ResizeObserver', class { observe() {} disconnect() {} });
  vi.stubGlobal('CSS', { escape: (text: string) => text });
  setActiveSwipe = vi.spyOn(chatService, 'setActiveSwipe').mockResolvedValue(undefined);
  await act(async () => {
    render(
      <MemoryRouter initialEntries={['/chat/char/chat']}>
        <Routes><Route path="/chat/:characterId/:chatId" element={<ChatPage />} /></Routes>
      </MemoryRouter>,
    );
  });
});

afterEach(() => {
  cleanup();
  localStorage.clear();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

const left = () => act(async () => void fireEvent.keyDown(document.body, { key: 'ArrowLeft' }));

it('swipes the latest reply with the arrow keys', async () => {
  await left();
  expect(setActiveSwipe).toHaveBeenCalledWith('c', 0);
});

it('leaves the reply alone while a popup is open', async () => {
  const popup = document.body.appendChild(document.createElement('div'));
  popup.setAttribute('role', 'alertdialog');
  popup.setAttribute('aria-modal', 'true');
  await left();
  popup.remove();
  expect(setActiveSwipe).not.toHaveBeenCalled();
});

it('leaves the reply alone while it is being edited', async () => {
  fireEvent.click(screen.getAllByRole('button', { name: 'Edit' }).at(-1)!);
  await left();
  expect(setActiveSwipe).not.toHaveBeenCalled();
});

it('generates nothing while a message is being edited', async () => {
  const addNode = vi.spyOn(chatService, 'addNode').mockResolvedValue(null);
  const box = screen.getByRole('textbox', { name: 'Message' });
  const names = ['Send', 'Impersonate', 'Guide reply', 'Guide swipe', 'Guide regenerate', 'Regenerate', 'Continue'];
  const off = () => names.map((name) => screen.getByRole<HTMLButtonElement>('button', { name }).disabled);
  fireEvent.change(box, { target: { value: 'Too soon' } });
  expect(off()).toEqual(names.map(() => false));

  fireEvent.click(screen.getAllByRole('button', { name: 'Edit' })[1]);
  expect(off()).toEqual(names.map(() => true));
  expect(screen.getByRole<HTMLButtonElement>('button', { name: 'Next swipe' }).disabled).toBe(true);
  expect(screen.getByRole<HTMLButtonElement>('button', { name: 'Save and regenerate the reply' }).disabled).toBe(false);
  const readAI = vi.spyOn(characterSettingsService, 'getAISettings');
  await act(async () => void fireEvent.keyDown(box, { key: 'Enter' }));
  await act(async () => void fireEvent.keyDown(document.body, { key: 'ArrowRight' }));
  expect(readAI).not.toHaveBeenCalled();
  expect(addNode).not.toHaveBeenCalled();

  fireEvent.click(screen.getAllByRole('button', { name: 'Edit' }).at(-1)!);
  expect(screen.getByRole<HTMLButtonElement>('button', { name: 'Save and regenerate the reply' }).disabled).toBe(true);

  for (const button of screen.getAllByRole('button', { name: 'Cancel edit' })) fireEvent.click(button);
  expect(off()).toEqual(names.map(() => false));
});

it('keeps the typed message when it could not be sent', async () => {
  vi.spyOn(chatService, 'loadChanges').mockResolvedValue(null);
  vi.spyOn(chatService, 'addNode').mockResolvedValue(null);
  const box = screen.getByRole('textbox', { name: 'Message' }) as HTMLTextAreaElement;
  fireEvent.change(box, { target: { value: 'Do not lose me' } });
  await act(async () => void fireEvent.click(screen.getByRole('button', { name: 'Send' })));
  expect(box.value).toBe('Do not lose me');
});

it('keeps the guide in the box, and recovers text that was cleared', async () => {
  const box = screen.getByRole<HTMLTextAreaElement>('textbox', { name: 'Message' });
  expect(screen.queryByRole('button', { name: 'Guide reply' })).toBeNull();
  fireEvent.change(box, { target: { value: 'She lies' } });
  await act(async () => void fireEvent.click(screen.getByRole('button', { name: 'Guide regenerate' })));
  expect(box.value).toBe('She lies');
  fireEvent.click(screen.getByRole('button', { name: 'Clear' }));
  expect(box.value).toBe('');
  fireEvent.change(box, { target: { value: 'Half a thought' } });
  fireEvent.click(screen.getByRole('button', { name: 'Recover text' }));
  fireEvent.click(screen.getByRole('button', { name: 'She lies' }));
  expect(box.value).toBe('She lies');
  fireEvent.click(screen.getByRole('button', { name: 'Recover text' }));
  expect(screen.getByRole('button', { name: 'Half a thought' })).toBeTruthy();
});
