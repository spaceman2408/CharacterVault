// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import type { VaultChatNode } from '../../../src/db/characterTypes';
import { buildChatTree, resolveActivePath } from '../../../src/services/chat';
import { ChatBranchesPanel } from '../../../src/pages/chat/ChatBranchesPanel';

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

function deepTree() {
  const nodes: VaultChatNode[] = [];
  function add(id: string, parentId: string | null) {
    nodes.push({
      id, parentId, chatId: 'chat', role: 'character', activeSwipe: 0,
      swipes: [id], createdAt: new Date(nodes.length * 1000).toISOString(),
    });
  }
  add('root', null);
  let parent = 'root';
  for (let i = 1; i <= 10; i++) {
    add(`main-${i}`, parent);
    add(`side-${i}`, parent);
    parent = `main-${i}`;
  }
  add('ending', parent);
  return buildChatTree(nodes);
}

const tree = deepTree();
const numberedTree = buildChatTree([null, '1', '1', '3', '3', '5', '5', '7', '7'].map((parentId, index) => ({
  id: String(index + 1),
  parentId,
  chatId: 'chat', role: 'character' as const, activeSwipe: 0,
  swipes: [`Card ${index + 1}`], createdAt: new Date(index * 1000).toISOString(),
})));
const props = {
  tree, path: resolveActivePath(tree, 'ending'), chat: null, busy: false,
  names: { user: 'You', char: 'Ava' }, onClose: vi.fn(), onBack: vi.fn(),
};
const card = (text: string) => screen.getByText(text).closest('button')!;
const trail = () => within(screen.getByRole('navigation', { name: 'Current path' }));

describe('ChatBranchesPanel', () => {
  it('keeps the original author and user macros on older branches', () => {
    const saved = buildChatTree(Array.from(numberedTree.byId.values(), node =>
      node.id === '5' ? { ...node, role: 'user', userName: 'Lee', swipes: ['I am {{user}}'] } : node));
    render(<ChatBranchesPanel {...props} tree={saved} path={resolveActivePath(saved, '5')} onJump={vi.fn()} />);
    expect(within(card('I am Lee')).getByText('Lee')).toBeTruthy();
    expect(trail().getByRole('button', { current: 'location', name: /I am Lee/ })).toBeTruthy();
  });

  it('scrolls only the branch list when #5 is revealed after collapsing #1', () => {
    const onJump = vi.fn();
    render(<ChatBranchesPanel {...props} tree={numberedTree} path={resolveActivePath(numberedTree, '5')} onJump={onJump} />);
    const list = card('Card 1').closest<HTMLElement>('.overflow-y-auto')!;
    fireEvent.click(screen.getByRole('button', { name: 'Hide 2 replies to branch #1' }));
    expect(screen.queryByText('Card 5')).toBeNull();
    vi.spyOn(list, 'getBoundingClientRect').mockReturnValue(new DOMRect(0, 100, 400, 500));
    vi.spyOn(HTMLButtonElement.prototype, 'getBoundingClientRect').mockReturnValue(new DOMRect(0, 900, 350, 100));
    fireEvent.click(trail().getByRole('button', { name: /Locate branch #5:/ }));
    expect(list.scrollTop).toBe(600);
    expect(document.activeElement).toBe(card('Card 5'));
    expect(card('Card 5').getAttribute('aria-current')).toBe('true');
    expect(onJump).not.toHaveBeenCalled();
  });

  it('focuses an already visible Parent #7 without scrolling or leaving #9', () => {
    const onJump = vi.fn();
    render(<ChatBranchesPanel {...props} tree={numberedTree} path={resolveActivePath(numberedTree, '9')} onJump={onJump} />);
    const parent = card('Card 7');
    const list = parent.closest<HTMLElement>('.overflow-y-auto')!;
    list.scrollTop = 450;
    vi.spyOn(list, 'getBoundingClientRect').mockReturnValue(new DOMRect(0, 100, 400, 500));
    vi.spyOn(parent, 'getBoundingClientRect').mockReturnValue(new DOMRect(0, 150, 350, 100));
    parent.scrollIntoView = vi.fn();
    fireEvent.click(within(card('Card 9').parentElement!).getByRole('button', { name: 'Parent #7' }));
    expect(parent.scrollIntoView).not.toHaveBeenCalled();
    expect(list.scrollTop).toBe(450);
    expect(document.activeElement).toBe(parent);
    expect(trail().getByRole('button', { current: 'location' }).textContent).toBe('#9');
    expect(onJump).not.toHaveBeenCalled();
  });

  it('caps indentation and focuses the correct parent without jumping', () => {
    const onJump = vi.fn();
    render(<ChatBranchesPanel {...props} onJump={onJump} />);
    let indents = 0;
    for (let el = card('main-10').parentElement; el; el = el.parentElement) {
      if (el.classList.contains('border-l-2')) indents++;
    }
    expect(indents).toBe(3);
    fireEvent.click(within(card('main-10').parentElement!).getByRole('button', { name: 'Parent #10' }));
    expect(document.activeElement).toBe(card('main-9'));
    expect(onJump).not.toHaveBeenCalled();
    fireEvent.click(card('main-9'));
    fireEvent.click(card('main-10'));
    expect(onJump.mock.calls).toEqual([['main-9'], ['ending']]);
  });

  it('preserves nested folds and reveals the hidden current card from the breadcrumb', () => {
    const onJump = vi.fn();
    render(<ChatBranchesPanel {...props} onJump={onJump} />);
    const toggle = (n: number) => screen.getByRole('button', { name: new RegExp(`replies to branch #${n}\\b`) });
    fireEvent.click(toggle(6));
    fireEvent.click(toggle(3));
    expect(toggle(3).getAttribute('aria-expanded')).toBe('false');
    expect(toggle(3).textContent).toContain('Current path');
    expect(screen.queryByText('main-3')).toBeNull();
    expect(card('side-2')).toBeTruthy();
    fireEvent.click(toggle(3));
    expect(toggle(3).getAttribute('aria-expanded')).toBe('true');
    expect(toggle(6).getAttribute('aria-expanded')).toBe('false');
    expect(screen.queryByText('main-10')).toBeNull();
    expect(trail().getAllByRole('button')).toHaveLength(11);
    fireEvent.click(trail().getByRole('button', { current: 'location', name: /main-10/ }));
    expect(card('main-10').getAttribute('aria-current')).toBe('true');
    expect(document.activeElement).toBe(card('main-10'));
    expect(onJump).not.toHaveBeenCalled();
  });

  it('updates the path after switching and prevents busy jumps', () => {
    const onJump = vi.fn();
    const { rerender } = render(<ChatBranchesPanel {...props} onJump={onJump} />);
    fireEvent.click(card('side-4'));
    expect(onJump).toHaveBeenCalledWith('side-4');
    rerender(<ChatBranchesPanel {...props} path={resolveActivePath(tree, 'side-4')} busy onJump={onJump} />);
    expect(trail().getAllByRole('button')).toHaveLength(5);
    expect(trail().getByRole('button', { current: 'location' }).getAttribute('aria-label')).toContain('side-4');
    expect(screen.getByText('Here').closest('button')).toBe(card('side-4'));
    expect(card('main-10').hasAttribute('aria-current')).toBe(false);
    fireEvent.click(card('main-10'));
    expect(onJump).toHaveBeenCalledTimes(1);
  });
});
