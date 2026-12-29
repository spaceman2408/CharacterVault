import { describe, expect, it } from 'vitest';
import { estimatePromptTokens } from '../../../src/agent/ui/promptUsage';

describe('estimatePromptTokens', () => {
  it('counts tool-result bodies, not just user/assistant speech', () => {
    const withoutReads = estimatePromptTokens([
      { role: 'system', content: 'catalog only' },
      { role: 'user', content: 'read the book' },
    ]);
    const withReads = estimatePromptTokens([
      { role: 'system', content: 'catalog only' },
      { role: 'user', content: 'read the book' },
      { role: 'assistant', content: '', tool_calls: [{ id: '1', name: 'read_entry', arguments: '{"id":"3"}' }] },
      { role: 'tool', tool_call_id: '1', content: `${'alpha '.repeat(400)}` },
    ]);
    expect(withReads).toBeGreaterThan(withoutReads + 200);
  });
});
