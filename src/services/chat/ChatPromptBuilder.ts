import type {
  CharacterSpec,
  ChatAuthorsNote,
  ChatPreset,
  ChatPromptBlockId,
  SamplerSettings,
} from '../../db/characterTypes';
import { DEFAULT_CHAT_AUTHORS_NOTE } from '../../db/characterTypes';
import type { ChatMessage } from '../AIService';
import { AIService, estimateTokens } from '../AIService';
import type { CharacterNote } from './characterNote';
import { isSummary, type ChatPathItem } from './chatSummary';
import { activeText } from './chatTree';
import { applyChatMacros, messageContext, type MacroContext, type MacroNames } from './macros';
import type { DepthInjection, WorldInfoInsertions } from './worldInfo';

const MESSAGE_OVERHEAD_TOKENS = 6;
const DEPTH_ROLES = ['system', 'user', 'assistant'] as const;

export interface ChatPromptInput {
  spec: CharacterSpec;
  path: readonly ChatPathItem[];
  names: MacroNames;
  preset: ChatPreset;
  sampler: SamplerSettings;
  persona?: string;
  /** Content already has macros filled. */
  worldInfo?: WorldInfoInsertions;
  /** Sent last, after everything else (continue and impersonate instructions). */
  nudge?: string;
  /** Sent after the nudge. */
  guide?: string;
  authorsNote?: ChatAuthorsNote;
  characterNote?: CharacterNote;
}

export const SUMMARY_HEADING = 'Summary of earlier events:';

/** SillyTavern's chat-completion wrappers for these two card fields. */
export const PERSONALITY_FORMAT = "[{{char}}'s personality: {{personality}}]";
export const SCENARIO_FORMAT = '[Circumstances and context of the dialogue: {{scenario}}]';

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

export type ChatPromptSection =
  | ChatPromptBlockId
  | 'summary'
  | 'worldInfoExamples'
  | 'worldInfoDepth'
  | 'authorsNote'
  | 'characterNote'
  | 'nudge'
  | 'guide';

export interface ChatPromptPart {
  label?: string;
  section: ChatPromptSection;
  message: ChatMessage;
  /** Estimated, including per-message overhead. */
  tokens: number;
}

export interface ChatPromptResult {
  parts: ChatPromptPart[];
  messages: ChatMessage[];
  tokens: number;
  /** What the prompt may use: context length minus the reply tokens and a safety margin. */
  inputBudget: number;
  /** Messages only; summaries are counted apart. */
  history: { included: number; total: number };
  summaries: { included: number; total: number };
  examples: { included: number; total: number };
}

export function buildChatPrompt(input: ChatPromptInput): ChatMessage[] {
  return buildChatPromptParts(input).messages;
}

export function buildChatPromptParts({
  spec,
  path,
  names,
  preset,
  sampler,
  persona = '',
  worldInfo,
  nudge,
  guide,
  authorsNote = DEFAULT_CHAT_AUTHORS_NOTE,
  characterNote,
}: ChatPromptInput): ChatPromptResult {
  const ctx: MacroContext = {
    ...names,
    description: spec.description ?? '',
    personality: spec.personality ?? '',
    scenario: spec.scenario ?? '',
    persona,
    mesExamples: spec.mes_example ?? '',
  };
  const macro = (text: string, original?: string) => applyChatMacros(text, { ...ctx, original }).trim();
  const part = (section: ChatPromptSection, message: ChatMessage): ChatPromptPart => ({
    section,
    message,
    tokens: cost(message),
  });
  const system = (section: ChatPromptSection, content: string): ChatPromptPart | null =>
    content ? part(section, { role: 'system', content }) : null;

  const main = pickPrompt(spec.system_prompt, preset.systemPrompt, preset.preferCardSystemPrompt);
  const post = pickPrompt(spec.post_history_instructions, preset.postHistoryPrompt, preset.preferCardPostHistory);

  const formatLore = (text?: string) => text?.trim()
    ? macro(preset.worldInfoFormat?.trim() ? preset.worldInfoFormat : '{0}').replaceAll('{0}', () => text.trim()) : '';
  const fixed: Partial<Record<ChatPromptBlockId, ChatPromptPart | null>> = {
    main: system('main', macro(main.text, main.original === undefined ? undefined : macro(main.original))),
    worldInfoBefore: system('worldInfoBefore', formatLore(worldInfo?.before)),
    persona: system('persona', macro(persona)),
    description: system('description', macro(spec.description ?? '')),
    personality: spec.personality?.trim() ? system('personality', macro((preset.personalityFormat ?? PERSONALITY_FORMAT) || '{{personality}}')) : null,
    scenario: spec.scenario?.trim() ? system('scenario', macro((preset.scenarioFormat ?? SCENARIO_FORMAT) || '{{scenario}}')) : null,
    worldInfoAfter: system('worldInfoAfter', formatLore(worldInfo?.after)),
    postHistory: system(
      'postHistory',
      macro(post.text, post.original === undefined ? undefined : macro(post.original)),
    ),
  };

  for (const { id, custom } of preset.promptOrder) {
    if (custom?.content.trim()) {
      fixed[id] = { ...part(id, { role: custom.role, content: macro(custom.content) }), label: custom.name };
    }
  }

  const enabled = new Set(preset.promptOrder.filter((b) => b.enabled).map((b) => b.id));
  enabled.add('history');

  // Sent as the user: some providers move system messages to the top, leaving the character's last message to be carried on.
  const instruction = (section: 'nudge' | 'guide', text = '') => {
    const content = macro(text);
    return content ? [part(section, { role: 'user', content })] : [];
  };
  const tail = [...instruction('nudge', nudge), ...instruction('guide', guide)];

  const inputBudget = AIService.inputTokenBudget(sampler);
  // World info placed at the author's note wraps the note, as in SillyTavern, even when the note is empty.
  const noteText = [worldInfo?.anTop ?? '', macro(authorsNote.text), worldInfo?.anBottom ?? '']
    .map((t) => t.trim())
    .filter(Boolean)
    .join('\n');
  const noteRole = DEPTH_ROLES[authorsNote.position === 'chat' ? authorsNote.role : 0];
  const note = noteText ? part('authorsNote', { role: noteRole, content: noteText }) : null;

  let budget = inputBudget - tail.reduce((sum, item) => sum + item.tokens, 0) - (note?.tokens ?? 0);
  for (const [id, item] of Object.entries(fixed)) {
    if (item && enabled.has(id as ChatPromptBlockId)) budget -= item.tokens;
  }

  const injections = depthInjections(worldInfo).map((injection) => ({
    depth: injection.depth,
    part: part('worldInfoDepth', injection.message),
  }));
  const cardNote = macro(characterNote?.text ?? '');
  if (characterNote && cardNote) {
    injections.push({
      depth: characterNote.depth,
      part: part('characterNote', { role: DEPTH_ROLES[characterNote.role], content: cardNote }),
    });
  }
  if (note && authorsNote.position === 'chat') injections.push({ depth: authorsNote.depth, part: note });
  for (const injection of injections) if (injection.part !== note) budget -= injection.part.tokens;

  let exampleTop: ChatPromptPart | null = null;
  let exampleBottom: ChatPromptPart | null = null;
  if (enabled.has('examples')) {
    exampleTop = system('worldInfoExamples', worldInfo?.emTop.trim() ?? '');
    exampleBottom = system('worldInfoExamples', worldInfo?.emBottom.trim() ?? '');
    budget -= (exampleTop?.tokens ?? 0) + (exampleBottom?.tokens ?? 0);
  }

  const pathParts = path.map((item) =>
    isSummary(item)
      ? part('summary', {
          role: 'system',
          content: `${SUMMARY_HEADING}\n${applyChatMacros(item.text, messageContext(item.node, ctx)).trim()}`,
        })
      : part('history', {
          role: item.role === 'user' ? 'user' : 'assistant',
          content: applyChatMacros(activeText(item), messageContext(item, ctx)),
        }),
  );
  const kept = new Set<ChatPromptPart>(pathParts.slice(-1));
  for (const item of kept) budget -= item.tokens;
  // Summaries are the oldest items, so they get their room before messages fill the rest, newest first.
  for (const section of ['summary', 'history'] as const) {
    for (const item of pathParts.slice(0, -1).reverse()) {
      if (item.section !== section) continue;
      if (item.tokens > budget) break;
      budget -= item.tokens;
      kept.add(item);
    }
  }
  const history = pathParts.filter((item) => kept.has(item));
  const count = (section: ChatPromptSection) => ({
    included: history.filter((item) => item.section === section).length,
    total: pathParts.filter((item) => item.section === section).length,
  });

  const exampleBlocks = enabled.has('examples') ? parseExampleBlocks(spec.mes_example ?? '') : [];
  const examples: ChatPromptPart[] = [];
  for (const block of exampleBlocks) {
    const item = part('examples', { role: 'system', content: `[Example Chat]\n${macro(block)}` });
    if (item.tokens > budget) break;
    budget -= item.tokens;
    examples.push(item);
  }

  const parts: ChatPromptPart[] = [];
  for (const block of preset.promptOrder) {
    if (!enabled.has(block.id)) continue;
    if (block.id === 'history') parts.push(...injectAtDepth(history, injections));
    else if (block.id === 'examples') {
      if (exampleTop) parts.push(exampleTop);
      parts.push(...examples);
      if (exampleBottom) parts.push(exampleBottom);
    } else {
      const item = fixed[block.id];
      if (item) parts.push(item);
    }
  }
  if (note && authorsNote.position === 'before') parts.unshift(note);
  if (note && authorsNote.position === 'after') {
    const main = parts.findIndex((p) => p.section === 'main');
    parts.splice(main + 1, 0, note);
  }
  parts.push(...tail);

  return {
    parts,
    messages: parts.map((p) => p.message),
    tokens: parts.reduce((sum, p) => sum + p.tokens, 0),
    inputBudget,
    history: count('history'),
    summaries: count('summary'),
    examples: { included: examples.length, total: exampleBlocks.length },
  };
}

interface DepthMessage {
  depth: number;
  message: ChatMessage;
}

function depthInjections(worldInfo: WorldInfoInsertions | undefined): DepthMessage[] {
  if (!worldInfo) return [];
  const list: DepthInjection[] = [...worldInfo.depth];
  return list
    .filter((injection) => injection.content.trim())
    .map((injection) => ({
      depth: injection.depth,
      message: { role: DEPTH_ROLES[injection.role], content: injection.content.trim() },
    }));
}

/** Depth 0 goes after the newest message; a depth past the start of history goes before the oldest kept one. */
export function injectAtDepth<T>(history: readonly T[], injections: readonly { depth: number; part: T }[]): T[] {
  if (injections.length === 0) return [...history];
  const result: T[] = [];
  for (let i = 0; i <= history.length; i += 1) {
    const depth = history.length - i;
    for (const injection of injections) {
      if (Math.min(injection.depth, history.length) === depth) result.push(injection.part);
    }
    if (i < history.length) result.push(history[i]);
  }
  return result;
}
