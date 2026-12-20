// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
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
const commitPersonas = vi.fn((update: (l: typeof library) => typeof library) => Promise.resolve(update(library)));

vi.mock('dexie-react-hooks', () => ({ useLiveQuery: (fn: () => unknown) => (fn() ? library : undefined) }));
vi.mock('../../../src/hooks/usePersonaThumbnails', () => ({ usePersonaThumbnails: () => new Map() }));
vi.mock('../../../src/services/chat/personaVault', () => ({
  readPersonaVault: () => library,
  commitPersonas: (update: (l: typeof library) => typeof library) => commitPersonas(update),
}));

const { ChatPersonaMenu } = await import('../../../src/pages/chat/ChatPersonaMenu');

afterEach(cleanup);

it('switches the active persona from the message box', async () => {
  render(<MemoryRouter><ChatPersonaMenu name="Andy" /></MemoryRouter>);
  fireEvent.click(screen.getByRole('button', { name: 'Persona: Andy' }));
  expect(screen.getByText('1-Andy.png')).toBeTruthy();
  expect(screen.getByText('Bara')).toBeTruthy();
  fireEvent.change(screen.getByRole('searchbox', { name: 'Search personas' }), { target: { value: 'bara' } });
  expect(screen.queryByText('1-Andy.png')).toBeNull();
  fireEvent.click(screen.getByRole('button', { name: /Zane/ }));
  expect(screen.queryByRole('dialog')).toBeNull();
  expect(await commitPersonas.mock.results[0].value).toMatchObject({ activeId: 'c' });
});
