import type { VaultChatNode } from '../../db/characterTypes';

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
function deepestLeaf(tree: ChatTree, startId: string | null): string | null {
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
