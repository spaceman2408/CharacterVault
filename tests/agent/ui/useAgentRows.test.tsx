// @vitest-environment jsdom
import { act, renderHook } from '@testing-library/react';
import { beforeEach, expect, it, vi } from 'vitest';
import type { AgentActivity } from '../../../src/agent/session/sessions';
import type { PersonaDraft } from '../../../src/agent/session/personaDrafts';
import type { ReviewOwner } from '../../../src/services/agentReviewStore';

const state = vi.hoisted(() => ({
  activity: [] as AgentActivity[],
  unsaved: [] as ReviewOwner[],
  open: new Set<string>(),
  drafts: [] as PersonaDraft[],
  setSaved: (() => undefined) as (owners: ReviewOwner[]) => void,
}));

vi.mock('../../../src/agent/session/sessions', () => ({
  agentActivity: () => state.activity,
  isAgentChatOpen: (_: string, id: string) => state.open.has(id),
  subscribeSessions: () => () => undefined,
}));
vi.mock('../../../src/agent/session/heldReviews', () => ({
  subscribeHeldReviews: () => () => undefined,
  unsavedReviewOwners: () => state.unsaved,
}));
vi.mock('../../../src/agent/session/personaDrafts', () => ({
  keptPersonaDrafts: () => state.drafts,
  reviewedPersonaDrafts: async () => [],
  subscribePersonaDrafts: () => () => undefined,
}));
vi.mock('../../../src/services/agentReviewStore', () => ({
  reviewStore: {
    watchOwners: (next: typeof state.setSaved) => {
      state.setSaved = next;
      return () => undefined;
    },
  },
}));

import { useAgentRows } from '../../../src/agent/ui/useAgentRows';

const card = (ownerId: string) => ({ ownerType: 'character' as const, ownerId });

beforeEach(() => {
  state.activity = [];
  state.unsaved = [];
  state.drafts = [];
  state.open.clear();
});

const rows = (saved: ReviewOwner[] = []) => {
  const { result } = renderHook(() => useAgentRows());
  act(() => state.setSaved(saved));
  return result.current.map(({ ownerId, state: is, viewed }) => `${ownerId} ${is}${viewed ? ' (on screen)' : ''}`);
};

it('gives an item one row, and a waiting review wins over how the run ended', () => {
  state.activity = [
    { ...card('a'), state: 'working' },
    { ...card('b'), state: 'finished' },
    { ...card('c'), state: 'failed' },
  ];
  state.unsaved = [card('b'), card('d')];
  expect(rows([card('a'), card('b'), { ownerType: 'lorebook', ownerId: 'b' }])).toEqual([
    'a working', 'b review', 'c failed', 'b review', 'd review',
  ]);
});

it('marks the one on screen', () => {
  state.activity = [{ ...card('a'), state: 'working' }, { ownerType: 'persona', ownerId: 'p', state: 'working' }];
  state.open.add('a').add('r');
  expect(rows([card('r')])).toEqual(['a working (on screen)', 'p working', 'r review (on screen)']);
});

it('lists a kept draft once, under whatever its run is doing', () => {
  const draft = (id: string) => ({ entry: { id, name: id, description: '' }, makeActive: false });
  state.activity = [{ ownerType: 'persona', ownerId: 'busy', state: 'working' }];
  state.drafts = [draft('busy'), draft('idle')];
  const { result } = renderHook(() => useAgentRows());
  expect(result.current.map((row) => [row.ownerId, row.state, row.draft?.entry.id])).toEqual([
    ['busy', 'working', 'busy'], ['idle', 'draft', 'idle'],
  ]);
});
