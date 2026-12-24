// @vitest-environment jsdom
import { act, renderHook } from '@testing-library/react';
import { beforeEach, expect, it, vi } from 'vitest';
import type { AgentActivity } from '../../../src/agent/session/sessions';
import type { ReviewOwner } from '../../../src/services/agentReviewStore';

const state = vi.hoisted(() => ({
  activity: [] as AgentActivity[],
  unsaved: [] as ReviewOwner[],
  open: new Set<string>(),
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

it('marks the one on screen and leaves personas out', () => {
  state.activity = [{ ...card('a'), state: 'working' }, { ownerType: 'persona', ownerId: 'p', state: 'working' }];
  state.open.add('a').add('r');
  expect(rows([card('r'), { ownerType: 'persona', ownerId: 'p' }])).toEqual(['a working (on screen)', 'r review (on screen)']);
});
