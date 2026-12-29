// @vitest-environment jsdom
import { cleanup, fireEvent, render } from '@testing-library/react';
import { afterEach, expect, it } from 'vitest';
import { useAutoScroll } from '../../../src/components/ai/hooks/useAutoScroll';

afterEach(cleanup);

let height = 1000;

function List({ streaming, messages, asked = 'u1' }: { streaming: boolean; messages: number; asked?: string }) {
  const { containerRef } = useAutoScroll({ isStreaming: streaming, followKey: asked, dependencies: [messages] });
  return <div data-testid="list" ref={(el) => {
    containerRef.current = el;
    if (!el) return;
    Object.defineProperty(el, 'scrollHeight', { configurable: true, get: () => height });
    Object.defineProperty(el, 'clientHeight', { configurable: true, value: 200 });
  }} />;
}

function start() {
  height = 1000;
  const view = render(<List streaming messages={1} />);
  const list = view.getByTestId('list');
  const moveTo = (top: number) => { list.scrollTop = top; fireEvent.scroll(list); };
  moveTo(800);
  return { ...view, list, moveTo };
}

it('stays where you scrolled to, however little, when the next turn starts', () => {
  const { list, moveTo, rerender } = start();
  moveTo(770);
  rerender(<List streaming={false} messages={2} />);
  height = 1400;
  rerender(<List streaming messages={3} />);
  expect(list.scrollTop).toBe(770);
});

it('follows again at the bottom, or when you send a message', () => {
  const { list, moveTo, rerender } = start();
  moveTo(300);
  moveTo(790);
  height = 1400;
  rerender(<List streaming messages={2} />);
  expect(list.scrollTop).toBe(1400);
  moveTo(1200);
  moveTo(500);
  rerender(<List streaming messages={3} asked="u2" />);
  expect(list.scrollTop).toBe(1400);
});
