import { estimateTokens } from '../../services/AIService';
import { estimateCustomContextTokensFromCharLength } from '../../services/CustomContextService';
import type { AgentToolSpec } from '../core/types';
import { estimateToolTokens } from './toolTokens';

const MESSAGE_OVERHEAD_TOKENS = 6;

export interface AgentContextUsage {
  tokens: number;
  limit: number;
  percentage: number;
  status: 'good' | 'warning' | 'danger';
}

export function contextUsage(tokens: number, contextLength: number): AgentContextUsage {
  const limit = Math.max(1, contextLength || 0);
  const percentage = Math.min(100, (tokens / limit) * 100);
  return { tokens, limit, percentage, status: percentage > 80 ? 'danger' : percentage > 50 ? 'warning' : 'good' };
}

/** What every request costs before the conversation: instructions, tools and custom context. */
export function basePromptTokens(systemPrompt: string, tools: readonly AgentToolSpec[] | undefined, customContextChars = 0): number {
  return estimateTokens(systemPrompt)
    + estimateToolTokens(tools)
    + (customContextChars > 0 ? estimateCustomContextTokensFromCharLength(customContextChars) : 0);
}

export function historyTokens(history: readonly { content: string }[]): number {
  return history.reduce((sum, message) => sum + estimateTokens(message.content) + MESSAGE_OVERHEAD_TOKENS, 0);
}
