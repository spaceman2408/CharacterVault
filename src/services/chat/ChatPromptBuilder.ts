import type { CharacterSpec, ChatPreset, ChatPromptBlockId, VaultChatNode } from '../../db/characterTypes';
import type { ChatMessage } from '../AIService';
import { AIService, estimateTokens } from '../AIService';
import { activeText } from './chatTree';
import { applyChatMacros, type MacroContext, type MacroNames } from './macros';

const MESSAGE_OVERHEAD_TOKENS = 6;

export interface ChatWorldInfo {
  before: string;
  after: string;
}

export interface ChatPromptInput {
  spec: CharacterSpec;
  path: readonly VaultChatNode[];
  names: MacroNames;
  preset: ChatPreset;
  persona?: string;
  worldInfo?: ChatWorldInfo;
  /** Sent last, after everything else (continue and impersonate instructions). */
  nudge?: string;
}

/** SillyTavern's chat-completion wrappers for these two card fields. */
const PERSONALITY_FORMAT = "[{{char}}'s personality: {{personality}}]";
const SCENARIO_FORMAT = '[Circumstances and context of the dialogue: {{scenario}}]';

export function parseExampleBlocks(mesExample: string): string[] {
  return mesExample
    .split(/<START>/i)
    .map((block) => block.trim())
    .filter((block) => block !== '');
}

function pickPrompt(cardText: string | undefined, presetText: string, preferCard: boolean): {
  text: string;
  original?: string;
} {
  if (preferCard && cardText?.trim()) return { text: cardText, original: presetText };
  return { text: presetText };
}

function cost(message: ChatMessage): number {
  return estimateTokens(message.content ?? '') + MESSAGE_OVERHEAD_TOKENS;
}

export function buildChatPrompt({
  spec,
  path,
  names,
  preset,
  persona = '',
  worldInfo,
  nudge,
}: ChatPromptInput): ChatMessage[] {
  const ctx: MacroContext = {
    ...names,
    description: spec.description ?? '',
    personality: spec.personality ?? '',
    scenario: spec.scenario ?? '',
    persona,
    mesExamples: spec.mes_example ?? '',
  };
  const macro = (text: string, original?: string) => applyChatMacros(text, { ...ctx, original }).trim();
  const system = (content: string): ChatMessage | null => (content ? { role: 'system', content } : null);

  const main = pickPrompt(spec.system_prompt, preset.systemPrompt, preset.preferCardSystemPrompt);
  const post = pickPrompt(spec.post_history_instructions, preset.postHistoryPrompt, preset.preferCardPostHistory);

  const fixed: Partial<Record<ChatPromptBlockId, ChatMessage | null>> = {
    main: system(macro(main.text, main.original === undefined ? undefined : macro(main.original))),
    worldInfoBefore: system(macro(worldInfo?.before ?? '')),
    persona: system(macro(persona)),
    description: system(macro(spec.description ?? '')),
    personality: spec.personality?.trim() ? system(macro(PERSONALITY_FORMAT)) : null,
    scenario: spec.scenario?.trim() ? system(macro(SCENARIO_FORMAT)) : null,
    worldInfoAfter: system(macro(worldInfo?.after ?? '')),
    postHistory: system(macro(post.text, post.original === undefined ? undefined : macro(post.original))),
  };

  const enabled = new Set(preset.promptOrder.filter((b) => b.enabled).map((b) => b.id));
  enabled.add('history');

  const tail = system(macro(nudge ?? ''));

  let budget = AIService.inputTokenBudget(preset.sampler) - (tail ? cost(tail) : 0);
  for (const [id, message] of Object.entries(fixed)) {
    if (message && enabled.has(id as ChatPromptBlockId)) budget -= cost(message);
  }

  const history: ChatMessage[] = [];
  for (let i = path.length - 1; i >= 0; i -= 1) {
    const node = path[i];
    const message: ChatMessage = {
      role: node.role === 'user' ? 'user' : 'assistant',
      content: applyChatMacros(activeText(node), ctx),
    };
    const tokens = cost(message);
    if (tokens > budget && history.length > 0) break;
    budget -= tokens;
    history.unshift(message);
  }

  const examples: ChatMessage[] = [];
  if (enabled.has('examples')) {
    for (const block of parseExampleBlocks(spec.mes_example ?? '')) {
      const message: ChatMessage = { role: 'system', content: `[Example Chat]\n${macro(block)}` };
      const tokens = cost(message);
      if (tokens > budget) break;
      budget -= tokens;
      examples.push(message);
    }
  }

  const messages: ChatMessage[] = [];
  for (const block of preset.promptOrder) {
    if (!enabled.has(block.id)) continue;
    if (block.id === 'history') messages.push(...history);
    else if (block.id === 'examples') messages.push(...examples);
    else {
      const message = fixed[block.id];
      if (message) messages.push(message);
    }
  }
  if (tail) messages.push(tail);
  return messages;
}
