import type { VaultChatNode } from '../../db/characterTypes';

/** A stretch of messages shown and sent as one summary. */
export interface ChatSummary {
  /** The last message of the range, which stores the summary. */
  node: VaultChatNode;
  /** The messages it stands for, oldest first, `node` included. */
  nodes: readonly VaultChatNode[];
  text: string;
}

export type ChatPathItem = VaultChatNode | ChatSummary;

export function isSummary(item: ChatPathItem): item is ChatSummary {
  return 'nodes' in item;
}

/** The branch with each summary in place of its messages. Where two overlap, the later one wins. */
export function foldSummaries(path: readonly VaultChatNode[]): ChatPathItem[] {
  const positions = new Map(path.map((node, index) => [node.id, index]));
  const items: ChatPathItem[] = [];
  for (let end = path.length - 1; end >= 0; end -= 1) {
    const node = path[end];
    const start = node.summary?.text.trim() ? positions.get(node.summary.startId) : undefined;
    if (!node.summary || start === undefined || start > end) {
      items.push(node);
      continue;
    }
    items.push({ node, nodes: path.slice(start, end + 1), text: node.summary.text });
    end = start;
  }
  return items.reverse();
}
