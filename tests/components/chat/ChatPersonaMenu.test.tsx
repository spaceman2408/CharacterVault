// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, expect, it, vi } from 'vitest';

const library = {
  version: 1 as const,
  activeId: 'a',
  items: [
    { id: 'a', name: 'Andy', description: 'One', link: { profile: 'p', key: '1-Andy.png', digest: 'x', metadata: {} } },
    { id: 'b', name: 'Andy', description: 'Two', link: { profile: 'p', key: '2-Andy.png', digest: 'y', metadata: {} } },
    { id: 'c', name: 'Zane', description: 'Lord', title: 'Bara' },
  ],
};

vi.mock('dexie-react-hooks', () => ({ useLiveQuery: (fn: () => unknown) => (fn() ? library : undefined) }));
vi.mock('../../../src/hooks/usePersonaThumbnails', () => ({ usePersonaThumbnails: () => new Map() }));
vi.mock('../../../src/services/chat/personaVault', () => ({ readPersonaVault: () => library }));

const { ChatPersonaMenu } = await import('../../../src/pages/chat/ChatPersonaMenu');

afterEach(cleanup);

it('sets a persona for this chat from the message box', () => {
  const onChoose = vi.fn(async () => {});
  render(<MemoryRouter><ChatPersonaMenu name="Andy" current="a" onChoose={onChoose} /></MemoryRouter>);
  fireEvent.click(screen.getByRole('button', { name: 'Persona: Andy, not locked' }));
  expect(screen.getByText('1-Andy.png')).toBeTruthy();
  expect(screen.queryByRole('button', { name: /Unlock/ })).toBeNull();
  fireEvent.change(screen.getByRole('searchbox', { name: 'Search personas' }), { target: { value: 'bara' } });
  expect(screen.queryByText('1-Andy.png')).toBeNull();
  fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: /Zane/ }));
  expect(screen.queryByRole('dialog')).toBeNull();
  expect(onChoose).toHaveBeenCalledWith('c');
});

it('returns a chat with its own persona to the default', () => {
  const onChoose = vi.fn(async () => {});
  render(<MemoryRouter><ChatPersonaMenu name="Zane" current="c" chatPersonaId="c" onChoose={onChoose} /></MemoryRouter>);
  fireEvent.click(screen.getByRole('button', { name: 'Persona: Zane, locked' }));
  const menu = within(screen.getByRole('dialog'));
  expect(menu.getByRole('button', { name: /Zane/ }).getAttribute('aria-current')).toBe('true');
  fireEvent.click(menu.getByRole('button', { name: 'Unlock · use default (Andy)' }));
  expect(onChoose).toHaveBeenCalledWith(undefined);
});

it('locks and unlocks the current persona from the badge without opening the list', () => {
  const onChoose = vi.fn(async () => {});
  const view = render(<MemoryRouter><ChatPersonaMenu name="Zane" current="c" onChoose={onChoose} /></MemoryRouter>);
  fireEvent.click(screen.getByRole('button', { name: 'Lock Zane to this chat' }));
  expect(onChoose).toHaveBeenLastCalledWith('c');
  view.rerender(<MemoryRouter><ChatPersonaMenu name="Zane" current="c" chatPersonaId="c" onChoose={onChoose} /></MemoryRouter>);
  fireEvent.click(screen.getByRole('button', { name: 'Unlock and use the default persona' }));
  expect(onChoose).toHaveBeenLastCalledWith(undefined);
  expect(screen.queryByRole('dialog')).toBeNull();
});
