import { WI_POSITION } from './entries';
import type { WorldInfoActivation } from './scan';

export type DepthRole = 0 | 1 | 2;

export interface DepthInjection {
  depth: number;
  role: DepthRole;
  content: string;
}

export interface WorldInfoInsertions {
  before: string;
  after: string;
  anTop: string;
  anBottom: string;
  emTop: string;
  emBottom: string;
  depth: DepthInjection[];
}

export const EMPTY_WORLD_INFO: WorldInfoInsertions = {
  before: '',
  after: '',
  anTop: '',
  anBottom: '',
  emTop: '',
  emBottom: '',
  depth: [],
};

/** Activations arrive lowest order first, which is the order SillyTavern writes them in. */
export function buildInsertions(activations: readonly WorldInfoActivation[]): WorldInfoInsertions {
  const slots: Record<number, string[]> = {};
  const depthGroups = new Map<string, DepthInjection>();
  for (const { entry, content } of activations) {
    if (!content.trim()) continue;
    if (entry.position === WI_POSITION.atDepth) {
      const key = `${entry.depth}:${entry.role}`;
      const existing = depthGroups.get(key);
      if (existing) existing.content += `\n${content}`;
      else depthGroups.set(key, { depth: entry.depth, role: entry.role, content });
      continue;
    }
    (slots[entry.position] ??= []).push(content);
  }
  const join = (position: number) => (slots[position] ?? []).join('\n');
  return {
    before: join(WI_POSITION.before),
    after: join(WI_POSITION.after),
    anTop: join(WI_POSITION.anTop),
    anBottom: join(WI_POSITION.anBottom),
    emTop: join(WI_POSITION.emTop),
    emBottom: join(WI_POSITION.emBottom),
    depth: [...depthGroups.values()].sort((a, b) => b.depth - a.depth || a.role - b.role),
  };
}
