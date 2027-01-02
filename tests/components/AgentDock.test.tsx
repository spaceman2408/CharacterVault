// @vitest-environment jsdom
import { act, cleanup, createEvent, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import type { AgentRow } from '../../src/agent';

const state = vi.hoisted(() => ({
  rows: [] as AgentRow[],
  log: [] as string[],
  exists: 1,
  draft: undefined as unknown,
  modelId: 'm',
  current: null as { id: string; name: string } | null,
  createFails: false,
}));

vi.mock('../../src/agent', () => ({
  findPersonaDraft: async () => state.draft,
  discardPersonaDraft: async (id: string) => { state.log.push(`discard ${id}`); },
  useAgentRows: () => state.rows,
  requestAgentChat: (type: string, id: string, message?: string) => state.log.push(`ask ${type} ${id}${message ? `: ${message}` : ''}`),
  takeAgentMessage: () => undefined,
  dismissEndedRun: (type: string, id: string) => state.log.push(`dismiss ${type} ${id}`),
  stopAgentRun: (type: string, id: string) => state.log.push(`stop ${type} ${id}`),
}));
vi.mock('../../src/context', () => ({
  useCharacterContext: () => ({
    characterListItems: [{ id: 'a', name: 'Ada' }, { id: 'b', name: 'Bo' }],
    currentCharacter: state.current,
    settings: { ai: { modelId: state.modelId } },
    createCharacter: async ({ name }: { name: string }) => {
      if (state.createFails) throw new Error('full');
      state.log.push(`create ${name}`);
      return { id: 'new' };
    },
    openCharacter: async (id: string) => state.log.push(`open ${id}`),
  }),
  useLorebookContext: () => ({ lorebookListItems: [], currentLorebook: null, openLorebook: async () => undefined }),
}));
vi.mock('../../src/db', () => {
  const table = { where: () => ({ equals: () => ({ count: async () => state.exists }) }) };
  return { characterDb: { characters: table, lorebooks: table } };
});
vi.mock('../../src/services/chat/personaVault', () => ({
  readPersonaVault: async () => ({ items: [{ id: 'p', name: 'Pat', description: '' }] }),
  readPersonaEntry: async (id: string) => (id === 'p' ? { id } : undefined),
}));
vi.mock('dexie-react-hooks', async () => {
  const { useEffect, useState } = await import('react');
  return {
    useLiveQuery: (query: () => Promise<unknown>, deps: unknown[]) => {
      const [value, setValue] = useState<unknown>();
      // eslint-disable-next-line react-hooks/exhaustive-deps
      useEffect(() => { void query().then(setValue); }, deps);
      return value;
    },
  };
});
vi.mock('../../src/components/settings/CharacterSettingsPanel', () => ({ CharacterSettingsPanel: ({ initialTab }: { initialTab: string }) => <p>Settings: {initialTab}</p> }));
vi.mock('../../src/hooks/usePersonaThumbnails', () => ({ usePersonaThumbnails: () => new Map() }));
vi.mock('../../src/services/itemSaves', () => ({
  settleEditors: () => undefined,
  queueSave: async () => state.log.push('save typed text'),
}));
vi.mock('../../src/services/agentReviewStore', () => ({ sayItemDeleted: () => state.log.push('say deleted') }));
vi.mock('../../src/utils/chatSessionFlush', () => ({ flushChatSessions: async () => undefined }));

import { AgentDock } from '../../src/components/AgentDock';
import { setMascotShown } from '../../src/utils/mascotShown';
import { setChatLook } from '../../src/utils/chatLook';
import { AGENT_NAME } from '../../src/utils/agentName';
import { landVega } from '../../src/components/vega/flight';

const row = (ownerId: string, is: AgentRow['state'], viewed = false): AgentRow =>
  ({ ownerType: 'character', ownerId, state: is, viewed });
const show = (path = '/') => render(<MemoryRouter initialEntries={[path]}><AgentDock /></MemoryRouter>);
const button = () => screen.queryByRole('button', { name: new RegExp(`^${AGENT_NAME} sessions`) });

beforeEach(() => {
  vi.stubGlobal('ResizeObserver', class { observe() {} disconnect() {} });
  state.rows = [];
  state.log = [];
  state.exists = 1;
  state.draft = undefined;
  state.modelId = 'm';
  state.current = null;
  state.createFails = false;
  localStorage.clear();
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
  act(() => setMascotShown(true));
});

it('stays in the corner with nothing running, except in the studio', () => {
  show();
  expect(button()?.getAttribute('aria-label')).toBe(`${AGENT_NAME} sessions: Nothing running`);
  cleanup();
  state.rows = [row('a', 'working')];
  show('/ai-create');
  expect(button()).toBeNull();
});

it('when switched off, only shows for a session you are not looking at', () => {
  setMascotShown(false);
  show();
  expect(button()).toBeNull();
  cleanup();
  state.rows = [row('a', 'working', true)];
  show();
  expect(button()).toBeNull();
  cleanup();
  state.rows = [row('a', 'working', true), row('b', 'review')];
  show();
  expect(button()?.getAttribute('aria-label')).toBe(`${AGENT_NAME} sessions: 1 working · 1 to review`);
});

it('acts out what needs you first', () => {
  const actionFor = (...rows: AgentRow[]) => {
    state.rows = rows;
    const { container } = show();
    const action = container.querySelector('.vega')?.getAttribute('data-action');
    cleanup();
    return action;
  };
  expect(actionFor(row('a', 'working'))).toBe('appear');
  expect(actionFor(row('a', 'working'), row('b', 'failed'))).toBe('stop');
  expect(actionFor(row('a', 'failed'), row('b', 'review'))).toBe('wave');
  expect(actionFor(row('a', 'finished'))).toBe('idle');
});

it('says where he is when he comes out of the tour, without flying when motion is off', () => {
  show();
  act(() => landVega(new DOMRect(10, 10, 64, 64)));
  expect(screen.getByText(/right here if you need a hand/)).toBeTruthy();
});

it('hangs in the air until he has landed', () => {
  const flight = { onfinish: null as null | (() => void) };
  HTMLElement.prototype.animate = vi.fn(() => flight as unknown as Animation);
  try {
    const { container } = show();
    const pose = () => container.querySelector('.vega')?.getAttribute('data-action');
    act(() => landVega(new DOMRect(300, 10, 64, 64)));
    expect(pose()).toBe('drag');
    expect(screen.queryByText(/right here/)).toBeNull();
    act(() => flight.onfinish?.());
    expect(pose()).toBe('poke');
    expect(screen.getByText(/right here/)).toBeTruthy();
  } finally {
    Reflect.deleteProperty(HTMLElement.prototype, 'animate');
  }
});

it('goes up in stars when a bubble leaves by itself, but not when it is closed', () => {
  vi.useFakeTimers();
  const { container } = show();
  const bubble = () => container.querySelector('.vega-bubble');
  act(() => landVega(new DOMRect(10, 10, 64, 64)));
  act(() => { vi.advanceTimersByTime(8000); });
  expect(bubble()?.classList.contains('poof')).toBe(true);
  act(() => { vi.advanceTimersByTime(2000); });
  expect(bubble()).toBeNull();

  act(() => landVega(new DOMRect(10, 10, 64, 64)));
  fireEvent.click(screen.getByRole('button', { name: `Close ${AGENT_NAME}'s message` }));
  expect(bubble()?.classList.contains('leaving')).toBe(true);
  expect(bubble()?.classList.contains('poof')).toBe(false);
});

it('saves typed text before it opens an item, and stops or dismisses in place', async () => {
  state.rows = [row('a', 'working'), row('b', 'finished')];
  show();
  fireEvent.click(button()!);
  fireEvent.click(screen.getByRole('button', { name: `Stop ${AGENT_NAME} on Ada` }));
  fireEvent.click(screen.getByRole('button', { name: 'Dismiss Bo' }));
  expect(state.log).toEqual(['stop character a', 'dismiss character b']);
  state.log = [];
  fireEvent.click(screen.getByRole('button', { name: /^Ada/ }));
  await vi.waitFor(() => expect(state.log).toEqual(['ask character a', 'save typed text', 'open a']));
});

it('opens a persona in its vault, and asks before it throws a new one away', async () => {
  const entry = { id: 'n', name: 'Nova', description: '' };
  state.draft = { entry, makeActive: false };
  state.rows = [
    { ownerType: 'persona', ownerId: 'p', state: 'finished', viewed: false },
    { ownerType: 'persona', ownerId: 'n', state: 'draft', viewed: false, draft: { entry, makeActive: false } },
    { ownerType: 'persona', ownerId: 'gone', state: 'finished', viewed: false },
  ];
  show();
  fireEvent.click(button()!);
  fireEvent.click(await screen.findByRole('button', { name: /^Pat/ }));
  await vi.waitFor(() => expect(state.log).toEqual(['save typed text', 'ask persona p']));
  if (!screen.queryByRole('button', { name: /^Nova/ })) fireEvent.click(button()!);
  expect(screen.queryByRole('button', { name: /gone/ })).toBeNull();
  fireEvent.click(screen.getByRole('button', { name: 'Discard Nova' }));
  expect(state.log).not.toContain('discard n');
  fireEvent.click(screen.getByRole('button', { name: 'Discard' }));
  expect(state.log).toContain('discard n');
});

it('says so when the item is gone', async () => {
  state.exists = 0;
  state.rows = [row('b', 'finished')];
  show();
  fireEvent.click(button()!);
  fireEvent.click(screen.getByRole('button', { name: /^Bo/ }));
  await vi.waitFor(() => expect(state.log).toEqual(['dismiss character b', 'say deleted']));
});

const box = () => screen.getByRole<HTMLInputElement>('textbox', { name: `Tell ${AGENT_NAME} what you want` });
const click = () => fireEvent.click(button()!, { detail: 1 });
/** Waits until it is clear that no other click follows. */
function settled(press: () => void) {
  const faked = vi.isFakeTimers();
  if (!faked) vi.useFakeTimers();
  press();
  act(() => { vi.advanceTimersByTime(300); });
  if (!faked) vi.useRealTimers();
}
const tap = () => settled(click);
const bubble = () => screen.queryByRole('dialog', { name: AGENT_NAME });
const pass = (ms: number) => act(() => { vi.advanceTimersByTime(ms); });

it('goes away by itself, but not while you type or after you have typed', () => {
  vi.useFakeTimers();
  show();
  tap();
  expect(screen.getByText(`Hi, I'm ${AGENT_NAME}. Need some help?`)).toBeTruthy();
  pass(5500);
  expect(bubble()).toBeNull();
  tap();
  act(() => box().focus());
  pass(20000);
  expect(bubble()).not.toBeNull();
  fireEvent.change(box(), { target: { value: 'a blacksmith' } });
  act(() => box().blur());
  pass(20000);
  fireEvent.click(screen.getByRole('button', { name: `Close ${AGENT_NAME}'s message` }));
  expect(bubble()).toBeNull();
  expect(document.activeElement).toBe(button());
  tap();
  expect(box().value).toBe('a blacksmith');
});

it('is ready to type in after a mouse click, but brings up no keyboard on touch', () => {
  show();
  const press = (pointerType: string) => {
    const event = createEvent.click(button()!, { detail: 1 });
    Object.defineProperty(event, 'pointerType', { value: pointerType });
    settled(() => fireEvent(button()!, event));
  };
  press('touch');
  expect(document.activeElement).not.toBe(box());
  press('touch');
  press('mouse');
  expect(document.activeElement).toBe(box());
});

it('can be hidden from his text box, and says where to find him before he goes', () => {
  vi.useFakeTimers();
  show();
  tap();
  fireEvent.change(box(), { target: { value: 'a blacksmith' } });
  expect(screen.getByText(`Hide ${AGENT_NAME}`).className).toContain('invisible');
  fireEvent.change(box(), { target: { value: '' } });
  click();
  fireEvent.click(screen.getByRole('button', { name: `Hide ${AGENT_NAME}` }));
  expect(localStorage.getItem('cv.mascotHidden')).toBe('1');
  expect(screen.getByRole('status').textContent).toBe('Bring me back anytime in Settings → Vega.');
  click();
  expect(bubble()).toBeNull();
  pass(4900);
  expect(button()).not.toBeNull();
  pass(200);
  pass(1200);
  expect(button()).toBeNull();
  act(() => setMascotShown(true));
  expect(button()).not.toBeNull();
});

it('can be hidden before there is a model, and still comes back when a run needs you', () => {
  vi.useFakeTimers();
  state.modelId = '';
  const view = show();
  tap();
  fireEvent.click(screen.getByRole('button', { name: `Hide ${AGENT_NAME}` }));
  pass(5000);
  pass(1200);
  expect(button()).toBeNull();
  state.rows = [row('a', 'review')];
  view.rerender(<MemoryRouter><AgentDock /></MemoryRouter>);
  expect(button()).not.toBeNull();
});

it('makes a new card from the library, and keeps your words when that fails', async () => {
  state.createFails = true;
  show();
  tap();
  fireEvent.change(box(), { target: { value: 'a blacksmith' } });
  fireEvent.submit(box());
  await act(async () => { await Promise.resolve(); });
  expect(state.log).toEqual(['save typed text']);
  state.createFails = false;
  state.log = [];
  tap();
  expect(box().value).toBe('a blacksmith');
  fireEvent.submit(box());
  await vi.waitFor(() => expect(state.log).toEqual(['save typed text', 'create New card', 'ask character new: a blacksmith']));
});

it('sends to the item you pick, or to the open one', async () => {
  show();
  tap();
  fireEvent.click(screen.getByRole('button', { name: 'New card' }));
  fireEvent.change(screen.getByRole('searchbox'), { target: { value: 'pa' } });
  fireEvent.click(await screen.findByRole('button', { name: /^Pat/ }));
  fireEvent.change(box(), { target: { value: 'older' } });
  fireEvent.submit(box());
  await vi.waitFor(() => expect(state.log).toContain('ask persona p: older'));
  cleanup();
  state.current = { id: 'a', name: 'Ada' };
  show();
  tap();
  expect(screen.queryByRole('button', { name: 'New card' })).toBeNull();
  fireEvent.change(box(), { target: { value: 'greet' } });
  fireEvent.submit(box());
  await vi.waitFor(() => expect(state.log).toContain('ask character a: greet'));
});

it('points to the AI settings when there is no model', () => {
  state.modelId = '';
  show();
  tap();
  fireEvent.click(screen.getByRole('button', { name: 'Set one up' }));
  expect(screen.getByText('Settings: ai')).toBeTruthy();
});

it('speaks up once when a run ends, and stays quiet in a roleplay chat unless he needs you', () => {
  const says = (path: string, before: AgentRow, after: AgentRow) => {
    state.rows = [before];
    const app = <MemoryRouter initialEntries={[path]}><AgentDock /></MemoryRouter>;
    const view = render(app);
    state.rows = [after];
    view.rerender(<MemoryRouter initialEntries={[path]}><AgentDock /></MemoryRouter>);
    const text = view.container.querySelector('.vega-bubble:not(.busy, .dream)')?.textContent;
    cleanup();
    return text;
  };
  expect(says('/', row('a', 'working'), row('a', 'finished'))).toBe('Done with Ada!');
  expect(says('/', row('a', 'working'), row('a', 'failed'))).toBe('I got cut off on Ada.');
  expect(says('/', row('a', 'working'), row('a', 'finished', true))).toBeUndefined();
  expect(says('/', row('b', 'review'), row('a', 'review'))).toBeUndefined();
  expect(says('/chat/a/1', row('a', 'working'), row('a', 'finished'))).toBeUndefined();
  expect(says('/chat/a/1', row('a', 'working'), row('a', 'review'))).toBe('I have changes for you to check.');
});

it('does not claim to know which step a run is on', () => {
  vi.useFakeTimers();
  state.rows = [row('a', 'working')];
  const { container } = show();
  for (const ms of [2500, 6800, 7200]) {
    pass(ms);
    expect(container.querySelector('.vega-bubble')?.textContent).toBe('Working…');
  }
});

it('giggles when poked over and over, and does nothing else first', () => {
  const { container } = show();
  vi.useFakeTimers();
  for (let i = 0; i < 3; i++) {
    expect(bubble()).toBeNull();
    expect(container.querySelector('.vega')?.getAttribute('data-action')).toBe('idle');
    click();
    if (i < 2) pass(200);
  }
  expect(container.querySelector('.vega')?.getAttribute('data-action')).toBe('giggle');
  expect(screen.getByText('Hey! That tickles.')).toBeTruthy();
  pass(300);
  expect(bubble()).toBeNull();
});

it('takes a double click as one click', () => {
  show();
  vi.useFakeTimers();
  click();
  pass(200);
  click();
  pass(299);
  expect(bubble()).toBeNull();
  pass(1);
  expect(bubble()).not.toBeNull();
});

it('reacts to a click that opens his box, not to one that closes it', () => {
  const { container } = show();
  const pose = () => container.querySelector('.vega')?.getAttribute('data-action');
  vi.useFakeTimers();
  tap();
  expect(pose()).toBe('hello');
  pass(1800);
  expect(pose()).toBe('idle');
  tap();
  expect(pose()).toBe('idle');
  pass(1200);
  expect(bubble()).toBeNull();
});

it('takes a message for the open item while he works on it', async () => {
  state.rows = [row('a', 'working', true)];
  state.current = { id: 'a', name: 'Ada' };
  show();
  fireEvent.click(button()!);
  const box = screen.getByRole('textbox');
  fireEvent.change(box, { target: { value: 'Make it shorter' } });
  await act(async () => { fireEvent.submit(box); });
  expect(state.log).toContain('ask character a: Make it shorter');
});

const lore = (count: number) => ({
  characterId: 'a', alwaysOn: 3, stillOn: 0,
  rows: Array.from({ length: count }, (_, index) => ({ key: `card:${index}`, label: `Entry ${index}`, reason: '"harbor"', depth: index ? 1 : 0 })),
});

it('shows new lore on hover until the pointer leaves, and counts it until it is seen', async () => {
  vi.useFakeTimers();
  show('/chat/a');
  act(() => setChatLook(lore(7), 7));
  expect(button()!.getAttribute('aria-label')).toContain('7 new in this chat');
  expect(screen.queryByText('New lore')).toBeNull();
  fireEvent.pointerEnter(button()!.parentElement!, { pointerType: 'mouse' });
  expect(screen.getByText('New lore')).toBeTruthy();
  expect(screen.getAllByText(/^Entry/)).toHaveLength(5);
  expect(screen.getByText('+2 more · 3 always on')).toBeTruthy();
  expect(button()!.getAttribute('aria-label')).not.toContain('new');
  fireEvent.pointerLeave(button()!.parentElement!, { pointerType: 'mouse' });
  act(() => { vi.advanceTimersByTime(300); });
  act(() => { vi.advanceTimersByTime(1500); });
  expect(screen.queryByText('New lore')).toBeNull();
  act(() => setChatLook(null));
});

it('puts the lore above his text box on a tap, and opens an entry you click', async () => {
  show('/chat/a');
  act(() => setChatLook(lore(1), 1));
  fireEvent.pointerEnter(button()!.parentElement!, { pointerType: 'touch' });
  expect(screen.queryByText('New lore')).toBeNull();
  fireEvent.click(button()!);
  expect(screen.getByRole('textbox')).toBeTruthy();
  await act(async () => { fireEvent.click(screen.getByText('Entry 0')); });
  expect(state.log).toContain('open a');
  expect(JSON.parse(sessionStorage.getItem('cv.editor.entry.a')!)).toEqual({ id: 0, open: true });
  act(() => setChatLook(null));
});
