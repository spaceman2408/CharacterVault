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

export function countMessages(count: number): string {
  return `${count} ${count === 1 ? 'message' : 'messages'}`;
}

export interface SummaryRange {
  startId: string;
  /** Null until the end is picked. */
  endId: string | null;
}

export interface PickedRange {
  startId: string;
  /** Just the start while no end is picked. */
  nodes: readonly VaultChatNode[];
  complete: boolean;
  /** Messages the range can end on: those after the start, up to the next summary. */
  ends: ReadonlySet<string>;
}

/** Checks a pick against the branch being shown. Null when its start is gone or already summarized. */
export function resolveRange(items: readonly ChatPathItem[], range: SummaryRange | null): PickedRange | null {
  const start = range ? items.findIndex((item) => !isSummary(item) && item.id === range.startId) : -1;
  if (!range || start < 0) return null;
  const nodes: VaultChatNode[] = [];
  for (const item of items.slice(start)) {
    if (isSummary(item)) break;
    nodes.push(item);
  }
  const end = nodes.findIndex((node) => node.id === range.endId);
  return {
    startId: range.startId,
    nodes: nodes.slice(0, Math.max(0, end) + 1),
    complete: end > 0,
    ends: new Set(nodes.slice(1).map((node) => node.id)),
  };
}

/** Newest messages a suggested range leaves out, so the current moment stays word for word. */
const KEEP_RECENT = 4;

export interface SuggestedRange {
  startId: string;
  endId: string;
  count: number;
}

/** A range to offer once `interval` messages have passed since the last summary, or since the offer was put off. */
export function suggestRange(
  items: readonly ChatPathItem[],
  interval: number,
  putOffAt?: string,
): SuggestedRange | null {
  const nodes: VaultChatNode[] = [];
  for (const item of items) {
    if (isSummary(item)) nodes.length = 0;
    else nodes.push(item);
  }
  const seen = nodes.slice(nodes.findIndex((node) => node.id === putOffAt) + 1).filter((node) => !node.hidden);
  if (seen.length < interval) return null;
  const firstKept = seen[seen.length - KEEP_RECENT];
  const range = nodes.slice(0, nodes.indexOf(firstKept));
  if (range.length < 2) return null;
  return { startId: range[0].id, endId: range[range.length - 1].id, count: range.length };
}
