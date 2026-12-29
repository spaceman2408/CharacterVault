import { describe, expect, it } from 'vitest';
import type { VaultChatNode } from '../../../src/db/characterTypes';
import { branchLayout, branchLine } from '../../../src/pages/chat/branchLayout';
import { centerOn, fitAll, keepOnScreen, showArea, zoomAt } from '../../../src/pages/chat/canvasView';
import { buildChatTree, chatBranches } from '../../../src/services/chat';

const size = { width: 100, height: 50, gapX: 10, gapY: 30 };

/** A chat from pairs of branch and parent, in the order they were made. */
function layoutOf(pairs: [string, string | null][]) {
  const nodes = pairs.map(([id, parentId], at): VaultChatNode => ({
    id, parentId, chatId: 'chat', role: 'user', swipes: [id], activeSwipe: 0,
    createdAt: String(at).padStart(6, '0'), ...(parentId ? { branch: {} } : {}),
  }));
  return branchLayout(chatBranches(buildChatTree(nodes)).list, size);
}

describe('branchLayout', () => {
  it('centres a parent above its branches, oldest on the left', () => {
    const { byId, width, height } = layoutOf([['main', null], ['a', 'main'], ['b', 'main'], ['c', 'main'], ['a1', 'a']]);
    const at = (id: string) => [byId.get(id)!.x, byId.get(id)!.y];
    expect([at('main'), at('a'), at('b'), at('c'), at('a1')]).toEqual([[110, 0], [0, 80], [110, 80], [220, 80], [0, 160]]);
    expect([width, height]).toEqual([320, 210]);
  });

  it('never overlaps boxes, in any shape of tree', () => {
    let seed = 7;
    const random = (below: number) => (seed = (seed * 48271) % 2147483647) % below;
    for (let round = 0; round < 40; round += 1) {
      const pairs: [string, string | null][] = [['0', null]];
      for (let i = 1; i < 60; i += 1) pairs.push([`${i}`, `${random(i)}`]);
      const { boxes, byId, width } = layoutOf(pairs);
      expect(boxes).toHaveLength(60);
      const rows = new Map<number, number[]>();
      for (const box of boxes) {
        rows.set(box.y, [...(rows.get(box.y) ?? []), box.x]);
        const kids = box.branch.children.map((child) => byId.get(child.id)!.x);
        if (kids.length > 0) expect(box.x).toBeCloseTo((kids[0] + kids[kids.length - 1]) / 2);
        expect(box.x).toBeGreaterThanOrEqual(0);
        expect(box.x + size.width).toBeLessThanOrEqual(width + 0.001);
      }
      for (const xs of rows.values()) {
        xs.sort((a, b) => a - b).forEach((x, i) => i > 0 && expect(x - xs[i - 1]).toBeGreaterThanOrEqual(109.999));
      }
    }
  });

  it('copes with a very long chain and with nothing', () => {
    const chain = Array.from({ length: 2000 }, (_, i): [string, string | null] => [`${i}`, i ? `${i - 1}` : null]);
    expect(layoutOf(chain).width).toBe(100);
    expect(branchLayout([], size)).toMatchObject({ boxes: [], width: 0, height: 0 });
  });

  it('draws a straight line down to a box right below', () => {
    const { byId } = layoutOf([['main', null], ['a', 'main']]);
    expect(branchLine(byId.get('main')!, byId.get('a')!, size)).toBe('M 50 50 V 80');
  });
});

describe('canvasView', () => {
  const screen = { width: 400, height: 300 };
  const content = { width: 1000, height: 600 };

  it('zooms around the pointer, within limits', () => {
    const view = zoomAt({ x: 10, y: 20, scale: 1 }, 110, 70, 0.5, screen, content);
    expect(view).toEqual({ x: 60, y: 45, scale: 0.5 });
    expect(zoomAt(view, 0, 0, 100, screen, content).scale).toBe(1.5);
    expect(zoomAt(view, 0, 0, 0.001, screen, content).scale).toBe(0.25);
    expect(zoomAt(view, 0, 0, 0.001, screen, { width: 10000, height: 600 }).scale).toBeCloseTo(0.0352);
  });

  it('keeps part of the tree on screen', () => {
    expect(keepOnScreen({ x: 9999, y: -9999, scale: 1 }, screen, content)).toMatchObject({ x: 320, y: -520 });
    expect(keepOnScreen({ x: -9999, y: 9999, scale: 0.05 }, screen, content)).toMatchObject({ x: 0, y: 270 });
  });

  it('fits everything, without blowing up a small tree', () => {
    expect(fitAll(screen, content)).toMatchObject({ scale: 0.352, x: 24 });
    expect(fitAll(screen, { width: 100, height: 50 })).toEqual({ scale: 1, x: 150, y: 125 });
  });

  it('moves only as far as needed to show a box', () => {
    const view = centerOn({ x: 0, y: 0, width: 100, height: 50 }, screen, 1);
    expect(showArea(view, { x: 0, y: 0, width: 100, height: 50 }, screen)).toEqual(view);
    expect(showArea(view, { x: 500, y: 0, width: 100, height: 50 }, screen)).toEqual({ ...view, x: -224 });
  });
});
