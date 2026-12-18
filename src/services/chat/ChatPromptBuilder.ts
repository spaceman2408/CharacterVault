import type { CharacterSpec, VaultChatNode } from '../../db/characterTypes';
import type { ChatMessage } from '../AIService';
import { estimateTokens } from '../AIService';
import { activeText } from './chatTree';
import { applyChatMacros, type MacroNames } from './macros';

export const DEFAULT_CHAT_SYSTEM_PROMPT =
  "Write {{char}}'s next reply in a fictional chat between {{char}} and {{user}}. Stay in character.";

const MESSAGE_OVERHEAD_TOKENS = 6;

export interface ChatPromptInput {
  spec: CharacterSpec;
  path: readonly VaultChatNode[];
  names: MacroNames;
  /** Input tokens allowed; oldest history is dropped first to fit. */
  maxInputTokens: number;
}

function section(label: string, text: string): string | null {
  return text.trim() ? `${label}:\n${text.trim()}` : null;
}

export function buildChatPrompt({ spec, path, names, maxInputTokens }: ChatPromptInput): ChatMessage[] {
  const macro = (text: string) => applyChatMacros(text, names);
  const systemPrompt = spec.system_prompt?.trim() || DEFAULT_CHAT_SYSTEM_PROMPT;
  const systemParts = [
    systemPrompt,
    section(`${names.char}'s description`, spec.description ?? ''),
    section(`${names.char}'s personality`, spec.personality ?? ''),
    section('Scenario', spec.scenario ?? ''),
  ].filter((part): part is string => part !== null);

  const system: ChatMessage = { role: 'system', content: macro(systemParts.join('\n\n')) };
  const postHistory = spec.post_history_instructions?.trim()
    ? ({ role: 'system', content: macro(spec.post_history_instructions) } satisfies ChatMessage)
    : null;

  const cost = (m: ChatMessage) => estimateTokens(m.content ?? '') + MESSAGE_OVERHEAD_TOKENS;
  let budget = maxInputTokens - cost(system) - (postHistory ? cost(postHistory) : 0);

  const history: ChatMessage[] = [];
  for (let i = path.length - 1; i >= 0; i -= 1) {
    const node = path[i];
    const message: ChatMessage = {
      role: node.role === 'user' ? 'user' : 'assistant',
      content: macro(activeText(node)),
    };
    const tokens = cost(message);
    if (tokens > budget && history.length > 0) break;
    budget -= tokens;
    history.unshift(message);
  }

  return [system, ...history, ...(postHistory ? [postHistory] : [])];
}
