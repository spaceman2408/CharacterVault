// @vitest-environment jsdom
import { cleanup, renderHook } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';

const { ensure, state } = vi.hoisted(() => ({
  ensure: vi.fn(async () => undefined),
  state: { stored: undefined as unknown },
}));
vi.mock('dexie-react-hooks', () => ({ useLiveQuery: () => state.stored }));
vi.mock('../../src/services/chat/personaVault', () => ({ ensurePersonaThumbnails: ensure, readPersonaThumbnails: vi.fn() }));

import { usePersonaThumbnails } from '../../src/hooks/usePersonaThumbnails';

afterEach(cleanup);

it('makes a thumbnail once a persona gets its first portrait', () => {
  state.stored = { thumbnails: new Map([['a', 'T'], ['b', undefined]]), portraits: ['a'] };
  const { result, rerender } = renderHook(() => usePersonaThumbnails(['a', 'b']));
  expect(ensure).not.toHaveBeenCalled();
  state.stored = { thumbnails: new Map([['a', 'T'], ['b', undefined]]), portraits: ['a', 'b'] };
  rerender();
  expect(ensure).toHaveBeenCalledExactlyOnceWith(['b']);
  expect(result.current.get('a')).toBe('T');
});
