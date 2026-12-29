// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';

const chats = [
  { id: 'a', title: 'Rooftop', updatedAt: '2026-01-02', preview: { speaker: 'Ava', text: 'Hi there' } },
  { id: 'b', title: 'Chat 2', updatedAt: '2026-01-01' },
];
vi.mock('../../../src/services/chat', () => ({ chatService: { listChatPreviews: () => chats } }));
vi.mock('dexie-react-hooks', () => ({ useLiveQuery: (fn: () => unknown) => fn() }));

const { ChatSwitcher } = await import('../../../src/pages/chat/ChatSwitcher');

afterEach(cleanup);

function setup() {
  const props = { onOpen: vi.fn(), onNewChat: vi.fn(), onRename: vi.fn() };
  render(<ChatSwitcher characterId="c" characterName="Ava" chatId="a" title="Rooftop" {...props} />);
  return { ...props, open: () => fireEvent.click(screen.getByRole('button', { name: 'Chat: Rooftop. Switch chat' })) };
}

it('opens another chat, but not the one already open', () => {
  const { onOpen, open } = setup();
  open();
  const current = screen.getByRole('menuitemradio', { name: /Rooftop/ });
  expect(current.getAttribute('aria-checked')).toBe('true');
  expect(document.activeElement).toBe(current);
  fireEvent.click(current);
  expect(onOpen).not.toHaveBeenCalled();
  open();
  fireEvent.click(screen.getByRole('menuitemradio', { name: /Chat 2/ }));
  expect(onOpen).toHaveBeenCalledWith('b');
  expect(screen.queryByRole('menu')).toBeNull();
});

it('starts a new chat, renames this one, and closes on Esc before anything else sees it', () => {
  const { onNewChat, onRename, open } = setup();
  open();
  fireEvent.click(screen.getByRole('menuitem', { name: 'New chat' }));
  open();
  fireEvent.click(screen.getByRole('menuitem', { name: 'Rename this chat' }));
  expect(onNewChat).toHaveBeenCalledOnce();
  expect(onRename).toHaveBeenCalledOnce();
  open();
  expect(fireEvent.keyDown(document.body, { key: 'Escape' })).toBe(false);
  expect(screen.queryByRole('menu')).toBeNull();
});
