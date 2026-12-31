// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';

vi.mock('dexie-react-hooks', () => ({ useLiveQuery: () => [] }));
const { ChatLayout } = await import('../../../src/pages/chat/ChatLayout');

const panel = () => screen.queryByRole('complementary', { name: 'Characters' });
const escape = async (target: Element) => {
  fireEvent.keyDown(target, { key: 'Escape' });
  await act(() => new Promise((resolve) => setTimeout(resolve, 5)));
};

beforeEach(() => {
  vi.stubGlobal('matchMedia', () => ({ matches: true, addEventListener: () => {}, removeEventListener: () => {} }));
  localStorage.setItem('cv-chat-characters-open', '1');
  render(
    <MemoryRouter initialEntries={['/chat/a']}>
      <Routes>
        <Route path="/chat/:characterId" element={<ChatLayout />}>
          <Route index element={<input aria-label="Editing" onKeyDown={(event) => event.preventDefault()} />} />
        </Route>
      </Routes>
    </MemoryRouter>,
  );
});
afterEach(() => {
  cleanup();
  localStorage.clear();
  vi.unstubAllGlobals();
});

it('closes the docked panel on Esc and remembers it', async () => {
  expect(panel()).toBeTruthy();
  await escape(document.body);
  expect(panel()).toBeNull();
  expect(localStorage.getItem('cv-chat-characters-open')).toBe('0');
});

it('stays open when Esc was used for something else', async () => {
  await escape(screen.getByLabelText('Editing'));
  expect(panel()).toBeTruthy();

  const search = screen.getByLabelText('Search characters');
  fireEvent.change(search, { target: { value: 'faye' } });
  await escape(search);
  expect(panel()).toBeTruthy();
  expect((search as HTMLInputElement).value).toBe('');

  const dialog = document.body.appendChild(document.createElement('div'));
  dialog.setAttribute('aria-modal', 'true');
  await escape(dialog);
  dialog.remove();
  expect(panel()).toBeTruthy();
});
