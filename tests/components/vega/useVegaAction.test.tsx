// @vitest-environment jsdom
import { act, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { useVegaAction, type VegaMood } from '../../../src/components/vega/useVegaAction';

beforeEach(() => { vi.useFakeTimers(); });
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

const pass = (ms: number) => act(() => { vi.advanceTimersByTime(ms); });

function start(mood: VegaMood) {
  let props = { mood, carried: false, pokes: 0, notices: 0, showing: false, replying: false, replies: 0, tickled: false };
  const view = renderHook((p: typeof props) => useVegaAction(p.mood, p.carried, p.pokes, p), { initialProps: props });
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

it('reacts when clicked or put down, then carries on where he was', () => {
  vi.spyOn(Math, 'random').mockReturnValue(0.99);
  const vega = start('idle');
  pass(5000);
  expect(vega.now()).toBe('dance');
  vega.set({ pokes: 1 });
  expect(vega.now()).toBe('hello');
  pass(1800);
  expect(vega.now()).toBe('dance');
  vega.set({ carried: true });
  pass(30000);
  expect(vega.now()).toBe('drag');
  vega.set({ carried: false });
  expect(vega.now()).toBe('poke');
  pass(900);
  expect(vega.now()).toBe('dance');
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

it('does something else with each click, and giggles when tickled', () => {
  const vega = start('idle');
  const seen = [1, 2, 3, 4, 5, 6].map((pokes) => {
    vega.set({ pokes });
    const now = vega.now();
    pass(2000);
    return now;
  });
  expect(new Set(seen).size).toBe(6);
  vega.set({ pokes: 7, tickled: true });
  expect(vega.now()).toBe('giggle');
});

it('finishes one reaction before the next, and still laughs or tells the news after it', () => {
  const vega = start('idle');
  vega.set({ pokes: 1 });
  pass(1000);
  vega.set({ pokes: 2 });
  expect(vega.now()).toBe('hello');
  vega.set({ pokes: 3, tickled: true });
  pass(799);
  expect(vega.now()).toBe('hello');
  pass(1);
  expect(vega.now()).toBe('giggle');
  pass(1000);
  vega.set({ pokes: 4 });
  pass(1000);
  expect(vega.now()).toBe('giggle');
  vega.set({ notices: 1 });
  pass(600);
  expect(vega.now()).toBe('notice');
  pass(1600);
  expect(vega.now()).toBe('idle');
});

const move = () => act(() => { window.dispatchEvent(new Event('pointermove')); });

it('does not bring back either of his last two tricks', () => {
  const vega = start('idle');
  const tricks: string[] = [];
  for (let i = 0; i < 1200; i += 1) {
    move();
    pass(100);
    if (vega.now() !== (tricks.at(-1) ?? '')) tricks.push(vega.now());
  }
  const done = tricks.filter((name) => name !== 'idle');
  expect(new Set(done).size).toBeGreaterThan(1);
  expect(done.some((name, i) => name === done[i + 1] || name === done[i + 2])).toBe(false);
});

it('finishes a trick before he turns to the user', () => {
  vi.spyOn(Math, 'random').mockReturnValue(0.99);
  const vega = start('idle');
  const type = () => act(() => { window.dispatchEvent(new InputEvent('input')); });
  pass(5000);
  type();
  pass(1000);
  expect(vega.now()).toBe('dance');
  vega.set({ replying: true });
  vega.set({ replying: false, replies: 1 });
  expect(vega.now()).toBe('dance');
  pass(3000);
  type();
  pass(800);
  expect(vega.now()).toBe('watch');
  pass(1500);
  expect(vega.now()).toBe('idle');
});

it('sleeps only when nobody is there, and stretches when they come back', () => {
  const vega = start('idle');
  pass(175000);
  move();
  pass(175000);
  expect(vega.now()).not.toBe('doze');
  pass(5000);
  pass(4800);
  expect(vega.now()).toBe('doze');
  pass(600000);
  expect(vega.now()).toBe('doze');
  move();
  expect(vega.now()).toBe('stretch');
  pass(2800);
  expect(vega.now()).not.toBe('stretch');
});

it('watches the user type, waits for the reply and nods when it comes', () => {
  const vega = start('idle');
  const type = () => act(() => { window.dispatchEvent(new InputEvent('input')); });
  act(() => { window.dispatchEvent(new Event('input')); });
  expect(vega.now()).toBe('idle');
  type();
  expect(vega.now()).toBe('watch');
  vega.set({ replying: true });
  pass(120000);
  expect(vega.now()).toBe('listen');
  vega.set({ replying: false, replies: 1 });
  expect(vega.now()).toBe('nod');
  vega.set({ mood: 'working' });
  pass(2500);
  type();
  expect(vega.now()).toBe('read');
});
