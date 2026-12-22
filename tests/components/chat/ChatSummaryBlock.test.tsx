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
    names: { char: 'Ava', user: 'Now' }, style: 'cv', busy: false, showReasoning: true, onToggle: vi.fn(),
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
  fireEvent.click(button('Show 2 messages'));
  expect(screen.getByText('the originals')).toBeTruthy();
  const [, atEnd] = screen.getAllByRole('button', { name: 'Hide 2 messages' });
  fireEvent.click(atEnd);
  expect(screen.queryByText('the originals')).toBeNull();
});

it('shows the thinking behind a summary, unless thinking is off', () => {
  const summary = {
    node: { ...node('b'), summary: { startId: 'a', text: 'They met.', reasoning: 'Who met whom?' } },
    nodes: [node('a'), node('b')],
    text: 'They met.',
  };
  const { update } = setup({ summary });
  expect(screen.getByText('Thinking')).toBeTruthy();
  update({ summary, draft: { text: '', reasoning: 'Again' } });
  expect(screen.getByText('Thinking…')).toBeTruthy();
  update({ summary, showReasoning: false });
  expect(screen.queryByText('Thinking')).toBeNull();
});

it('marks a regenerated summary, not an edited one', () => {
  const { summary, update } = setup();
  const card = () => screen.getByRole('region', { name: 'Summary' }).className;
  update({ summary: { ...summary, text: 'Edited' } });
  expect(card()).not.toContain('summary-replaced');
  update({ summary: { ...summary, text: 'Edited' }, draft: { text: 'New', reasoning: '' } });
  update({ summary: { ...summary, text: 'New' } });
  expect(card()).toContain('summary-replaced');
});

it('opens when a message inside it is revealed', () => {
  const { update } = setup();
  update({ reveal: 1 });
  expect(screen.getByText('the originals')).toBeTruthy();
});

it('shows only the new text while it is written, and the old one again if it stops', () => {
  const { onRegenerate, update } = setup();
  fireEvent.click(button('Regenerate summary'));
  expect(onRegenerate).toHaveBeenCalledOnce();
  update({ busy: true, draft: { text: 'Half a new', reasoning: '' } });
  expect(screen.queryByText('Ava met Sam.')).toBeNull();
  expect(screen.getByText('Half a new')).toBeTruthy();
  update({});
  expect(screen.getByText('Ava met Sam.')).toBeTruthy();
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
