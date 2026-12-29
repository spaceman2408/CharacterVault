import { describe, expect, it } from 'vitest';
import { basePromptTokens, contextUsage, historyTokens } from '../../../src/agent/hosts/contextUsage';
import { LOREBOOK_TOOL_SPECS } from '../../../src/agent/hosts/lorebook/schemas';
import { estimateToolTokens } from '../../../src/agent/hosts/toolTokens';
import { estimateTokens } from '../../../src/services/AIService';

describe('context usage', () => {
  it('counts instructions, tools and enabled custom context', () => {
    const base = basePromptTokens('You are an agent.', LOREBOOK_TOOL_SPECS);
    expect(base).toBe(estimateTokens('You are an agent.') + estimateToolTokens(LOREBOOK_TOOL_SPECS));
    expect(basePromptTokens('You are an agent.', LOREBOOK_TOOL_SPECS, 4000)).toBeGreaterThan(base + 500);
  });

  it('counts the chat', () => {
    expect(historyTokens([])).toBe(0);
    expect(historyTokens([{ content: 'Hi' }, { content: 'Hello there' }])).toBeGreaterThan(historyTokens([{ content: 'Hi' }]));
  });

  it.each([[1000, 10_000, 10, 'good'], [6000, 10_000, 60, 'warning'], [9000, 10_000, 90, 'danger'], [9000, 1000, 100, 'danger'], [5, 0, 100, 'danger']])(
    'shows %i of %i tokens as %i%%, %s', (tokens, length, percentage, status) => {
      expect(contextUsage(tokens, length)).toMatchObject({ tokens, percentage, status });
    });
});
