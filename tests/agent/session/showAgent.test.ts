import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { onAgentChatRequest, requestAgentChat } from '../../../src/agent/session/showAgent';

beforeEach(() => { vi.useFakeTimers(); });
afterEach(() => {
  vi.runAllTimers();
  vi.useRealTimers();
});

it('waits for the right item to open, survives a double mount, and answers once', () => {
  const other = vi.fn();
  const show = vi.fn();
  requestAgentChat('character', 'a');
  onAgentChatRequest('lorebook', 'a', other)();
  onAgentChatRequest('character', 'b', other)();
  onAgentChatRequest('character', 'a', show)();
  onAgentChatRequest('character', 'a', show)();
  expect(show).toHaveBeenCalledTimes(2);
  vi.runAllTimers();
  onAgentChatRequest('character', 'a', show)();
  expect(show).toHaveBeenCalledTimes(2);
  expect(other).not.toHaveBeenCalled();
});

it('reaches an editor that is already open', () => {
  const show = vi.fn();
  const stop = onAgentChatRequest('character', 'a', show);
  requestAgentChat('character', 'a');
  expect(show).toHaveBeenCalledTimes(1);
  stop();
});
