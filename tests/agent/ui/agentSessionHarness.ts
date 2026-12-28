import { act, renderHook } from '@testing-library/react';
import { vi } from 'vitest';
import type { AgentHost } from '../../../src/agent/core/types';
import { useAgentSession, type UseAgentSessionOptions } from '../../../src/agent/ui/useAgentSession';
import { DEFAULT_SETTINGS, type StoredChatMessage } from '../../../src/db/characterTypes';
import { AIError, AIService } from '../../../src/services/AIService';
import { chatHistoryService, type ChatThreadRef } from '../../../src/services/ChatHistoryService';

type ChatArgs = Parameters<AIService['chat']>;
type Reply = Awaited<ReturnType<AIService['chat']>>;
type Step = (service: AIService, onChunk: ChatArgs[2]) => Promise<Reply>;

const inThread = (thread: ChatThreadRef) => (row: StoredChatMessage) =>
  row.ownerType === thread.ownerType && row.ownerId === thread.ownerId && row.panel === thread.panel;

/** Stands in for the chat table, so a second session loads what the first one saved. */
export function fakeChatDisk(seed: StoredChatMessage[] = []) {
  let rows = [...seed];
  const page = (all: StoredChatMessage[], limit: number) => {
    const sorted = [...all].sort((a, b) => a.seq - b.seq);
    return structuredClone({ messages: sorted.slice(-limit), hasMore: sorted.length > limit });
  };
  vi.spyOn(chatHistoryService, 'loadTail').mockImplementation(async (thread, limit = 80) =>
    page(rows.filter(inThread(thread)), limit));
  vi.spyOn(chatHistoryService, 'loadBefore').mockImplementation(async (thread, seq, limit = 40) =>
    page(rows.filter((row) => inThread(thread)(row) && row.seq < seq), limit));
  vi.spyOn(chatHistoryService, 'maxSeq').mockImplementation(async (thread) =>
    Math.max(0, ...rows.filter(inThread(thread)).map((row) => row.seq)));
  vi.spyOn(chatHistoryService, 'put').mockImplementation(async (row) => {
    rows = [...rows.filter((other) => other.id !== row.id), structuredClone(row)];
  });
  vi.spyOn(chatHistoryService, 'deleteFrom').mockImplementation(async (thread, seq) => {
    rows = rows.filter((row) => !(inThread(thread)(row) && row.seq >= seq));
  });
  vi.spyOn(chatHistoryService, 'clear').mockImplementation(async (thread) => {
    rows = rows.filter((row) => !inThread(thread)(row));
  });
  return {
    rows: (ownerId = 'book-1') => rows.filter((row) => row.ownerId === ownerId).sort((a, b) => a.seq - b.seq),
    text: (ownerId = 'book-1') =>
      rows.filter((row) => row.ownerId === ownerId).sort((a, b) => a.seq - b.seq).map((row) => row.content),
  };
}

export function row(
  seq: number,
  role: 'user' | 'assistant',
  content: string,
  extra: Partial<StoredChatMessage> = {},
): StoredChatMessage {
  return { id: `m${seq}`, ownerType: 'lorebook', ownerId: 'book-1', panel: 'agent', seq, role, content, timestamp: seq, ...extra };
}

export const say = (content: string, extra: Partial<Reply> = {}): Step => async () => ({ content, ...extra });

export const useTool = (name: string, args: object = {}, extra: Partial<Reply> = {}): Step => async () => ({
  content: '',
  toolCalls: [{ id: `call-${name}-${Math.random()}`, name, arguments: JSON.stringify(args) }],
  ...extra,
});

export const fail = (error: Error): Step => async () => {
  throw error;
};

/** Plays the model: one step per request, then "Done." forever. `hold` waits for release() or an abort. */
export function scriptModel(steps: Step[] = []) {
  const requests: { role: string; content: string }[][] = [];
  const cancels = new Map<AIService, () => void>();
  let call = 0;
  const chat = vi.spyOn(AIService.prototype, 'chat').mockImplementation(async function (
    this: AIService,
    messages,
    _context,
    onChunk,
    options,
  ) {
    requests.push(messages.map((message) => ({ role: message.role, content: String(message.content ?? '') })));
    options?.onRequest?.();
    const step = steps[call] ?? say('Done.');
    call += 1;
    return step(this, onChunk);
  });
  const abort = vi.spyOn(AIService.prototype, 'abort').mockImplementation(function (this: AIService) {
    cancels.get(this)?.();
  });
  const hold = (chunks: string[] = []) => {
    let release: (reply: Partial<Reply>) => void = () => {};
    const step: Step = (service, onChunk) =>
      new Promise((resolve, reject) => {
        for (const content of chunks) onChunk?.({ content });
        release = (reply) => resolve({ content: '', ...reply });
        cancels.set(service, () => reject(new AIError('Request was cancelled', 'unknown')));
      });
    return { step, release: (reply: Partial<Reply>) => release(reply) };
  };
  return { requests, chat, abort, hold, steps };
}

export function fakeHost(overrides: Partial<AgentHost> = {}): AgentHost {
  return {
    toolNames: ['update_entry', 'read_entry'],
    tools: [{ name: 'update_entry', description: 'Update an entry', parameters: { type: 'object' } }],
    buildSystemPrompt: () => 'sys',
    extraContextChunks: async () => [],
    execute: async (action) => ({ ok: true, toolName: action.name, message: 'ok #4 Harbor' }),
    flush: async () => undefined,
    ...overrides,
  };
}

export async function renderSession(
  overrides: Partial<UseAgentSessionOptions> = {},
  { strict = false }: { strict?: boolean } = {},
) {
  const props: UseAgentSessionOptions = {
    aiConfig: { ...DEFAULT_SETTINGS.ai, baseUrl: 'http://session.test/v1', modelId: 'mock', enableStreaming: true },
    samplerSettings: DEFAULT_SETTINGS.sampler,
    promptSettings: DEFAULT_SETTINGS.prompts,
    createHost: () => fakeHost(),
    flushDraft: () => undefined,
    lookupToolNames: new Set(['read_entry']),
    chatOwnerType: 'lorebook',
    chatOwnerId: 'book-1',
    ...overrides,
  };
  const view = renderHook((options: UseAgentSessionOptions) => useAgentSession(options), {
    initialProps: props,
    reactStrictMode: strict,
  });
  await act(async () => {});
  return {
    ...view,
    now: () => view.result.current,
    shown: () => view.result.current.chatHistory.map((message) => message.content),
    update: async (next: Partial<UseAgentSessionOptions>) => {
      view.rerender({ ...props, ...next });
      await act(async () => {});
    },
    /** Sends without waiting for the run to end. */
    start: async (question: string) => {
      let run: Promise<unknown> = Promise.resolve();
      await act(async () => {
        run = view.result.current.handleAsk(question);
        await Promise.resolve();
      });
      await act(async () => {});
      return { finish: () => act(async () => { await run; }) };
    },
    ask: (question: string) => act(async () => { await view.result.current.handleAsk(question); }),
  };
}
