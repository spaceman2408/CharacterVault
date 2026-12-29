import type { AgentToolSpec } from '../../core/types';
import { SUGGEST_NAMES_TOOL_SPEC } from '../names/suggestNames';

function tool<T extends string>(name: T, description: string, keys: string[], required: string[] = keys) {
  return {
    name, description,
    parameters: {
      type: 'object', additionalProperties: false, required,
      properties: Object.fromEntries(keys.map(key => [key, { type: 'string' }])),
    },
  } satisfies AgentToolSpec;
}

const fields = ['name', 'title', 'description', 'portrait_character_id'];
const portrait = 'Set portrait_character_id only to copy a character portrait when becoming that character.';
export const personaTools = [
  tool('create_persona', 'Fill the new persona draft for review. ' + portrait, fields, ['name', 'description']),
  tool('update_persona', 'Propose complete replacements for supplied fields of the open draft only. ' + portrait, fields, []),
];

export type PersonaToolName = typeof personaTools[number]['name'];
export const PERSONA_TOOL_SPECS = [...personaTools, SUGGEST_NAMES_TOOL_SPEC];
