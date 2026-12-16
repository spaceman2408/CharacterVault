// @vitest-environment jsdom
import { act, cleanup, renderHook } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { usePersistedDockOpen } from '../../../src/components/ai/hooks/usePersistedDockOpen';

const KEY = 'test.dockOpen';

afterEach(() => {
  cleanup();
  localStorage.clear();
});

describe('usePersistedDockOpen', () => {
  it('opens on desktop by default and remembers a close', () => {
    const first = renderHook(() => usePersistedDockOpen(KEY, false));
    expect(first.result.current[0]).toBe(true);

    act(() => first.result.current[1](false));
    expect(first.result.current[0]).toBe(false);
    first.unmount();

    const next = renderHook(() => usePersistedDockOpen(KEY, false));
    expect(next.result.current[0]).toBe(false);
  });

  it('starts closed on mobile without touching the desktop choice', () => {
    const { result, rerender } = renderHook(({ mobile }) => usePersistedDockOpen(KEY, mobile), {
      initialProps: { mobile: true },
    });
    expect(result.current[0]).toBe(false);

    act(() => result.current[1](true));
    act(() => result.current[1](false));
    expect(localStorage.getItem(KEY)).toBeNull();

    rerender({ mobile: false });
    expect(result.current[0]).toBe(true);

    rerender({ mobile: true });
    expect(result.current[0]).toBe(false);
  });
});
