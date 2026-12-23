import type { VaultChat, VaultChatNode } from '../../db/characterTypes';

export interface ChatTree {
  byId: Map<string, VaultChatNode>;
  children: Map<string | null, VaultChatNode[]>;
}

export function buildChatTree(nodes: readonly VaultChatNode[]): ChatTree {
  const byId = new Map<string, VaultChatNode>();
  const children = new Map<string | null, VaultChatNode[]>();
  for (const node of nodes) byId.set(node.id, node);
  for (const node of nodes) {
    const parentKey = node.parentId !== null && byId.has(node.parentId) ? node.parentId : null;
    const list = children.get(parentKey);
    if (list) list.push(node);
    else children.set(parentKey, [node]);
  }
  for (const list of children.values()) {
    list.sort((a, b) => a.createdAt.localeCompare(b.createdAt) || a.id.localeCompare(b.id));
  }
  return { byId, children };
}

/** Newest descendant chain below a node, so a stale or missing leaf still shows a full path. */
export function deepestLeaf(tree: ChatTree, startId: string | null): string | null {
  let current = startId;
  for (;;) {
    const kids = tree.children.get(current);
    if (!kids || kids.length === 0) return current;
    current = kids[kids.length - 1].id;
  }
}

/** Root-to-leaf path for the given leaf. Falls back to the newest branch when the leaf is gone. */
export function resolveActivePath(tree: ChatTree, leafId: string | null): VaultChatNode[] {
  const start = leafId !== null && tree.byId.has(leafId) ? leafId : deepestLeaf(tree, null);
  const path: VaultChatNode[] = [];
  const seen = new Set<string>();
  let current = start;
  while (current !== null) {
    if (seen.has(current)) break;
    seen.add(current);
    const node = tree.byId.get(current);
    if (!node) break;
    path.push(node);
    current = node.parentId;
  }
  return path.reverse();
}

export function activeText(node: VaultChatNode): string {
  return node.swipes[node.activeSwipe] ?? node.swipes[0] ?? '';
}

export function greetingsFromSpec(spec: { first_mes?: string; alternate_greetings?: string[] }): string[] {
  return [spec.first_mes ?? '', ...(spec.alternate_greetings ?? [])].filter((g) => g.trim() !== '');
}

export function greetingForPersona(nodes: readonly VaultChatNode[], userName: string): VaultChatNode | null {
  const root = nodes[0];
  if (nodes.length !== 1 || root.parentId !== null || root.role !== 'character' || root.stats?.some(Boolean)) return null;
  return root.userName === userName ? null : { ...root, userName };
}

export function childrenOf(tree: ChatTree, id: string | null): VaultChatNode[] {
  return tree.children.get(id) ?? [];
}

/** The node and everything below it, on every branch. */
export function subtreeIds(tree: ChatTree, id: string): string[] {
  const ids = new Set<string>();
  const stack = [id];
  while (stack.length > 0) {
    const current = stack.pop() as string;
    if (!tree.byId.has(current) || ids.has(current)) continue;
    ids.add(current);
    for (const child of childrenOf(tree, current)) stack.push(child.id);
  }
  return [...ids];
}

function childrenFirst(tree: ChatTree): VaultChatNode[] {
  const order = childrenOf(tree, null).slice();
  for (let i = 0; i < order.length; i += 1) order.push(...childrenOf(tree, order[i].id));
  return order.reverse();
}

/** How many messages each node's subtree holds, itself included. */
export function subtreeSizes(tree: ChatTree): Map<string, number> {
  const sizes = new Map<string, number>();
  for (const node of childrenFirst(tree)) {
    sizes.set(node.id, childrenOf(tree, node.id).reduce((sum, child) => sum + (sizes.get(child.id) ?? 0), 1));
  }
  return sizes;
}

/** When anything in each node's subtree was last visited or, if never visited, written. */
export function subtreeActivity(tree: ChatTree, visits: Record<string, string> | undefined): Map<string, string> {
  const latest = new Map<string, string>();
  for (const node of childrenFirst(tree)) {
    let at = visits?.[node.id] ?? node.createdAt;
    for (const child of childrenOf(tree, node.id)) {
      const below = latest.get(child.id);
      if (below && below > at) at = below;
    }
    latest.set(node.id, at);
  }
  return latest;
}

/** Adds text after an existing message the way a continuation reads, with a space only where needed. */
export function joinContinuation(original: string, addition: string): string {
  if (!original || !addition) return original + addition;
  const needsSpace = !/\s$/.test(original) && /^[\p{L}\p{N}"*([]/u.test(addition);
  return needsSpace ? `${original} ${addition}` : original + addition;
}

/** The spot in a node's subtree that was active last, else its newest ending. */
export function rememberedLeaf(
  tree: ChatTree,
  visits: Record<string, string> | undefined,
  startId: string,
): string | null {
  let best: { id: string; at: string; depth: number } | null = null;
  const stack: { id: string; depth: number }[] = [{ id: startId, depth: 0 }];
  while (stack.length > 0) {
    const { id, depth } = stack.pop() as { id: string; depth: number };
    const at = visits?.[id];
    if (at && (!best || at > best.at || (at === best.at && depth > best.depth))) best = { id, at, depth };
    for (const child of childrenOf(tree, id)) stack.push({ id: child.id, depth: depth + 1 });
  }
  return best?.id ?? deepestLeaf(tree, startId);
}

export type ChatLeafState = Pick<VaultChat, 'activeLeafId' | 'leafVisits' | 'previousLeafId'>;

/** Moves the active leaf and records the visit; a jump also remembers where it came from. */
export function moveLeaf(
  chat: ChatLeafState,
  leafId: string | null,
  options: { jump?: boolean; removed?: ReadonlySet<string>; now?: string } = {},
): ChatLeafState {
  const { jump = false, removed, now = new Date().toISOString() } = options;
  const leafVisits: Record<string, string> = {};
  for (const [id, at] of Object.entries(chat.leafVisits ?? {})) {
    if (!removed?.has(id)) leafVisits[id] = at;
  }
  if (leafId) leafVisits[leafId] = now;
  let previousLeafId = chat.previousLeafId ?? null;
  if (jump && chat.activeLeafId !== leafId) previousLeafId = chat.activeLeafId;
  if (previousLeafId && removed?.has(previousLeafId)) previousLeafId = null;
  return { activeLeafId: leafId, leafVisits, previousLeafId };
}

/** Puts back the position a chat had before messages were deleted, keeping visits made since. */
export function restoredLeafState(current: ChatLeafState, before: ChatLeafState): ChatLeafState {
  return {
    activeLeafId: before.activeLeafId,
    previousLeafId: before.previousLeafId ?? null,
    leafVisits: { ...before.leafVisits, ...current.leafVisits },
  };
}

/** A stretch of messages from a split (or the start) to the next split or the end. */
export interface BranchRun {
  startId: string;
  endId: string;
  length: number;
  children: BranchRun[];
}

export function branchOutline(tree: ChatTree): BranchRun[] {
  const run = (startId: string): BranchRun => {
    let endId = startId;
    let length = 1;
    for (;;) {
      const kids = childrenOf(tree, endId);
      if (kids.length !== 1) return { startId, endId, length, children: kids.map((kid) => run(kid.id)) };
      endId = kids[0].id;
      length += 1;
    }
  };
  return childrenOf(tree, null).map((root) => run(root.id));
}
