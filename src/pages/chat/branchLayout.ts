import type { ChatBranch } from '../../services/chat';

export interface BoxSize {
  width: number;
  height: number;
  /** Space between boxes side by side, and between a box and the ones below it. */
  gapX: number;
  gapY: number;
}

export interface PlacedBranch {
  branch: ChatBranch;
  x: number;
  y: number;
}

export interface BranchLayout {
  boxes: PlacedBranch[];
  byId: Map<string, PlacedBranch>;
  width: number;
  height: number;
}

/** The outer edges of a branch and everything below it, a level at a time, measured from its own middle. */
interface Outline {
  left: number[];
  right: number[];
}

/** A box for each branch, centred above the ones that come off it. `list` has each branch before those. */
export function branchLayout(list: readonly ChatBranch[], size: BoxSize): BranchLayout {
  const apart = size.width + size.gapX;
  const offsets = new Map<ChatBranch, number>();
  const outlines = new Map<ChatBranch, Outline>();
  for (let index = list.length - 1; index >= 0; index -= 1) {
    const branch = list[index];
    const all: Outline = { left: [], right: [] };
    const places: number[] = [];
    for (const child of branch.children) {
      const { left, right } = outlines.get(child) as Outline;
      outlines.delete(child);
      let place = places.length > 0 ? -Infinity : 0;
      for (let level = 0; level < Math.min(left.length, all.right.length); level += 1) {
        place = Math.max(place, all.right[level] - left[level] + apart);
      }
      for (let level = 0; level < left.length; level += 1) {
        if (level >= all.left.length) all.left.push(left[level] + place);
        all.right[level] = right[level] + place;
      }
      places.push(place);
    }
    const middle = places.length > 0 ? (places[0] + places[places.length - 1]) / 2 : 0;
    branch.children.forEach((child, i) => offsets.set(child, places[i] - middle));
    outlines.set(branch, {
      left: [0, ...all.left.map((x) => x - middle)],
      right: [0, ...all.right.map((x) => x - middle)],
    });
  }

  const byId = new Map<string, PlacedBranch>();
  const boxes = list.map((branch) => {
    const parent = branch.parent && byId.get(branch.parent.id);
    const box: PlacedBranch = {
      branch,
      x: (parent?.x ?? 0) + (offsets.get(branch) ?? 0),
      y: parent ? parent.y + size.height + size.gapY : 0,
    };
    byId.set(branch.id, box);
    return box;
  });
  let first = Infinity;
  let last = -Infinity;
  let bottom = 0;
  for (const { x, y } of boxes) {
    first = Math.min(first, x);
    last = Math.max(last, x);
    bottom = Math.max(bottom, y);
  }
  for (const box of boxes) box.x -= first;
  return boxes.length === 0
    ? { boxes, byId, width: 0, height: 0 }
    : { boxes, byId, width: last - first + size.width, height: bottom + size.height };
}

/** The line from a box down to one that comes off it, with rounded corners. */
export function branchLine(from: PlacedBranch, to: PlacedBranch, size: BoxSize): string {
  const x1 = from.x + size.width / 2;
  const x2 = to.x + size.width / 2;
  const top = from.y + size.height;
  const turn = to.y - size.gapY / 2;
  if (Math.abs(x2 - x1) < 1) return `M ${x1} ${top} V ${to.y}`;
  const side = Math.sign(x2 - x1);
  const round = Math.min(10, Math.abs(x2 - x1) / 2, size.gapY / 2);
  return `M ${x1} ${top} V ${turn - round} Q ${x1} ${turn} ${x1 + side * round} ${turn} H ${x2 - side * round} Q ${x2} ${turn} ${x2} ${turn + round} V ${to.y}`;
}
