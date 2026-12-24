import type { Character, CharacterListItem, PersonaAgentSettings, PersonaEntry } from '../../db/characterTypes';
import { basePromptTokens } from '../hosts/contextUsage';
import { createPersonaHost, type PersonaReview } from '../hosts/persona/createHost';
import { PERSONA_LOOKUP_TOOLS } from '../hosts/persona/schemas';
import { applyPersonaReview, personaChanges } from '../review/persona';
import { skillMentions } from '../ui/mentions';
import type { AgentItem } from './types';
import { AGENT_NAME } from '../../utils/agentName';

interface SourceCharacter {
  id: string;
  copyPortrait: boolean;
}

/** The character a run starts from, set just before it is asked for. */
export function createSourceHolder() {
  let source: SourceCharacter | undefined;
  return {
    get: () => source,
    set: (next: SourceCharacter | undefined) => { source = next; },
  };
}

export interface PersonaItemOptions {
  draft: PersonaEntry;
  isNew: boolean;
  library: PersonaEntry[];
  characters: CharacterListItem[];
  getCharacter: (id: string) => Promise<Character | undefined>;
  preferences?: PersonaAgentSettings;
  getSource: () => SourceCharacter | undefined;
  suggestions: readonly string[];
  onApply: (update: (latest: PersonaEntry) => PersonaEntry) => void;
}

export function personaItem(options: PersonaItemOptions): AgentItem<PersonaReview> {
  const { draft, isNew, library, characters, getCharacter, preferences, getSource, suggestions, onApply } = options;
  const host = { draft, isNew, library, characters, getCharacter, preferences };
  const changes = (pending: PersonaReview) => personaChanges(pending, draft);
  return {
    type: 'persona',
    id: draft.id,
    emptyBody: 'Describe who you want to play, or start from a character in your vault.',
    contextLabels: ['Persona draft'],
    contextEmptyHint: `${AGENT_NAME} can look up personas and cards.`,
    composerHint: 'Review changes, then save in the editor',
    suggestions,
    mentions: (skills) => [
      ...skillMentions(skills),
      ...characters.map((item) => ({ label: item.name, detail: 'Character' })),
      ...library.map((item) => ({ label: item.name, detail: 'Persona' })),
    ],
    entries: [],
    lookupTools: PERSONA_LOOKUP_TOOLS,
    alwaysReview: true,
    flushDraft: () => undefined,
    createHost: (run) => createPersonaHost({ ...host, skills: run.skills, source: getSource(), onReview: run.stage }),
    basePromptTokens: (skills) => {
      const { buildSystemPrompt, tools } = createPersonaHost({ ...host, skills, onReview: () => undefined });
      return basePromptTokens(buildSystemPrompt({ extraChunks: [] }), tools);
    },
    isEmpty: () => false,
    changes,
    applyReview: async (pending, _shown, decisions) => {
      onApply((latest) => applyPersonaReview(latest, changes(pending), decisions));
      return 'saved';
    },
  };
}
