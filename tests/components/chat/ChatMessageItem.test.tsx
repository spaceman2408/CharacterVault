// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { ChatMessageItem, type ChatMessageItemProps } from '../../../src/pages/chat/ChatMessageItem';

Element.prototype.scrollIntoView = vi.fn();
afterEach(() => {
  cleanup();
  localStorage.clear();
});

function setup(props: Partial<ChatMessageItemProps> = {}) {
  const all: ChatMessageItemProps = {
    node: { id: 'm', chatId: 'c', parentId: null, role: 'user', swipes: ['Hello'], activeSwipe: 0, createdAt: '' },
    number: 1, name: 'Sam', style: 'flat', text: 'Hello', rawText: 'Hello', streaming: false, busy: false,
    onEdit: vi.fn(), onDelete: vi.fn(), ...props,
  };
  const view = render(<ChatMessageItem {...all} />);
  return { ...all, update: (next: Partial<ChatMessageItemProps>) => view.rerender(<ChatMessageItem {...all} {...next} />) };
}

const editor = () => screen.queryByRole('textbox', { name: 'Edit message' }) as HTMLTextAreaElement | null;
const type = (value: string) => fireEvent.change(editor()!, { target: { value } });
const press = (key: string) => fireEvent.keyDown(editor()!, { key });

it('closes an untouched edit on Esc', () => {
  setup();
  fireEvent.click(screen.getByRole('button', { name: 'Edit' }));
  press('Escape');
  expect(editor()).toBeNull();
});

it('asks before Esc or Cancel drops a changed edit', () => {
  const { onEdit } = setup();
  fireEvent.click(screen.getByRole('button', { name: 'Edit' }));
  type('Hello there');
  press('Escape');
  expect(screen.getByRole('alert').textContent).toBe('Discard your changes?');
  press('Escape');
  expect(screen.queryByRole('alert')).toBeNull();
  expect(editor()?.value).toBe('Hello there');
  fireEvent.click(screen.getByRole('button', { name: 'Cancel edit' }));
  fireEvent.click(screen.getByRole('button', { name: 'Discard' }));
  expect(editor()).toBeNull();
  expect(onEdit).not.toHaveBeenCalled();
});

it('keeps an open edit when a reply is being written or editing is requested again', () => {
  const { onEdit, update } = setup();
  fireEvent.click(screen.getByRole('button', { name: 'Edit' }));
  type('Hello there');
  update({ busy: true });
  fireEvent.keyDown(editor()!, { key: 'Enter', ctrlKey: true });
  expect(onEdit).not.toHaveBeenCalled();
  update({ editRequest: 1 });
  expect(editor()?.value).toBe('Hello there');
  fireEvent.keyDown(editor()!, { key: 'Enter', ctrlKey: true });
  expect(onEdit).toHaveBeenCalledWith('Hello there', 0);
});

it('says how many messages a delete removes before it happens', () => {
  const { onDelete } = setup({ deleteCount: 12 });
  fireEvent.click(screen.getByRole('button', { name: 'Delete this and all messages after' }));
  expect(onDelete).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole('button', { name: 'Delete 12 messages' }));
  expect(onDelete).toHaveBeenCalledOnce();
});

it('reopens an edit left unfinished, until it is saved or discarded', () => {
  setup();
  fireEvent.click(screen.getByRole('button', { name: 'Edit' }));
  type('Hello there');
  cleanup();
  const { onEdit } = setup();
  expect(editor()?.value).toBe('Hello there');
  expect(document.activeElement).toBe(editor());
  fireEvent.keyDown(editor()!, { key: 'Enter', ctrlKey: true });
  expect(onEdit).toHaveBeenCalledWith('Hello there', 0);
  cleanup();
  setup();
  expect(editor()).toBeNull();
});

it('marks a hidden message and offers to show it again', () => {
  const { onToggleHidden, node, update } = setup({ onToggleHidden: vi.fn() });
  expect(screen.queryByText('Hidden from AI')).toBeNull();
  fireEvent.click(screen.getByRole('button', { name: 'Hide from AI' }));
  expect(onToggleHidden).toHaveBeenCalledOnce();
  update({ node: { ...node, hidden: true } });
  expect(screen.getByText('Hidden from AI')).toBeTruthy();
  expect(screen.getByRole('button', { name: 'Show to AI' })).toBeTruthy();
});

it('saves an edit to the swipe it was opened on after the message moves to another', () => {
  const node = { id: 'm', chatId: 'c', parentId: 'p', role: 'character' as const, swipes: ['One', 'Two'], activeSwipe: 1, createdAt: '' };
  const { onEdit, update } = setup({ node, text: 'Two', rawText: 'Two' });
  fireEvent.click(screen.getByRole('button', { name: 'Edit' }));
  type('Two, edited');
  update({ node: { ...node, activeSwipe: 0 }, text: 'One', rawText: 'One' });
  fireEvent.click(screen.getByRole('button', { name: 'Save edit' }));
  expect(onEdit).toHaveBeenCalledWith('Two, edited', 1);
});

it('gives the edit box the full bubble width', () => {
  setup({ style: 'bubbles' });
  const bubble = document.querySelector('[data-message]')!;
  expect(bubble.classList.contains('w-full')).toBe(false);
  fireEvent.click(screen.getByRole('button', { name: 'Edit' }));
  expect(bubble.classList.contains('w-full')).toBe(true);
  expect(editor()!.parentElement!.parentElement!.classList.contains('flex-1')).toBe(true);
});

it.each(['cv', 'flat', 'bubbles', 'document'] as const)('shows the message number once in the %s style', (style) => {
  setup({ style, number: 12 });
  expect(screen.getAllByText('#12')).toHaveLength(1);
});
