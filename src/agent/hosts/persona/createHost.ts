import { DEFAULT_PERSONA_AGENT, PERSONA_LENGTHS, type PersonaAgentSettings } from '../../../db/characterTypes';
import type { AgentSkill, Character, PersonaEntry } from '../../../db/characterTypes';
import { buildSystemPrompt } from '../../../services/PromptBuilder';
import { HISTORY_NOTES_GUIDE, NATIVE_TOOL_INTRO } from '../../core/prompts';
import type { AgentHost } from '../../core/types';
import { suggestNames } from '../names/suggestNames';
import { formatSkillsSection, readSkill, READ_SKILL_TOOL_SPEC, usableSkills } from '../skills';
import type { VaultEdits } from '../vault/edits';
import { VAULT_GUIDE, VAULT_TOOL_SPECS } from '../vault/schemas';
import { vaultSource, type VaultSource } from '../vault/source';
import { createVaultTools } from '../vault/tools';
import { PERSONA_TOOL_SPECS } from './schemas';

export interface PersonaReview {
  original: PersonaEntry;
  proposed: PersonaEntry;
  /** The persona was not in the vault when the run started. */
  isNew?: boolean;
}

interface PersonaHostOptions {
  draft: PersonaEntry;
  isNew: boolean;
  library: PersonaEntry[];
  vault?: VaultSource;
  vaultEdits?: VaultEdits;
  getCharacter: (id: string) => Promise<Character | undefined>;
  skills?: readonly AgentSkill[];
  preferences?: PersonaAgentSettings;
  source?: { id: string; copyPortrait: boolean };
  onReview: (review: PersonaReview) => void;
}

function textFields({ id, name, title, description }: PersonaEntry) {
  return { id, name, title, description };
}

export function createPersonaHost(options: PersonaHostOptions): AgentHost {
  const { draft, isNew, library, getCharacter, onReview } = options;
  let proposed = { ...draft };
  const preferences = options.preferences ?? DEFAULT_PERSONA_AGENT;
  const target = preferences.length === 'custom' ? preferences.customTokens : PERSONA_LENGTHS[preferences.length];
  const enabled = usableSkills(options.skills);
  const writing = enabled.find(skill => skill.id === preferences.skillId);
  const skills = enabled.filter(skill => skill !== writing && skill.id !== DEFAULT_PERSONA_AGENT.skillId);
  const tools = [...PERSONA_TOOL_SPECS, ...VAULT_TOOL_SPECS, ...(skills.length ? [READ_SKILL_TOOL_SPEC] : [])];
  const draftContext = (isNew ? 'New' : 'Existing') + ' draft: ' + JSON.stringify(textFields(draft));
  const instructions = [
    NATIVE_TOOL_INTRO,
    HISTORY_NOTES_GUIDE,
    'Help the user write their own playable persona. {{user}} is the player and {{char}} is their chat partner. Title is display only.',
    'For requested changes, call create_persona for a blank new draft or update_persona for edits. create_item, update_item, and delete_item are for other items, never this draft. Only a successful tool call opens review. Never present prose as a staged change. Change only the fields requested, then briefly summarize.',
    'The user reviews changes to the open draft and saves manually. The current draft supersedes earlier messages.',
    VAULT_GUIDE,
    'For @ mentions, look up the named character or persona.',
    'To become a character, read their description, personality, scenario and physical_description, adapt it to the player perspective and copy its portrait. For someone new in their world, read the card and its entries, invent a distinct identity and omit the portrait.',
    writing ? '## Writing skill (already loaded)\n' + writing.name + '\n' + writing.content : '',
    preferences.length === 'compact'
      ? 'Compact mode. Use the fewest words that preserve the requested facts. Usually 2–4 short sentences suffice. The ' + target + ' tokens are a budget with no minimum. Stop as soon as the facts are covered.'
      : 'Aim for about ' + target + ' tokens in the persona description. This is a soft target. Never pad a concise description.',
    'Explicit user requests override length and skill preferences.',
    skills.length ? formatSkillsSection(skills) : '',
  ];
  const vaultTools = createVaultTools(options.vault ?? vaultSource, () => ({
    type: 'persona', id: draft.id, name: proposed.name, title: proposed.title ?? '', description: proposed.description,
  }), options.vaultEdits);
  return {
    tools,
    toolNames: tools.map(tool => tool.name),
    buildSystemPrompt: ({ extraChunks }) => buildSystemPrompt(instructions.filter(Boolean).join('\n\n'), [draftContext, ...extraChunks]),
    extraContextChunks: async () => [],
    async execute(action) {
      const { name, headers } = action;
      const result = (message: string, ok = true) => ({ toolName: name, message, ok });
      const fromVault = vaultTools(action);
      if (fromVault) return fromVault;
      if (name === 'read_skill') return readSkill(enabled, action);
      if (name === 'suggest_names') return suggestNames(action, library.map(item => item.name));
      if (name !== 'update_persona' && name !== 'create_persona') return result('Unknown tool', false);
      if (name === 'create_persona' && (!isNew || !headers.name?.trim() || !headers.description?.trim())) {
        return result('Creation requires a new draft, name and description. Use update_persona for edits.', false);
      }
      if (Object.keys(headers).some(key => !['name', 'title', 'description', 'portrait_character_id'].includes(key))) {
        return result('Only the open draft can be changed. Supply supported fields only.', false);
      }
      const patch: Partial<PersonaEntry> = {};
      for (const key of ['name', 'title', 'description'] as const) {
        if (headers[key] != null) patch[key] = headers[key];
      }
      if (headers.portrait_character_id && !options.source) {
        const source = await getCharacter(headers.portrait_character_id);
        if (!source?.imageData) return result('Portrait unavailable. Omit portrait_character_id.', false);
        patch.avatar = source.imageData;
      }
      if (!Object.keys(patch).length || patch.name?.trim() === '') return result('Supply fields and keep the name nonblank.', false);
      proposed = { ...proposed, ...patch };
      return result('Proposed changes to ' + Object.keys(patch).join(', '));
    },
    async flush() {
      const fields = ['name', 'title', 'description', 'avatar'] as const;
      if (!fields.some(key => (proposed[key] ?? '') !== (draft[key] ?? ''))) return;
      if (options.source?.copyPortrait) {
        const card = await getCharacter(options.source.id);
        if (card?.imageData) proposed.avatar = card.imageData;
      }
      onReview({ original: draft, proposed, ...(isNew && { isNew }) });
    },
  };
}
