// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, createEvent, fireEvent, render, screen } from '@testing-library/react';
import type { VaultChatNode } from '../../../src/db/characterTypes';
import { ChatBranchCanvas } from '../../../src/pages/chat/ChatBranchCanvas';
import { buildChatTree, resolveActivePath } from '../../../src/services/chat';

beforeEach(() => {
  vi.stubGlobal('ResizeObserver', class { observe() {} disconnect() {} });
  HTMLDialogElement.prototype.showModal = function () { this.open = true; };
  HTMLDialogElement.prototype.close = function () { this.open = false; };
  Element.prototype.setPointerCapture = vi.fn();
  vi.spyOn(Element.prototype, 'clientWidth', 'get').mockReturnValue(400);
  vi.spyOn(Element.prototype, 'clientHeight', 'get').mockReturnValue(300);
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

const node = (id: string, parentId: string | null, extra: Partial<VaultChatNode> = {}): VaultChatNode => ({
  id, parentId, chatId: 'chat', role: 'character', activeSwipe: 0, swipes: [`Text ${id}`], createdAt: id, ...extra,
});
const nodes = [
  node('m1', null), node('m2', 'm1'),
  node('n1', 'm1', { branch: { name: 'Route' } }), node('o1', 'n1', { branch: {} }),
  ...['p1', 'p2', 'p3', 'p4'].map((id) => node(id, 'm2', { branch: {} })),
];
const tree = buildChatTree(nodes);
const setup = (extra = {}) => {
  const props = {
    tree, path: resolveActivePath(tree, 'o1'), chat: null, busy: false, names: { user: 'You', char: 'Ava' }, deletedCount: 0,
    onOpen: vi.fn(), onShowSplit: vi.fn(), onRename: vi.fn(), onDelete: vi.fn(), onUndo: vi.fn(), onDismissDeleted: vi.fn(),
    onBack: vi.fn(), onShowPanel: vi.fn(), onClose: vi.fn(), ...extra,
  };
  return { props, ...render(<ChatBranchCanvas {...props} />) };
};
const world = () => document.querySelector<HTMLElement>('.origin-top-left')!;
const view = () => {
  const [x, y, scale] = world().style.transform.match(/-?[\d.]+(?:e-?\d+)?/g)!.map(Number);
  return { x, y, scale };
};
const box = (id: string) => document.querySelector<HTMLElement>(`[data-branch="${id}"]`)!;
/** Where a box's middle is on screen. */
const middle = (id: string) => {
  const { style } = box(id);
  const { x, y, scale } = view();
  const px = (value: string) => parseFloat(value);
  return [x + (px(style.left) + px(style.width) / 2) * scale, y + (px(style.top) + px(style.height) / 2) * scale].map(Math.round);
};
const pointer = (type: 'pointerDown' | 'pointerMove' | 'pointerUp', target: Element, id: number, x: number, y: number) => {
  const event = createEvent[type](target, { button: 0 });
  Object.defineProperties(event, { pointerId: { value: id }, clientX: { value: x }, clientY: { value: y }, button: { value: 0 } });
  fireEvent(target, event);
};

describe('ChatBranchCanvas', () => {
  it('opens on the current branch, or on the branches of a message', () => {
    const { unmount } = setup();
    expect([middle('o1'), view().scale]).toEqual([[200, 122], 1]);
    expect(document.querySelectorAll('[data-branch].border-accent')).toHaveLength(3);
    unmount();
    setup({ focusParentId: 'm1' });
    expect(middle('n1')).toEqual([200, 122]);
  });

  it('drags from anywhere without opening a branch, and still opens on a click', () => {
    const { props } = setup();
    const button = screen.getByText('Text o1').closest('button')!;
    const before = view();
    pointer('pointerDown', button, 1, 200, 150);
    pointer('pointerMove', button, 1, 203, 150);
    expect(view()).toEqual(before);
    pointer('pointerMove', button, 1, 240, 130);
    pointer('pointerUp', button, 1, 240, 130);
    fireEvent.click(button, { detail: 1 });
    expect(view()).toMatchObject({ x: before.x + 40, y: before.y - 20 });
    expect(props.onOpen).not.toHaveBeenCalled();
    pointer('pointerDown', button, 1, 200, 150);
    pointer('pointerUp', button, 1, 200, 150);
    fireEvent.click(button, { detail: 1 });
    expect(props.onOpen.mock.calls).toEqual([['o1']]);
  });

  it('pinches around the fingers, and goes on dragging with the one left', () => {
    setup();
    const before = view();
    const area = box('o1');
    pointer('pointerDown', area, 1, 100, 150);
    pointer('pointerDown', area, 2, 300, 150);
    pointer('pointerMove', area, 2, 200, 150);
    expect(view().scale).toBeCloseTo(0.5);
    // What was between the fingers still is.
    expect((150 - view().x) / view().scale).toBeCloseTo(200 - before.x);
    pointer('pointerUp', area, 2, 200, 150);
    const after = view();
    pointer('pointerMove', area, 1, 110, 160);
    expect(view().x - after.x).toBeCloseTo(10);
    expect(view().scale).toBeCloseTo(0.5);
  });

  it('zooms with the wheel and buttons, fits everything, and goes back to the current branch', () => {
    setup();
    fireEvent.wheel(box('o1'), { deltaY: 100, clientX: 200, clientY: 150 });
    expect(view().scale).toBeLessThan(1);
    fireEvent.click(screen.getByRole('button', { name: 'Zoom in' }));
    expect(view().scale).toBeGreaterThan(1);
    fireEvent.click(screen.getByRole('button', { name: 'Fit all' }));
    const { x, scale } = view();
    expect(x).toBeGreaterThanOrEqual(0);
    expect(x + parseFloat(world().style.width) * scale).toBeLessThanOrEqual(400);
    fireEvent.click(screen.getByRole('button', { name: 'Here' }));
    expect([middle('o1'), view().scale]).toEqual([[200, 122], 1]);
  });

  it('holds the view still when a branch elsewhere goes', () => {
    const { rerender, props } = setup();
    const before = middle('o1');
    const fewer = buildChatTree(nodes.filter((n) => n.id !== 'p2'));
    rerender(<ChatBranchCanvas {...props} tree={fewer} path={resolveActivePath(fewer, 'o1')} deletedCount={1} />);
    expect(middle('o1')).toEqual(before);
    fireEvent.click(screen.getByRole('button', { name: 'Undo' }));
    expect(props.onUndo).toHaveBeenCalledOnce();
  });

  it('brings the branch you land on into view when the one you were on goes', () => {
    const { rerender, props } = setup();
    const fewer = buildChatTree(nodes.filter((n) => !['n1', 'o1'].includes(n.id)));
    rerender(<ChatBranchCanvas {...props} tree={fewer} path={resolveActivePath(fewer, 'm2')} />);
    const [x, y] = middle('m1');
    expect([x >= 124 && x <= 276, y >= 58 && y <= 242]).toEqual([true, true]);
  });

  it('asks about deleting inside the panel, where it can be reached', () => {
    const { props } = setup();
    fireEvent.click(screen.getByRole('button', { name: 'Delete Route' }));
    const ask = screen.getByRole('alertdialog');
    expect(ask.closest('dialog')).not.toBeNull();
    expect(ask.closest('.origin-top-left')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Delete' }));
    expect(props.onDelete.mock.calls).toEqual([['n1']]);
  });

  it('closes on Escape', () => {
    const { props } = setup();
    fireEvent(screen.getByRole('dialog'), new Event('cancel', { cancelable: true }));
    expect(props.onClose).toHaveBeenCalledOnce();
  });
});
