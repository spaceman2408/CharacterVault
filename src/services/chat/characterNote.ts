import type { Character, LorebookDepthRole } from '../../db/characterTypes';

export interface CharacterNote {
  text: string;
  depth: number;
  role: LorebookDepthRole;
}

const DEFAULT_DEPTH = 4;
const ROLES = ['system', 'user', 'assistant'];

/** SillyTavern's Character's Note, which cards keep in `extensions.depth_prompt`. */
export function characterNote(character: Pick<Character, 'data'>): CharacterNote {
  const raw = character.data.extensions?.depth_prompt;
  const { prompt, depth, role } = (raw && typeof raw === 'object' ? raw : {}) as {
    prompt?: unknown;
    depth?: unknown;
    role?: unknown;
  };
  const parsed = typeof depth === 'number' || (typeof depth === 'string' && depth.trim()) ? Number(depth) : NaN;
  const roleIndex = typeof role === 'string' ? ROLES.indexOf(role.toLowerCase()) : 0;
  return {
    text: typeof prompt === 'string' ? prompt : '',
    depth: Number.isFinite(parsed) ? Math.max(0, Math.round(parsed)) : DEFAULT_DEPTH,
    role: Math.max(0, roleIndex) as LorebookDepthRole,
  };
}

export function withCharacterNote(character: Pick<Character, 'data'>, note: CharacterNote): Character['data'] {
  const raw = character.data.extensions?.depth_prompt;
  return {
    ...character.data,
    extensions: {
      ...character.data.extensions,
      depth_prompt: {
        ...(raw && typeof raw === 'object' ? raw : {}),
        prompt: note.text,
        depth: note.depth,
        role: ROLES[note.role],
      },
    },
  };
}
