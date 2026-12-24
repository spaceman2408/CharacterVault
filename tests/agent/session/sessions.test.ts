// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { closeSession, openSession, sessionFor } from '../../../src/agent/session/sessions';
import { DEFAULT_SETTINGS } from '../../../src/db/characterTypes';
import { fakeChatDisk, fakeHost, row } from '../ui/agentSessionHarness';

const thread = (ownerId: string, ownerType: 'character' | 'lorebook' = 'lorebook') =>
  ({ ownerType, ownerId, panel: 'agent' }) as const;

afterEach(() => vi.restoreAllMocks());

function configured(ownerId: string) {
  const session = sessionFor(thread(ownerId));
  session.configure({
    aiConfig: DEFAULT_SETTINGS.ai,
    samplerSettings: DEFAULT_SETTINGS.sampler,
    promptSettings: DEFAULT_SETTINGS.prompts,
    createHost: () => fakeHost(),
    flushDraft: () => undefined,
    lookupToolNames: new Set(),
  });
  return session;
}

describe('agent sessions', () => {
  it('gives each item one session, and never mixes item types', () => {
    const session = sessionFor(thread('a'));
    expect(sessionFor(thread('a'))).toBe(session);
    expect(sessionFor(thread('b'))).not.toBe(session);
    expect(sessionFor(thread('a', 'character'))).not.toBe(session);
  });

  it('never shares a session between items that have no id yet', () => {
    expect(sessionFor(thread(''))).not.toBe(sessionFor(thread('')));
  });

  it('starts over from what is saved after it was closed', async () => {
    fakeChatDisk([row(1, 'user', 'Saved')]);
    const first = configured('book-1');
    openSession(first);
    await vi.waitFor(() => expect(first.getView().chat.history).toHaveLength(1));
    closeSession(first);
    expect(first.getView().chat.history).toEqual([]);
    const second = configured('book-1');
    expect(second).not.toBe(first);
    openSession(second);
    await vi.waitFor(() => expect(second.getView().chat.history).toHaveLength(1));
    closeSession(first);
    expect(sessionFor(thread('book-1'))).toBe(second);
    closeSession(second);
  });
});
