// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import type { VaultChatNode } from '../../../src/db/characterTypes';
import { ChatSummaryBlock } from '../../../src/pages/chat/ChatSummaryBlock';

Element.prototype.scrollIntoView = vi.fn();
afterEach(() => {
  cleanup();
  localStorage.clear();
});

const node = (id: string): VaultChatNode => ({
  id, chatId: 'c', parentId: null, role: 'user', swipes: [id], activeSwipe: 0, createdAt: '', userName: 'Sam',
});

type Props = React.ComponentProps<typeof ChatSummaryBlock>;
function setup(props: Partial<Props> = {}) {
  const all: Props = {
    summary: { node: node('b'), nodes: [node('a'), node('b')], text: '{{char}} met {{user}}.' },
    names: { char: 'Ava', user: 'Now' }, style: 'cv', busy: false,
    onEdit: vi.fn(), onRestore: vi.fn(), onRegenerate: vi.fn(), renderOriginals: () => <p>the originals</p>, ...props,
  };
  const view = render(<ChatSummaryBlock {...all} />);
  return { ...all, update: (next: Partial<Props>) => view.rerender(<ChatSummaryBlock {...all} {...next} />) };
}
const button = (name: string) => screen.getByRole('button', { name });

it('shows the summary and opens the originals', () => {
  setup();
  expect(screen.getByText('Ava met Sam.')).toBeTruthy();
  expect(screen.queryByText('the originals')).toBeNull();
  fireEvent.click(button('Summary · 2 messages'));
  expect(screen.getByText('the originals')).toBeTruthy();
});

it('opens when a message inside it is revealed', () => {
  const { update } = setup();
  update({ reveal: 1 });
  expect(screen.getByText('the originals')).toBeTruthy();
});

it('keeps the old text on screen while a new one is written', () => {
  const { onRegenerate, update } = setup();
  fireEvent.click(button('Regenerate summary'));
  expect(onRegenerate).toHaveBeenCalledOnce();
  update({ busy: true, draft: 'Half a new' });
  expect(screen.getByText('Ava met Sam.')).toBeTruthy();
  expect(screen.getByText('Half a new')).toBeTruthy();
});

it('asks before restoring', () => {
  const { onRestore } = setup();
  fireEvent.click(button('Restore originals'));
  expect(onRestore).not.toHaveBeenCalled();
  fireEvent.click(button('Restore'));
  expect(onRestore).toHaveBeenCalledOnce();
});

it('edits the text, asks before dropping changes and refuses a blank one', () => {
  const { onEdit } = setup();
  fireEvent.click(button('Edit summary'));
  const box = screen.getByRole('textbox', { name: 'Summary text' }) as HTMLTextAreaElement;
  expect(box.value).toBe('{{char}} met {{user}}.');
  fireEvent.change(box, { target: { value: ' ' } });
  expect((button('Save') as HTMLButtonElement).disabled).toBe(true);
  fireEvent.change(box, { target: { value: 'New text ' } });
  fireEvent.click(button('Cancel'));
  expect(screen.getByRole('alert').textContent).toBe('Discard your changes?');
  fireEvent.click(button('Keep editing'));
  fireEvent.click(button('Save'));
  expect(onEdit).toHaveBeenCalledExactlyOnceWith('New text');
});

it('reopens an edit left unfinished', () => {
  setup();
  fireEvent.click(button('Edit summary'));
  fireEvent.change(screen.getByRole('textbox'), { target: { value: 'half done' } });
  cleanup();
  setup();
  expect((screen.getByRole('textbox') as HTMLTextAreaElement).value).toBe('half done');
});
