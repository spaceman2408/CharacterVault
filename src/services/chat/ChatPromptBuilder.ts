import type { CharacterSpec, ChatPreset, ChatPromptBlockId, VaultChatNode } from '../../db/characterTypes';
import type { ChatMessage } from '../AIService';
import { AIService, estimateTokens } from '../AIService';
import { activeText } from './chatTree';
import { applyChatMacros, type MacroContext, type MacroNames } from './macros';
import type { DepthInjection, WorldInfoInsertions } from './worldInfo';

const MESSAGE_OVERHEAD_TOKENS = 6;
/** SillyTavern's default author's note depth, where author's note world info lands. */
const AUTHORS_NOTE_DEPTH = 4;
const DEPTH_ROLES = ['system', 'user', 'assistant'] as const;

export interface ChatPromptInput {
  spec: CharacterSpec;
  path: readonly VaultChatNode[];
  names: MacroNames;
  preset: ChatPreset;
  persona?: string;
  /** Content already has macros filled. */
  worldInfo?: WorldInfoInsertions;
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
    worldInfoBefore: system(worldInfo?.before.trim() ?? ''),
    persona: system(macro(persona)),
    description: system(macro(spec.description ?? '')),
    personality: spec.personality?.trim() ? system(macro(PERSONALITY_FORMAT)) : null,
    scenario: spec.scenario?.trim() ? system(macro(SCENARIO_FORMAT)) : null,
    worldInfoAfter: system(worldInfo?.after.trim() ?? ''),
    postHistory: system(macro(post.text, post.original === undefined ? undefined : macro(post.original))),
  };

  const enabled = new Set(preset.promptOrder.filter((b) => b.enabled).map((b) => b.id));
  enabled.add('history');

  const tail = system(macro(nudge ?? ''));

  let budget = AIService.inputTokenBudget(preset.sampler) - (tail ? cost(tail) : 0);
  for (const [id, message] of Object.entries(fixed)) {
    if (message && enabled.has(id as ChatPromptBlockId)) budget -= cost(message);
  }

  const injections = depthInjections(worldInfo);
  for (const injection of injections) budget -= cost(injection.message);

  const exampleEdges: ChatMessage[] = [];
  if (enabled.has('examples')) {
    for (const text of [worldInfo?.emTop, worldInfo?.emBottom]) {
      const message = system(text?.trim() ?? '');
      if (message) budget -= cost(message);
      exampleEdges.push(message ?? { role: 'system', content: '' });
    }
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
    if (block.id === 'history') messages.push(...injectAtDepth(history, injections));
    else if (block.id === 'examples') {
      const [top, bottom] = exampleEdges;
      if (top?.content) messages.push(top);
      messages.push(...examples);
      if (bottom?.content) messages.push(bottom);
    }
    else {
      const message = fixed[block.id];
      if (message) messages.push(message);
    }
  }
  if (tail) messages.push(tail);
  return messages;
}

interface PlacedInjection {
  depth: number;
  message: ChatMessage;
}

function depthInjections(worldInfo: WorldInfoInsertions | undefined): PlacedInjection[] {
  if (!worldInfo) return [];
  const list: DepthInjection[] = [...worldInfo.depth];
  const authorsNote = [worldInfo.anTop, worldInfo.anBottom].map((t) => t.trim()).filter(Boolean).join('\n');
  if (authorsNote) list.push({ depth: AUTHORS_NOTE_DEPTH, role: 0, content: authorsNote });
  return list
    .filter((injection) => injection.content.trim())
    .map((injection) => ({
      depth: injection.depth,
      message: { role: DEPTH_ROLES[injection.role], content: injection.content.trim() },
    }));
}

/** Depth 0 goes after the newest message; a depth past the start of history goes before the oldest kept one. */
export function injectAtDepth(history: readonly ChatMessage[], injections: readonly PlacedInjection[]): ChatMessage[] {
  if (injections.length === 0) return [...history];
  const result: ChatMessage[] = [];
  const at = (depth: number) => injections.filter((i) => Math.min(i.depth, history.length) === depth);
  for (let i = 0; i <= history.length; i += 1) {
    const depth = history.length - i;
    result.push(...at(depth).map((injection) => injection.message));
    if (i < history.length) result.push(history[i]);
  }
  return result;
}
