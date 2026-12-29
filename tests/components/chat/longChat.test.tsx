// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import type { Character, VaultChatNode } from '../../../src/db/characterTypes';
import { ChatPage } from '../../../src/pages/chat/ChatPage';
import { chatService } from '../../../src/services/chat';
import { saveUnsavedEdit, saveUnsavedSummary } from '../../../src/utils/chatUnsentText';

const { nodes } = vi.hoisted(() => ({ nodes: [] as VaultChatNode[] }));

vi.mock('dexie-react-hooks', () => ({ useLiveQuery: (_query: unknown, _deps: unknown, initial: unknown) => initial }));
vi.mock('../../../src/pages/chat/ChatPageHeader', () => ({
  ChatPageHeader: ({ children }: { children: React.ReactNode }) => <header>{children}</header>,
}));
vi.mock('../../../src/pages/chat/chatOpening', async (original) => {
  const character = { id: 'char', name: 'Marlow', data: { spec: { name: 'Marlow' } } } as unknown as Character;
  const chat = { id: 'chat', characterId: 'char', title: 'Chat 1', activeLeafId: 'm999', createdAt: '', updatedAt: '' };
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

const VIEW = 800;
const ROW = 100;
let scrolled = 0;

/** Lays the page out as columns: jsdom has no layout of its own. */
function fakeLayout() {
  const content = () => document.querySelector('main')!.firstElementChild!;
  const isColumn = (el: Element | null) => !!el && (el === content() || el.matches('[data-summary], [data-originals]'));
  const heightOf = (el: Element): number =>
    parseFloat((el as HTMLElement).style.height) || (isColumn(el) ? [...el.children].reduce((sum, child) => sum + heightOf(child), 0) : ROW);
  const topOf = (el: Element): number => {
    if (el === content()) return -scrolled;
    let top = topOf(el.parentElement!);
    for (const sibling of el.parentElement!.children) {
      if (sibling === el) break;
      top += heightOf(sibling);
    }
    return top;
  };
  const total = () => heightOf(content());
  vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(function (this: Element) {
    const placed = isColumn(this) || isColumn(this.parentElement);
    const top = placed ? topOf(this) : 0;
    const height = placed ? heightOf(this) : VIEW;
    return { top, height, bottom: top + height, left: 0, right: 0, width: 0, x: 0, y: top, toJSON: () => null };
  });
  vi.spyOn(Element.prototype, 'scrollHeight', 'get').mockImplementation(function (this: Element) { return this.tagName === 'MAIN' ? total() : 0; });
  vi.spyOn(Element.prototype, 'clientHeight', 'get').mockReturnValue(VIEW);
  vi.spyOn(Element.prototype, 'scrollTop', 'get').mockImplementation(() => scrolled);
  vi.spyOn(Element.prototype, 'scrollTop', 'set').mockImplementation(function (this: Element, value: number) {
    if (this.tagName === 'MAIN') scrolled = Math.max(0, Math.min(value, total() - VIEW));
  });
}

beforeEach(() => {
  scrolled = 0;
  nodes.splice(0, nodes.length, ...Array.from({ length: 1000 }, (_, i) => node(i)));
  vi.stubGlobal('ResizeObserver', class { observe() {} disconnect() {} });
  vi.stubGlobal('CSS', { escape: (text: string) => text });
  vi.stubGlobal('matchMedia', () => ({ matches: true, addEventListener() {}, removeEventListener() {} }));
  Element.prototype.scrollIntoView = vi.fn();
  fakeLayout();
});

afterEach(() => {
  cleanup();
  localStorage.clear();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

const shown = () => [...document.querySelectorAll('[data-message]')].map((el) => el.getAttribute('data-message'));
const scrollTo = (top: number) => {
  const main = document.querySelector('main')!;
  main.scrollTop = top;
  fireEvent.scroll(main);
};
const inView = () =>
  [...document.querySelectorAll('[data-message]')].find((el) => el.getBoundingClientRect().bottom > 0)?.getAttribute('data-message');

it('opens at the end with only the latest messages drawn', async () => {
  await open();
  expect([shown().length, shown()[0], shown().at(-1)]).toEqual([100, 'm900', 'm999']);
});

it('draws a short chat whole', async () => {
  nodes.length = 150;
  await open();
  expect(shown().length).toBe(150);
});

it('draws what is near the view wherever it is scrolled to', async () => {
  await open();
  scrollTo(0);
  expect(shown()[0]).toBe('m0');
  expect(shown().length).toBeLessThan(60);
  scrollTo(document.querySelector('main')!.scrollHeight / 2);
  expect(Number(inView()!.slice(1))).toBeGreaterThan(400);
  expect(Number(inView()!.slice(1))).toBeLessThan(600);
  expect(shown().length).toBeLessThan(60);
});

it('keeps the message being read in place when guessed heights were wrong', async () => {
  await open();
  scrollTo(scrolled - 9500);
  const [reading] = [inView()!];
  const top = () => document.querySelector(`[data-message="${reading}"]`)!.getBoundingClientRect().top;
  const before = top();
  scrollTo(scrolled - 300);
  expect(top()).toBe(before + 300);
  scrollTo(scrolled - 300);
  expect(top()).toBe(before + 600);
});

it('keeps an open editor on the page, however far away', async () => {
  await open();
  fireEvent.click(document.querySelector('[data-message="m990"] [aria-label="Edit"]')!);
  fireEvent.change(screen.getByRole('textbox', { name: 'Edit message' }), { target: { value: 'half done' } });
  scrollTo(0);
  expect(shown()).toContain('m990');
  expect(shown()).not.toContain('m980');
  expect(screen.getByDisplayValue('half done')).toBeTruthy();
});

it('scrolls past an unfinished edit without jumping to it', async () => {
  saveUnsavedEdit('chat', 'm2', 'text m2', 'left earlier');
  await open();
  scrollTo(0);
  expect(screen.getByDisplayValue('left earlier')).toBeTruthy();
  expect(Element.prototype.scrollIntoView).not.toHaveBeenCalled();
  expect(document.activeElement).toBe(document.body);
});

it('returns to the latest messages after undoing a large delete', async () => {
  vi.spyOn(chatService, 'deleteNodes').mockResolvedValue(undefined as never);
  vi.spyOn(chatService, 'restoreNodes').mockImplementation(async (_id, _nodes, before) => ({ ...before, activeLeafId: 'm999' }) as never);
  await open();
  scrollTo(0);
  const target = document.querySelector('[data-message="m10"]')!;
  fireEvent.click(target.querySelector('[aria-label="Delete this and all messages after"]')!);
  await act(async () => void fireEvent.click(screen.getByRole('button', { name: 'Delete 990 messages' })));
  expect(shown()).toHaveLength(10);
  await act(async () => void fireEvent.click(screen.getByRole('button', { name: 'Undo' })));
  expect([shown().length, shown().at(-1)]).toEqual([100, 'm999']);
});

it('opens the branches from a split far back, and stays light when one brings in a much longer branch', async () => {
  nodes.push({ ...node(500, 499, 'twig'), branch: { name: 'Twig' } });
  vi.spyOn(chatService, 'setActiveLeaf').mockResolvedValue(undefined as never);
  await open();
  scrollTo(document.querySelector('main')!.scrollHeight / 2);
  for (let i = 0; i < 20 && !shown().includes('m500'); i += 1) scrollTo(scrolled + (Number(inView()!.slice(1)) < 500 ? ROW * 5 : -ROW * 5));
  const split = (id: string) => within(document.querySelector<HTMLElement>(`[data-message="${id}"]`)!);
  expect(split('m500').queryByRole('button', { name: /(Next|Previous) branch/ })).toBeNull();
  fireEvent.click(split('m500').getByRole('button', { name: '2 branches' }));
  await act(async () => void fireEvent.click(screen.getByText('Twig')));
  expect(shown().at(-1)).toBe('twig');
  fireEvent.click(split('twig').getByRole('button', { name: '2 branches' }));
  await act(async () => void fireEvent.click(screen.getByText('Main')));
  expect(shown().at(-1)).toBe('m999');
  expect(shown().length).toBeLessThan(160);
});

it('opens at an unsaved summary and keeps it on the page', async () => {
  saveUnsavedSummary('chat', 'm10', 'm200', 'Half a summary');
  await open();
  const box = screen.getByRole('textbox', { name: 'Summary text' });
  fireEvent.change(box, { target: { value: 'More of it' } });
  scrollTo(document.querySelector('main')!.scrollHeight);
  expect(shown()).toContain('m999');
  expect(screen.getByDisplayValue('More of it')).toBe(box);
});

it('reaches back to where a branch split off, inside a summary or not', async () => {
  nodes[140] = { ...nodes[140], summary: { startId: 'm5', text: 'Early on.' } };
  nodes.push({ ...node(50, 49, 'twig'), branch: {} }, { ...node(300, 299, 'later-twig'), branch: {} });
  vi.spyOn(chatService, 'setActiveLeaf').mockResolvedValue(undefined as never);
  await open();
  expect(document.querySelector('[data-summary="m140"]')).toBeNull();
  fireEvent.click(screen.getByRole('button', { name: 'Branches' }));
  expect(shown()).not.toContain('m299');
  await act(async () => void fireEvent.click(screen.getByRole('button', { name: 'Branched at message 300 of Main' })));
  expect(shown()).toContain('m299');
  await act(async () => void fireEvent.click(screen.getByRole('button', { name: 'Branched at message 50 of Main' })));
  expect(document.querySelector('[data-summary="m140"]')).not.toBeNull();
  expect(shown()).toContain('m49');
});

it('remembers which view of the branches was used last, and closes the full one on opening a branch', async () => {
  HTMLDialogElement.prototype.showModal = function () { this.open = true; };
  HTMLDialogElement.prototype.close = function () { this.open = false; };
  nodes.push({ ...node(50, 49, 'twig'), branch: { name: 'Twig' } });
  vi.spyOn(chatService, 'setActiveLeaf').mockResolvedValue(undefined as never);
  await open();
  const full = () => document.querySelector('dialog');
  const branches = () => fireEvent.click(screen.getByRole('button', { name: 'Branches' }));
  branches();
  expect(full()).toBeNull();
  fireEvent.click(screen.getByRole('button', { name: 'Show as a tree' }));
  expect(full()).not.toBeNull();
  await act(async () => void fireEvent.click(screen.getByText('Twig')));
  expect(full()).toBeNull();
  expect(shown().at(-1)).toBe('twig');
  branches();
  expect(full()).not.toBeNull();
  fireEvent.click(screen.getByRole('button', { name: 'Show in side panel' }));
  expect(full()).toBeNull();
  expect(screen.getByRole('complementary', { name: 'Branches' })).toBeTruthy();
});

it('draws an opened summary as you scroll through it, and leaves it open', async () => {
  nodes[699] = { ...nodes[699], summary: { startId: 'm5', text: 'Nearly everything.' } };
  await open();
  act(() => scrollTo(0));
  await act(async () => void fireEvent.click(screen.getByRole('button', { name: 'Show 695 messages' })));
  expect(shown()).toContain('m5');
  expect(shown().length).toBeLessThan(160);
  const height = () => document.querySelector('main')!.scrollHeight;
  act(() => scrollTo(height() / 2));
  expect(Number(inView()!.slice(1))).toBeGreaterThan(200);
  expect(Number(inView()!.slice(1))).toBeLessThan(700);
  expect(shown().length).toBeLessThan(100);

  const reading = inView()!;
  const top = () => document.querySelector(`[data-message="${reading}"]`)!.getBoundingClientRect().top;
  const before = top();
  act(() => scrollTo(scrolled - 300));
  expect(top()).toBe(before + 300);

  act(() => scrollTo(height()));
  expect(shown().at(-1)).toBe('m999');
  expect(Number(inView()!.slice(1))).toBeGreaterThan(985);
  act(() => scrollTo(0));
  expect(shown()).toContain('m0');
  expect(screen.getAllByRole('button', { name: 'Hide 695 messages' }).length).toBeGreaterThan(0);
});
