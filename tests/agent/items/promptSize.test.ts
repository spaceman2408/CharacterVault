import { describe, expect, it, vi } from 'vitest';
import { characterItem } from '../../../src/agent/items/character';
import { lorebookItem } from '../../../src/agent/items/lorebook';
import type { AgentItem } from '../../../src/agent/items/types';
import { personaItem } from '../../../src/agent/items/persona';
import { DEFAULT_AGENT_SKILLS } from '../../../src/db/defaultAgentSkills';
import { createEmptyCharacterBook, type CharacterSpec } from '../../../src/db/characterTypes';

/** Sent with every request before the item or the chat. Shorten a tool before raising this. */
const LIMIT = 5000;

const spec: CharacterSpec = {
  name: '', description: '', personality: '', scenario: '', first_mes: '', mes_example: '',
  system_prompt: '', post_history_instructions: '', alternate_greetings: [], physical_description: '',
};
const shared = {
  id: 'x', getCustomContext: async () => null, customContextChars: 0, flushDraft: vi.fn(), takeSnapshot: async () => undefined,
};
const book = createEmptyCharacterBook('');

describe('instructions and tools on an empty item', () => {
  it.each([
    ['character', characterItem({ ...shared, spec, book, persist: async () => true })],
    ['lorebook', lorebookItem({ ...shared, book, getBook: () => book, setBook: async () => true })],
    ['persona', personaItem({
      draft: { id: 'x', name: '', description: '' }, isNew: true, library: [], characters: [],
      getCharacter: async () => undefined, getSource: () => undefined, suggestions: [], onApply: vi.fn(),
    })],
  ] as [string, { basePromptTokens: AgentItem<unknown>['basePromptTokens'] }][])('stay under the limit for a %s', (_type, item) => {
    expect(item.basePromptTokens(DEFAULT_AGENT_SKILLS)).toBeLessThanOrEqual(LIMIT);
  });
});
