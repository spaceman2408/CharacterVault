// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { registerPageHideFlush } from '../../src/utils/pageHideFlush';

function setVisibility(state: DocumentVisibilityState) {
  Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => state });
}

describe('page hide flush', () => {
  const unregisters: Array<() => void> = [];

  afterEach(() => {
    while (unregisters.length > 0) unregisters.pop()?.();
    setVisibility('visible');
  });

  it('runs editor drafts before queued saves on pagehide', () => {
    const order: string[] = [];
    unregisters.push(registerPageHideFlush(() => order.push('save')));
    unregisters.push(registerPageHideFlush(() => order.push('draft'), 'draft'));

    window.dispatchEvent(new Event('pagehide'));

    expect(order).toEqual(['draft', 'save']);
  });

  it('flushes when the page becomes hidden, not when it becomes visible', () => {
    const flush = vi.fn();
    unregisters.push(registerPageHideFlush(flush));

    setVisibility('visible');
    document.dispatchEvent(new Event('visibilitychange'));
    expect(flush).not.toHaveBeenCalled();

    setVisibility('hidden');
    document.dispatchEvent(new Event('visibilitychange'));
    expect(flush).toHaveBeenCalledTimes(1);
  });

  it('keeps flushing after one handler throws, and stops after unregister', () => {
    const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const after = vi.fn();
    const unregisterThrowing = registerPageHideFlush(() => {
      throw new Error('boom');
    });
    unregisters.push(registerPageHideFlush(after));

    window.dispatchEvent(new Event('pagehide'));
    expect(after).toHaveBeenCalledTimes(1);

    unregisterThrowing();
    window.dispatchEvent(new Event('pagehide'));
    expect(errorSpy).toHaveBeenCalledTimes(1);
    errorSpy.mockRestore();
  });
});
