// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import type { VaultChatNode } from '../../../src/db/characterTypes';
import { buildChatTree, chatBranches, resolveActivePath } from '../../../src/services/chat';
import { branchGraph } from '../../../src/pages/chat/branchGraph';
import { ChatBranchesPanel } from '../../../src/pages/chat/ChatBranchesPanel';

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

let clock = 0;
const node = (id: string, parentId: string | null, extra: Partial<VaultChatNode> = {}): VaultChatNode => ({
  id, parentId, chatId: 'chat', role: 'character', activeSwipe: 0, swipes: [`Text ${id}`],
  createdAt: new Date(++clock * 1000).toISOString(), ...extra,
});
const nodes = [
  node('m1', null), node('m2', 'm1'), node('m3', 'm2'),
  node('v1', 'm1', { branch: { name: 'Victory route' } }), node('v2', 'v1'),
  node('d1', 'v1', { branch: {} }),
  node('e1', 'd1', { branch: {}, role: 'user', userName: 'Lee', swipes: ['I am {{user}}'] }),
  node('l1', 'm2', { branch: {} }),
];
const tree = buildChatTree(nodes);
const props = {
  tree, path: resolveActivePath(tree, 'd1'), chat: null, busy: false, names: { user: 'You', char: 'Ava' },
  onOpen: vi.fn(), onShowSplit: vi.fn(), onRename: vi.fn(), onDelete: vi.fn(), onBack: vi.fn(), onExpand: vi.fn(), onClose: vi.fn(),
};
const row = (text: string) => screen.getByText(text).closest('li')!;
const open = (text: string) => screen.getByText(text).closest('button')!;

describe('ChatBranchesPanel', () => {
  it('lists whole branches with their own messages, and marks the current one', () => {
    render(<ChatBranchesPanel {...props} />);
    expect(screen.getAllByRole('listitem').map((item) => item.textContent)).toEqual([
      expect.stringMatching(/^MainText m13 messages/),
      expect.stringMatching(/^Victory routeText v12 messages.*Branched at message 1 of Main$/),
      expect.stringMatching(/^Text d1Here1 message ·.*Branched at message 2 of Victory route$/),
      expect.stringMatching(/^I am Lee1 message ·.*Branched at message 3 of Text d1$/),
      expect.stringMatching(/^Text l11 message ·.*Branched at message 2 of Main$/),
    ]);
    expect(open('Text d1').getAttribute('aria-current')).toBe('true');
    expect(document.querySelectorAll('[aria-current]')).toHaveLength(1);
  });

  it('opens a branch, and goes to its split separately', () => {
    const onOpen = vi.fn();
    const onShowSplit = vi.fn();
    const { rerender } = render(<ChatBranchesPanel {...props} onOpen={onOpen} onShowSplit={onShowSplit} />);
    fireEvent.click(open('Main'));
    fireEvent.click(screen.getByRole('button', { name: 'Branched at message 2 of Victory route' }));
    expect(onOpen.mock.calls).toEqual([['m1']]);
    expect(onShowSplit.mock.calls).toEqual([['v1']]);
    rerender(<ChatBranchesPanel {...props} busy onOpen={onOpen} onShowSplit={onShowSplit} />);
    fireEvent.click(open('Main'));
    fireEvent.click(screen.getByRole('button', { name: 'Branched at message 2 of Victory route' }));
    expect([onOpen.mock.calls.length, onShowSplit.mock.calls.length]).toEqual([1, 1]);
  });

  it('counts a spot in the middle of a branch as that branch', () => {
    render(<ChatBranchesPanel {...props} path={resolveActivePath(tree, 'm2')} />);
    expect(row('Main').textContent).toContain('Here');
  });

  it('scrolls the list, not the page, to the branches of a message', () => {
    vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(function (this: HTMLElement) {
      return this.dataset.split === 'm2' ? new DOMRect(0, 900, 350, 100) : new DOMRect(0, 100, 400, 500);
    });
    render(<ChatBranchesPanel {...props} focusParentId="m2" />);
    expect(screen.getByRole('list').scrollTop).toBe(800);
  });

  it('renames on Enter and on leaving the box, and goes back to the first line when cleared', () => {
    const onRename = vi.fn();
    render(<ChatBranchesPanel {...props} onRename={onRename} />);
    const rename = (branch: string, value: string, finish: (box: HTMLElement) => void) => {
      fireEvent.click(screen.getByRole('button', { name: `Rename ${branch}` }));
      const box = screen.getByRole('textbox', { name: 'Branch name' });
      fireEvent.change(box, { target: { value } });
      finish(box);
      expect(screen.queryByRole('textbox')).toBeNull();
    };
    rename('Text d1', '  The storm ', (box) => fireEvent.keyDown(box, { key: 'Enter' }));
    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Rename Text d1' }));
    rename('Victory route', '', (box) => fireEvent.blur(box));
    rename('Victory route', 'Victory route ', (box) => fireEvent.blur(box));
    expect(onRename.mock.calls).toEqual([['d1', 'The storm'], ['v1', '']]);
  });

  it('cancels a rename on Escape without closing the panel', () => {
    const onRename = vi.fn();
    const onClose = vi.fn();
    render(<ChatBranchesPanel {...props} onRename={onRename} onClose={onClose} />);
    fireEvent.click(screen.getByRole('button', { name: 'Rename Victory route' }));
    const box = screen.getByRole('textbox', { name: 'Branch name' });
    fireEvent.change(box, { target: { value: 'Oops' } });
    fireEvent.keyDown(box, { key: 'Escape' });
    expect([onRename.mock.calls.length, onClose.mock.calls.length]).toEqual([0, 0]);
    expect(open('Victory route')).toBeTruthy();
    fireEvent.keyDown(document.body, { key: 'Escape' });
    expect(onClose).toHaveBeenCalledOnce();
  });

  it('asks before deleting, counting the branches that come off it', () => {
    const onDelete = vi.fn();
    const { rerender } = render(<ChatBranchesPanel {...props} onDelete={onDelete} />);
    const ask = (branch: string) => fireEvent.click(screen.getByRole('button', { name: `Delete ${branch}` }));
    ask('Victory route');
    expect(screen.getByRole('alertdialog').textContent).toContain(
      'Delete Victory route?4 messages will be deleted, including 2 branches that come off it.',
    );
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(onDelete).not.toHaveBeenCalled();
    ask('Text l1');
    expect(screen.getByRole('alertdialog').textContent).toContain('1 message will be deleted.');
    fireEvent.click(screen.getByRole('button', { name: 'Delete' }));
    expect(onDelete.mock.calls).toEqual([['l1']]);
    rerender(<ChatBranchesPanel {...props} busy onDelete={onDelete} />);
    ask('Text l1');
    expect(screen.queryByRole('alertdialog')).toBeNull();
  });

  it('offers neither for the main chat', () => {
    render(<ChatBranchesPanel {...props} />);
    expect(screen.queryByRole('button', { name: /^(Rename|Delete) Main$/ })).toBeNull();
  });

  it('says a branch is waiting for its first message instead of that there are none', () => {
    const plain = buildChatTree(nodes.slice(0, 3));
    render(<ChatBranchesPanel {...props} tree={plain} path={[plain.byId.get('m1')!]} />);
    expect(screen.queryByText(/No branches yet/)).toBeNull();
    expect(screen.getByText(/once it has a message/)).toBeTruthy();
  });

  it('says so when there is nothing to show', () => {
    const plain = buildChatTree(nodes.slice(0, 3));
    render(<ChatBranchesPanel {...props} tree={plain} path={resolveActivePath(plain, 'm3')} />);
    expect(screen.queryByRole('list')).toBeNull();
    expect(screen.getByText(/No branches yet/)).toBeTruthy();
  });
});

it('draws a line past every branch that has more to come, lit up to the current one', () => {
  const { list, byMessage } = chatBranches(tree);
  const lines = (current: string) => branchGraph(list, byMessage.get(current)).map(({ branch, lane, active, through, below }) => [
    branch.id, lane, active ? 'on' : 'off', through.map((l) => `${l.lane}${l.active ? '*' : ''}`).join(' '), below ? `${below.lane}${below.active ? '*' : ''}` : '',
  ]);
  expect(lines('d1')).toEqual([
    ['m1', 0, 'on', '', '0*'],
    ['v1', 1, 'on', '0', '1*'],
    ['d1', 2, 'on', '0', '2'],
    ['e1', 3, 'off', '0', ''],
    ['l1', 1, 'off', '', ''],
  ]);
  expect(lines('l1').map((line) => line[3])).toEqual(['', '0*', '0*', '0*', '']);
});
