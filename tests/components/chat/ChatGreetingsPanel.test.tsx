// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { ChatGreetingsPanel } from '../../../src/pages/chat/ChatGreetingsPanel';

afterEach(cleanup);

it('previews every greeting, marks the current one and picks another', () => {
  // Chrome returns a promise here, which must not become the effect's cleanup.
  Element.prototype.scrollIntoView = vi.fn(() => Promise.resolve()) as never;
  const onPick = vi.fn();
  const view = render(
    <ChatGreetingsPanel
      greeting={{ id: 'g', chatId: 'c', parentId: null, role: 'character', userName: 'Sam', activeSwipe: 1, createdAt: '',
        swipes: ['*{{char}} waves.*', 'Hello {{user}}!'] }}
      names={{ char: 'Ava', user: 'Someone' }}
      onPick={onPick}
      onClose={vi.fn()}
    />,
  );
  expect(screen.getByRole('button', { name: /Hello Sam!/ }).getAttribute('aria-current')).toBe('true');
  fireEvent.click(screen.getByRole('button', { name: /Ava waves\./ }));
  expect(onPick).toHaveBeenCalledWith(0);
  view.unmount();
});
