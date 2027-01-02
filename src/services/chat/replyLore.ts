import type { StoredChatPromptSummary, VaultChatNode } from '../../db/characterTypes';

type ActiveEntry = NonNullable<StoredChatPromptSummary['worldInfo']>['entries'][number];

export interface LoreRow {
  key?: string;
  label: string;
  /** The quoted word that triggered it. */
  reason: string;
  /** How many new entries led to this one. */
  depth: number;
}

export interface ReplyLore {
  /** The request that wrote the reply. */
  prompt?: StoredChatPromptSummary;
  /** Entries that were not active in the reply before, each followed by those it set off. */
  rows: LoreRow[];
  alwaysOn: number;
  stillOn: number;
}

const promptOf = (node: VaultChatNode) => node.stats?.[node.activeSwipe]?.prompt;

/** What the latest reply on the branch brought in, compared with the reply before it. */
export function replyLore(path: readonly VaultChatNode[]): ReplyLore {
  const replies = path.filter((node) => node.role === 'character');
  const prompt = replies.length > 0 ? promptOf(replies[replies.length - 1]) : undefined;
  const entries = prompt?.worldInfo?.entries ?? [];
  const before = replies.slice(0, -1).map(promptOf).filter((earlier) => earlier !== undefined).at(-1)?.worldInfo?.entries ?? [];
  const wasOn = (entry: ActiveEntry) => before.some((old) => (old.key && entry.key ? old.key === entry.key : old.label === entry.label));

  const constants = entries.filter((entry) => entry.reason === 'constant');
  const fresh = entries.filter((entry) => entry.reason !== 'constant' && entry.reason !== 'sticky' && !wasOn(entry));
  const keys = new Set(fresh.map(({ key }) => key));
  const rows: LoreRow[] = [];
  const add = (entry: ActiveEntry, depth: number) => {
    rows.push({ key: entry.key, label: entry.label, reason: entry.reason, depth });
    if (entry.key) fresh.filter(({ parent }) => parent === entry.key).forEach((child) => add(child, depth + 1));
  };
  fresh.filter(({ parent }) => !parent || !keys.has(parent)).forEach((entry) => add(entry, 0));
  return { prompt, rows, alwaysOn: constants.length, stillOn: entries.length - constants.length - fresh.length };
}
