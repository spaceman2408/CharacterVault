import type { AgentRunUsage } from '../../db/characterTypes';
import type { PromptUsage } from '../../services/AIService';

export function runUsage(requests: number, responses: readonly (PromptUsage | undefined)[]): AgentRunUsage {
  const total: AgentRunUsage = { requests, responses: responses.length };
  if (!responses.length) return total;
  const fields = [
    'promptTokens', 'cachedTokens', 'cacheWriteTokens', 'outputTokens', 'reasoningTokens', 'costUsd',
  ] as const;
  for (const field of fields) {
    // Partial sums could make an expensive run look free or a missing cache report look like a miss.
    if (responses.every(usage => usage?.[field] !== undefined)) {
      total[field] = responses.reduce((sum, usage) => sum + (usage?.[field] ?? 0), 0);
    }
  }
  return total;
}
