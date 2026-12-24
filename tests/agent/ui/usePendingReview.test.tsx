// @vitest-environment jsdom
import { act, cleanup, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { StoredAgentReview } from '../../../src/db/characterTypes';

const store = vi.hoisted(() => ({
  rows: new Map<string, unknown>(),
  watchers: new Set<() => void>(),
  full: false,
}));

vi.mock('../../../src/services/agentReviewStore', () => {
  const emit = () => store.watchers.forEach((notify) => notify());
  const key = (owner: { ownerType: string; ownerId: string }) => `${owner.ownerType}:${owner.ownerId}`;
  return {
    reviewStore: {
      watch: (owner: StoredAgentReview, next: (row: unknown) => void) => {
        const notify = () => next(structuredClone(store.rows.get(key(owner))));
        store.watchers.add(notify);
        notify();
        return () => store.watchers.delete(notify);
      },
      has: async (owner: StoredAgentReview) => store.rows.has(key(owner)),
      save: async (row: StoredAgentReview) => {
        if (store.full) return false;
        store.rows.set(key(row), structuredClone(row));
        emit();
        return true;
      },
      clear: async (owner: StoredAgentReview) => {
        store.rows.delete(key(owner));
        emit();
      },
    },
  };
});

import { usePendingReview } from '../../../src/agent/ui/usePendingReview';

type Payload = { text: string };

const open = (ownerId = 'card', hasChanges: (payload: Payload) => boolean = () => true) =>
  renderHook(({ id }) => usePendingReview<Payload>('character', id, hasChanges), { initialProps: { id: ownerId } });

beforeEach(() => {
  store.rows.clear();
  store.watchers.clear();
  store.full = false;
});
afterEach(cleanup);

describe('usePendingReview', () => {
  it('brings a waiting review back after leaving, without opening it', async () => {
    const first = open();
    await act(async () => { await first.result.current.hold({ text: 'new' }); });
    expect(first.result.current).toMatchObject({ review: { text: 'new' }, open: true, unsaved: false });
    first.unmount();

    const second = open();
    expect(second.result.current).toMatchObject({ review: { text: 'new' }, open: false, unsaved: false });
  });

  it('keeps a review that a run finishes after the page was left', async () => {
    const { result, unmount } = open();
    const { hold } = result.current;
    unmount();
    await act(async () => { await hold({ text: 'late' }); });
    expect(open().result.current.review).toEqual({ text: 'late' });
  });

  it('forgets a settled review here and in another tab', async () => {
    const here = open();
    const otherTab = open();
    await act(async () => { await here.result.current.hold({ text: 'new' }); });
    expect(otherTab.result.current.review).toEqual({ text: 'new' });
    await act(async () => { here.result.current.settle(); });
    expect(here.result.current.review).toBeNull();
    expect(otherTab.result.current.review).toBeNull();
    expect(open().result.current.review).toBeNull();
  });

  it('keeps an unsaved review on screen and says so when storage is full', async () => {
    store.full = true;
    const { result } = open();
    let saved = true;
    await act(async () => { saved = await result.current.hold({ text: 'new' }); });
    expect(saved).toBe(false);
    expect(result.current).toMatchObject({ review: { text: 'new' }, open: true, unsaved: true });
  });

  it('drops a saved review that no longer changes anything', () => {
    store.rows.set('character:card', { id: 'r', ownerType: 'character', ownerId: 'card', items: [{ payload: { text: 'x' } }] });
    expect(open('card', () => false).result.current.review).toBeNull();
    expect(store.rows.size).toBe(0);
  });

  it('shows each item only its own review', async () => {
    const { result, rerender } = open('one');
    await act(async () => { await result.current.hold({ text: 'for one' }); });
    rerender({ id: 'two' });
    expect(result.current.review).toBeNull();
    rerender({ id: 'one' });
    expect(result.current.review).toEqual({ text: 'for one' });
  });

  it('keeps a review without an owner in memory only', async () => {
    const { result } = open('');
    await act(async () => { await result.current.hold({ text: 'draft' }); });
    expect(result.current).toMatchObject({ review: { text: 'draft' }, unsaved: true });
    expect(store.rows.size).toBe(0);
  });

  it('does not open a review that finished while you were away', async () => {
    const { result, unmount } = open();
    const { hold } = result.current;
    unmount();
    store.full = true;
    await act(async () => { await hold({ text: 'late' }); });
    const back = open();
    expect(back.result.current).toMatchObject({ review: { text: 'late' }, open: false, unsaved: true });
    await act(async () => { back.result.current.settle(); });
    expect(open().result.current.review).toBeNull();
  });

  it('opens one that finishes while the item is showing, even if you left in between', async () => {
    const first = open();
    const { hold } = first.result.current;
    first.unmount();
    const back = open();
    await act(async () => { await hold({ text: 'new' }); });
    expect(back.result.current).toMatchObject({ review: { text: 'new' }, open: true, unsaved: false });
  });
});
