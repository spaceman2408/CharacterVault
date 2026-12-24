// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import type { AgentRow } from '../../src/agent';

const state = vi.hoisted(() => ({
  rows: [] as AgentRow[],
  log: [] as string[],
  exists: 1,
}));

vi.mock('../../src/agent', () => ({
  useAgentRows: () => state.rows,
  requestAgentChat: (type: string, id: string) => state.log.push(`ask ${type} ${id}`),
  dismissEndedRun: (type: string, id: string) => state.log.push(`dismiss ${type} ${id}`),
  stopAgentRun: (type: string, id: string) => state.log.push(`stop ${type} ${id}`),
}));
vi.mock('../../src/context', () => ({
  useCharacterContext: () => ({
    characterListItems: [{ id: 'a', name: 'Ada' }, { id: 'b', name: 'Bo' }],
    currentCharacter: null,
    openCharacter: async (id: string) => state.log.push(`open ${id}`),
  }),
  useLorebookContext: () => ({ lorebookListItems: [], currentLorebook: null, openLorebook: async () => undefined }),
}));
vi.mock('../../src/db', () => {
  const table = { where: () => ({ equals: () => ({ count: async () => state.exists }) }) };
  return { characterDb: { characters: table, lorebooks: table } };
});
vi.mock('../../src/services/itemSaves', () => ({
  settleEditors: () => undefined,
  queueSave: async () => state.log.push('save typed text'),
}));
vi.mock('../../src/services/agentReviewStore', () => ({ sayItemDeleted: () => state.log.push('say deleted') }));
vi.mock('../../src/utils/chatSessionFlush', () => ({ flushChatSessions: async () => undefined }));

import { AgentDock } from '../../src/components/AgentDock';
import { setMascotShown } from '../../src/utils/mascotShown';

const row = (ownerId: string, is: AgentRow['state'], viewed = false): AgentRow =>
  ({ ownerType: 'character', ownerId, state: is, viewed });
const show = (path = '/') => render(<MemoryRouter initialEntries={[path]}><AgentDock /></MemoryRouter>);
const button = () => screen.queryByRole('button', { name: /^Agent sessions/ });

beforeEach(() => {
  state.rows = [];
  state.log = [];
  state.exists = 1;
});
afterEach(() => {
  cleanup();
  act(() => setMascotShown(true));
});

it('stays in the corner with nothing running, except in the studio', () => {
  show();
  expect(button()?.getAttribute('aria-label')).toBe('Agent sessions: Nothing running');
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
  expect(button()?.getAttribute('aria-label')).toBe('Agent sessions: 1 working · 1 to review');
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

it('saves typed text before it opens an item, and stops or dismisses in place', async () => {
  state.rows = [row('a', 'working'), row('b', 'finished')];
  show();
  fireEvent.click(button()!);
  fireEvent.click(screen.getByRole('button', { name: 'Stop the agent on Ada' }));
  fireEvent.click(screen.getByRole('button', { name: 'Dismiss Bo' }));
  expect(state.log).toEqual(['stop character a', 'dismiss character b']);
  state.log = [];
  fireEvent.click(screen.getByRole('button', { name: /^Ada/ }));
  await vi.waitFor(() => expect(state.log).toEqual(['ask character a', 'save typed text', 'open a']));
});

it('says so when the item is gone', async () => {
  state.exists = 0;
  state.rows = [row('b', 'finished')];
  show();
  fireEvent.click(button()!);
  fireEvent.click(screen.getByRole('button', { name: /^Bo/ }));
  await vi.waitFor(() => expect(state.log).toEqual(['dismiss character b', 'say deleted']));
});
