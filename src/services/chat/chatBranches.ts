import type { Timestamp, VaultChatNode } from '../../db/characterTypes';
import type { ChatTree } from './chatTree';

/** A whole line of messages: the main chat, or what grew from one split. */
export interface ChatBranch {
  /** Its first message. */
  id: string;
  name?: string;
  /** The branch it came off; null for the main chat. */
  parent: ChatBranch | null;
  /** The message it split off after; null for the main chat, or for another first message. */
  splitId: string | null;
  /** Position of the split message in the chat, where the opening is 1; 0 without one. */
  splitNumber: number;
  /** Its own messages: none from before the split or on branches that come off it. */
  nodes: VaultChatNode[];
  /** Oldest first. */
  children: ChatBranch[];
  lastUsed: Timestamp;
}

export interface ChatBranches {
  /** Every branch, each one before the branches that come off it. The main chat is first. */
  list: ChatBranch[];
  /** The branch each message belongs to. */
  byMessage: Map<string, ChatBranch>;
}

export function startsBranch(node: VaultChatNode): boolean {
  return typeof node.branch === 'object' && node.branch !== null;
}

function branchName(node: VaultChatNode): string | undefined {
  const name: unknown = node.branch?.name;
  return (typeof name === 'string' && name.trim()) || undefined;
}

export function chatBranches(tree: ChatTree, visits?: Record<string, Timestamp>): ChatBranches {
  const byMessage = new Map<string, ChatBranch>();
  const roots = tree.children.get(null) ?? [];
  if (roots.length === 0) return { list: [], byMessage };

  const start = (first: VaultChatNode, parent: ChatBranch | null, splitId: string | null, splitNumber: number): ChatBranch => {
    const branch: ChatBranch = { id: first.id, name: branchName(first), parent, splitId, splitNumber, nodes: [first], children: [], lastUsed: '' };
    parent?.children.push(branch);
    return branch;
  };
  const first = roots.find((root) => !startsBranch(root)) ?? roots[0];
  const main = start(first, null, null, 0);
  const waiting = [main];
  for (const root of roots) if (root !== first) waiting.push(start(root, main, null, 0));

  for (const branch of waiting) {
    for (let index = 0; index < branch.nodes.length; index += 1) {
      const node = branch.nodes[index];
      byMessage.set(node.id, branch);
      for (const at of [node.createdAt, visits?.[node.id] ?? '']) if (at > branch.lastUsed) branch.lastUsed = at;
      const replies = tree.children.get(node.id) ?? [];
      const next = replies.find((reply) => !startsBranch(reply));
      if (next) branch.nodes.push(next);
      for (const reply of replies) {
        if (reply !== next) waiting.push(start(reply, branch, node.id, branch.splitNumber + index + 1));
      }
    }
    branch.children.sort((a, b) => a.nodes[0].createdAt.localeCompare(b.nodes[0].createdAt) || a.id.localeCompare(b.id));
  }

  const list: ChatBranch[] = [];
  const stack = [main];
  while (stack.length > 0) {
    const branch = stack.pop() as ChatBranch;
    list.push(branch);
    stack.push(...branch.children.slice().reverse());
  }
  return { list, byMessage };
}

/** Messages that split off without a mark, as in chats from before branches had one. The oldest reply keeps the line. */
export function unmarkedBranches(tree: ChatTree): string[] {
  return [...tree.children.values()].flatMap((replies) =>
    replies.length < 2 ? [] : replies.filter((reply) => !startsBranch(reply)).slice(1).map((reply) => reply.id));
}
