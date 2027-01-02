import type { StoredChatPromptSummary } from '../../db/characterTypes';
import type { AssembledChatPrompt } from './assembleChatPrompt';

export function summarizePrompt(prompt: AssembledChatPrompt): StoredChatPromptSummary {
  const totals = new Map<string, { label?: string; tokens: number; count: number }>();
  for (const part of prompt.parts) {
    const current = totals.get(part.section) ?? { tokens: 0, count: 0 };
    totals.set(part.section, { label: part.label, tokens: current.tokens + part.tokens, count: current.count + 1 });
  }
  const scan = prompt.worldInfo?.scan;
  return {
    mode: prompt.mode,
    tokens: prompt.tokens,
    inputBudget: prompt.inputBudget,
    contextLength: prompt.contextLength,
    maxTokens: prompt.maxTokens,
    sections: [...totals].map(([section, value]) => ({ section, ...value })),
    history: prompt.history,
    ...(prompt.summaries.total > 0 ? { summaries: prompt.summaries } : {}),
    examples: prompt.examples,
    worldInfo: scan
      ? {
          tokens: scan.tokens,
          budget: scan.budget,
          entries: scan.activated.map(({ entry, reason, tokens, source, recursionLevel, parent }) => ({
            key: entry.key, label: entry.label, reason, tokens, source, recursionLevel, ...(parent && { parent }),
          })),
        }
      : null,
  };
}
