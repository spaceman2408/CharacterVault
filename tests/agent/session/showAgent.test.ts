import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { onAgentChatRequest, onPersonaRequest, requestAgentChat, takeAgentMessage } from '../../../src/agent/session/showAgent';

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

it('gives the persona vault any persona, and nothing else', () => {
  const show = vi.fn();
  requestAgentChat('character', 'a');
  onPersonaRequest(show)();
  requestAgentChat('persona', 'p');
  onPersonaRequest(show)();
  expect(show.mock.calls).toEqual([['p', true]]);
});

it('reaches an editor that is already open', () => {
  const show = vi.fn();
  const stop = onAgentChatRequest('character', 'a', show);
  requestAgentChat('character', 'a');
  expect(show).toHaveBeenCalledTimes(1);
  stop();
});

it('hands a message to its own item once, and drops it when another request comes', () => {
  requestAgentChat('character', 'a', 'hello');
  expect(takeAgentMessage('lorebook', 'a')).toBeUndefined();
  expect(takeAgentMessage('character', 'a')).toBe('hello');
  expect(takeAgentMessage('character', 'a')).toBeUndefined();
  requestAgentChat('character', 'a', 'hello');
  requestAgentChat('character', 'b');
  expect(takeAgentMessage('character', 'a')).toBeUndefined();
});

it('drops a message nobody took in time', () => {
  requestAgentChat('character', 'a', 'hello');
  vi.advanceTimersByTime(9_999);
  expect(takeAgentMessage('character', 'a')).toBe('hello');
  requestAgentChat('character', 'a', 'hello');
  vi.advanceTimersByTime(10_000);
  expect(takeAgentMessage('character', 'a')).toBeUndefined();
});
