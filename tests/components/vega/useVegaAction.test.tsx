// @vitest-environment jsdom
import { act, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { useVegaAction, type VegaMood } from '../../../src/components/vega/useVegaAction';

beforeEach(() => { vi.useFakeTimers(); });
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

const pass = (ms: number) => act(() => { vi.advanceTimersByTime(ms); });

function start(mood: VegaMood) {
  let props = { mood, carried: false, pokes: 0, notices: 0, showing: false };
  const view = renderHook((p: typeof props) => useVegaAction(p.mood, p.carried, p.pokes, p.notices, p.showing), { initialProps: props });
  return {
    now: () => view.result.current,
    set: (next: Partial<typeof props>) => {
      props = { ...props, ...next };
      view.rerender(props);
    },
  };
}

it('arrives, works through his routine, and starts it over', () => {
  const vega = start('working');
  const seen = [vega.now()];
  for (const ms of [2500, 6800, 7200, 5700]) {
    pass(ms);
    seen.push(vega.now());
  }
  expect(seen).toEqual(['appear', 'read', 'write', 'conjure', 'read']);
});

it('celebrates work that ended well, not work that broke', () => {
  const vega = start('working');
  vega.set({ mood: 'waiting' });
  expect(vega.now()).toBe('done');
  pass(1900);
  expect(vega.now()).toBe('wave');
  vega.set({ mood: 'working' });
  vega.set({ mood: 'stopped' });
  expect(vega.now()).toBe('stop');
});

it('flinches when clicked or put down, then carries on where he was', () => {
  const vega = start('idle');
  pass(7500);
  expect(vega.now()).toBe('play');
  vega.set({ pokes: 1 });
  expect(vega.now()).toBe('poke');
  pass(900);
  expect(vega.now()).toBe('play');
  vega.set({ carried: true });
  pass(60000);
  expect(vega.now()).toBe('drag');
  vega.set({ carried: false });
  expect(vega.now()).toBe('poke');
  pass(900);
  expect(vega.now()).toBe('play');
});

it('holds one pose when the system asks for less motion', () => {
  vi.stubGlobal('matchMedia', () => ({ matches: true }));
  const vega = start('waiting');
  pass(60000);
  expect(vega.now()).toBe('wave');
});

it('perks up at news, and holds his page for as long as it is shown', () => {
  const vega = start('idle');
  vega.set({ notices: 1 });
  expect(vega.now()).toBe('notice');
  vega.set({ showing: true });
  pass(1600);
  expect(vega.now()).toBe('show');
  pass(60000);
  expect(vega.now()).toBe('show');
  vega.set({ showing: false });
  expect(vega.now()).not.toBe('show');
});
