// @vitest-environment jsdom
import { beforeAll, beforeEach, expect, it, vi } from 'vitest';
import { watchKeyboardGap } from '../../src/utils/keyboardGap';

const PAGE = 774;
const view = Object.assign(new EventTarget(), { height: PAGE, offsetTop: 0, scale: 1 });
const gap = () => document.documentElement.style.getPropertyValue('--keyboard-gap');
const applied = () => Number.parseInt(gap() || '0', 10);
const rect = (bottom: number) => ({ bottom, height: bottom }) as DOMRect;

const show = (height: number, offsetTop: number) => {
  Object.assign(view, { height, offsetTop });
  view.dispatchEvent(new Event('resize'));
};

beforeAll(() => {
  vi.stubGlobal('requestAnimationFrame', (run: () => void) => { run(); return 0; });
  Object.defineProperty(window, 'visualViewport', { value: view });
  window.innerWidth = 402;
  document.body.innerHTML = '<div class="h-dvh"><textarea></textarea></div><input>';
  document.documentElement.getBoundingClientRect = () => rect(PAGE);
  document.querySelector('.h-dvh')!.getBoundingClientRect = () => rect(PAGE + applied());
  watchKeyboardGap();
});

beforeEach(() => {
  show(PAGE, 0);
  document.querySelector('textarea')!.focus();
});

it('fills the space Safari shows under the page, and holds still when asked again', () => {
  show(400, 474);
  expect(gap()).toBe('100px');
  show(400, 474);
  expect(gap()).toBe('100px');
});

it('adds nothing when the page already ends at the keyboard', () => {
  show(400, 374);
  expect(gap()).toBe('');
});

it('goes back to normal when the keyboard closes', () => {
  show(400, 474);
  show(PAGE, 0);
  expect(gap()).toBe('');
});

it('leaves the page alone when the text box is not in a full-height view', () => {
  document.querySelector('input')!.focus();
  show(400, 474);
  expect(gap()).toBe('');
});
