import { describe, expect, it } from 'vitest';
import { runUsage } from '../../../src/agent/ui/runUsage';

describe('agent run totals', () => {
  it('combines tool turns and final replies without counting reasoning twice', () => {
    const first = {
      promptTokens: 100, cachedTokens: 0, outputTokens: 30, reasoningTokens: 20, cacheWriteTokens: 10, costUsd: 0,
    };
    const second = { ...first, promptTokens: 300, cachedTokens: 200, costUsd: 0.0003 };
    expect(runUsage(3, [first, second])).toEqual({
      requests: 3, responses: 2, promptTokens: 400, cachedTokens: 200, outputTokens: 60,
      reasoningTokens: 40, cacheWriteTokens: 20, costUsd: 0.0003,
    });
  });

  it('distinguishes zero from missing or partial usage', () => {
    const first = { promptTokens: 100, cachedTokens: 0, costUsd: 0 };
    expect(runUsage(1, [first])).toEqual({ requests: 1, responses: 1, ...first });
    expect(runUsage(2, [first, { promptTokens: 50 }])).toEqual({
      requests: 2, responses: 2, promptTokens: 150,
    });
    expect(runUsage(2, [first, undefined])).toEqual({ requests: 2, responses: 2 });
    expect(runUsage(1, [])).toEqual({ requests: 1, responses: 0 });
  });
});
