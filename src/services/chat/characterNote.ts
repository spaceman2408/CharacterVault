import type { Character, LorebookDepthRole } from '../../db/characterTypes';

export interface CharacterNote {
  text: string;
  depth: number;
  role: LorebookDepthRole;
}

const DEFAULT_DEPTH = 4;
const ROLES: Record<string, LorebookDepthRole> = { system: 0, user: 1, assistant: 2 };

/** SillyTavern's Character's Note, which cards keep in `extensions.depth_prompt`. */
export function characterNote(character: Pick<Character, 'data'>): CharacterNote | undefined {
  const raw = character.data.extensions?.depth_prompt;
  if (!raw || typeof raw !== 'object') return undefined;
  const { prompt, depth, role } = raw as { prompt?: unknown; depth?: unknown; role?: unknown };
  if (typeof prompt !== 'string' || !prompt.trim()) return undefined;
  const parsed = typeof depth === 'number' || (typeof depth === 'string' && depth.trim()) ? Number(depth) : NaN;
  return {
    text: prompt,
    depth: Number.isFinite(parsed) ? Math.max(0, Math.round(parsed)) : DEFAULT_DEPTH,
    role: (typeof role === 'string' ? ROLES[role.toLowerCase()] : undefined) ?? 0,
  };
}
