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
  tool('list_personas', 'List saved personas with short descriptions. Optional offset for the next page.', ['offset'], []),
  tool('search_personas', 'Find saved personas by name, title or description.', ['query', 'offset'], ['query']),
  tool('read_persona', 'Read a saved persona by ID or "draft" for the open working copy.', ['id']),
  tool('search_characters', 'Find character cards by name. Empty query lists all. Optional offset for pagination.', ['query', 'offset'], ['query']),
  tool('read_character', 'Read character card text by ID.', ['id']),
  tool('read_lorebook', 'Read the embedded lorebook by character ID. Optional query filters entries by text.', ['id', 'query', 'offset'], ['id']),
  tool('create_persona', 'Fill the new persona draft for review. ' + portrait, fields, ['name', 'description']),
  tool('update_persona', 'Propose complete replacements for supplied fields of the open draft only. ' + portrait, fields, []),
];

export type PersonaToolName = typeof personaTools[number]['name'];
export const PERSONA_TOOL_SPECS = [...personaTools, SUGGEST_NAMES_TOOL_SPEC];
export const PERSONA_LOOKUP_TOOLS = new Set([
  ...PERSONA_TOOL_SPECS.map(tool => tool.name).filter(name => name !== 'create_persona' && name !== 'update_persona'),
  'read_skill',
]);
