// @vitest-environment jsdom
import { act, cleanup, renderHook, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { AgentHost } from '../../../src/agent/core/types';
import { readRunMarker, writeRunMarker } from '../../../src/agent/ui/runMarker';
import { useAgentSession } from '../../../src/agent/ui/useAgentSession';
import { DEFAULT_SETTINGS } from '../../../src/db/characterTypes';
import { chatHistoryService } from '../../../src/services/ChatHistoryService';
import { reviewStore } from '../../../src/services/agentReviewStore';

const thread = { ownerType: 'character', ownerId: 'card', panel: 'agent' } as const;

beforeEach(() => {
  localStorage.clear();
  vi.spyOn(chatHistoryService, 'put').mockResolvedValue();
  vi.spyOn(chatHistoryService, 'loadTail').mockResolvedValue({
    hasMore: false,
    messages: [
      { id: 'u', ownerType: 'character', ownerId: 'card', panel: 'agent', seq: 1, role: 'user', content: 'Go', timestamp: 1 },
      { id: 'a', ownerType: 'character', ownerId: 'card', panel: 'agent', seq: 2, role: 'assistant', content: 'Done.', timestamp: 2 },
    ],
  });
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

async function load() {
  const view = renderHook(() => useAgentSession({
    aiConfig: DEFAULT_SETTINGS.ai,
    samplerSettings: DEFAULT_SETTINGS.sampler,
    promptSettings: DEFAULT_SETTINGS.prompts,
    createHost: () => ({}) as AgentHost,
    flushDraft: () => undefined,
    lookupToolNames: new Set(),
    chatOwnerType: 'character',
    chatOwnerId: 'card',
  }));
  await waitFor(() => expect(view.result.current.isHydrating).toBe(false));
  await act(async () => {});
  return view.result;
}

describe('a run held for review', () => {
  it('is not called interrupted when its review was saved', async () => {
    vi.spyOn(reviewStore, 'has').mockResolvedValue(true);
    writeRunMarker(thread, { reviewWaiting: true });
    const result = await load();
    expect(result.current.toolEventsByMessageId.a ?? []).toEqual([]);
    expect(readRunMarker(thread)).toBeNull();
  });

  it('is called interrupted when its review was lost', async () => {
    vi.spyOn(reviewStore, 'has').mockResolvedValue(false);
    writeRunMarker(thread, { reviewWaiting: true });
    const result = await load();
    expect(result.current.toolEventsByMessageId.a).toMatchObject([{ toolName: 'run_interrupted', ok: false }]);
  });

  it('stays marked until the review is saved, and stays marked if that fails', async () => {
    const result = await load();
    act(() => result.current.holdRunForReview(Promise.resolve(false)));
    await act(async () => {});
    expect(readRunMarker(thread)).toEqual({ reviewWaiting: true });
    act(() => result.current.holdRunForReview(Promise.resolve(true)));
    await act(async () => {});
    expect(readRunMarker(thread)).toBeNull();
  });
});
