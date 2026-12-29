import type { SamplerSettings, VaultChatNode } from '../../db/characterTypes';
import { AIService, estimateTokens, type ChatMessage } from '../AIService';
import { isSummary, type ChatPathItem } from './chatSummary';
import { activeText } from './chatTree';
import { applyChatMacros, messageContext, type MacroNames } from './macros';

export interface SummaryRequestInput {
  /** The branch as shown: summaries before the range are sent as background. */
  items: readonly ChatPathItem[];
  /** The messages to summarize. */
  nodes: readonly VaultChatNode[];
  prompt: string;
  names: MacroNames;
  sampler: Pick<SamplerSettings, 'contextLength' | 'maxTokens'>;
}

const number = new Intl.NumberFormat();

/** Throws when there is nothing to send or it would not fit: a summary never covers only part of its range. */
export function buildSummaryRequest({ items, nodes, prompt, names, sampler }: SummaryRequestInput): ChatMessage[] {
  const shown = nodes.filter((node) => !node.hidden);
  if (shown.length === 0) throw new Error('Every message in this range is hidden from the AI.');

  const earlier: string[] = [];
  for (const item of items) {
    if (isSummary(item) ? item.nodes.includes(nodes[0]) : item === nodes[0]) break;
    if (isSummary(item)) earlier.push(applyChatMacros(item.text, messageContext(item.node, names)).trim());
  }
  const lines = shown.map((node) => {
    const context = messageContext(node, names);
    return `${node.role === 'user' ? context.user : context.char}: ${applyChatMacros(activeText(node), context).trim()}`;
  });
  const messages: ChatMessage[] = [
    { role: 'system', content: applyChatMacros(prompt, { ...names }).trim() },
    {
      role: 'user',
      content: [
        ...(earlier.length > 0 ? ['Earlier summaries:', ...earlier] : []),
        'Messages to summarize:',
        ...lines,
      ].join('\n\n'),
    },
  ];

  const tokens = messages.reduce((sum, message) => sum + estimateTokens(message.content ?? ''), 0);
  const budget = AIService.inputTokenBudget(sampler);
  if (tokens > budget) {
    throw new Error(`Too long for the context: ~${number.format(tokens)} of ${number.format(budget)} tokens.`);
  }
  return messages;
}

/** The finished summary. Throws on a reply that must not be kept: blank or cut off. */
export function readSummaryReply(reply: { content: string; reasoning?: string; finishReason?: string | null }): string {
  const text = reply.content.trim();
  if (!text && reply.reasoning?.trim()) {
    throw new Error('The model only returned thinking. Raise max response tokens and try again.');
  }
  if (!text) throw new Error('The model returned an empty summary.');
  if (reply.finishReason === 'length') {
    throw new Error('The summary was cut off. Raise max response tokens and try again.');
  }
  return text;
}
