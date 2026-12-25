// @vitest-environment jsdom
import { act, cleanup, createEvent, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { useDraggableSpot } from '../../src/hooks/useDraggableSpot';

const onClick = vi.fn();

function Button({ header }: { header?: number }) {
  const { buttonRef, spot, endsDrag, dragHandlers } = useDraggableSpot('spot', header);
  return (
    <button ref={buttonRef} {...dragHandlers} onClick={() => { if (!endsDrag()) onClick(); }}>
      {spot ? `${spot.left},${spot.top}` : 'corner'}
    </button>
  );
}

const point = (x: number, y: number) => ({ pointerId: 1, isPrimary: true, button: 0, clientX: x, clientY: y });
const shown = () => screen.getByRole('button').textContent;

function drag(x: number, y: number) {
  const button = screen.getByRole('button');
  fireEvent.pointerDown(button, point(0, 0));
  fireEvent.pointerMove(button, point(x, y));
  fireEvent.pointerUp(button, point(x, y));
  fireEvent.click(button);
}

beforeEach(() => {
  // jsdom has no PointerEvent, which would drop the coordinates.
  vi.stubGlobal('PointerEvent', class extends MouseEvent {
    readonly pointerId: number;
    readonly isPrimary: boolean;
    readonly pointerType: string;
    constructor(type: string, init: PointerEventInit = {}) {
      super(type, init);
      this.pointerId = init.pointerId ?? 0;
      this.isPrimary = init.isPrimary ?? false;
      this.pointerType = init.pointerType ?? '';
    }
  });
});

afterEach(() => {
  cleanup();
  localStorage.clear();
  onClick.mockClear();
  vi.unstubAllGlobals();
});

it('moves without counting as a click, and comes back to the same spot', async () => {
  render(<Button />);
  drag(120, 90);
  expect(shown()).toBe('120,90');
  expect(onClick).not.toHaveBeenCalled();
  cleanup();
  render(<Button />);
  await vi.waitFor(() => expect(shown()).toBe('120,90'));
});

it('still clicks when the pointer barely moves', () => {
  render(<Button />);
  drag(2, 1);
  expect(shown()).toBe('corner');
  expect(onClick).toHaveBeenCalledTimes(1);
});

it('stays on screen, and ignores a broken saved spot', () => {
  localStorage.setItem('spot', '{"left":"x"}');
  render(<Button />);
  expect(shown()).toBe('corner');
  drag(99999, -500);
  expect(shown()).toBe(`${window.innerWidth - 8},8`);
});

it('goes back to where it was dropped after a phone keyboard closes', () => {
  const height = window.innerHeight;
  const resize = (to: number) => act(() => {
    window.innerHeight = to;
    window.dispatchEvent(new Event('resize'));
  });
  render(<Button />);
  drag(100, 600);
  resize(400);
  expect(shown()).toBe('100,392');
  resize(height);
  expect(shown()).toBe('100,600');
});

it('stays below the header, also from a spot saved under it', async () => {
  localStorage.setItem('spot', '{"left":50,"top":20}');
  render(<Button header={64} />);
  await vi.waitFor(() => expect(shown()).toBe('50,72'));
  drag(50, -500);
  expect(shown()).toBe('50,72');
});

it('goes back after a quick swipe, but stays where a slower touch drops it', () => {
  const touch = (ms: number) => {
    const button = screen.getByRole('button');
    const send = (type: 'pointerDown' | 'pointerMove' | 'pointerUp', time: number, y: number) => {
      const event = createEvent[type](button, { ...point(0, y), pointerType: 'touch' });
      Object.defineProperty(event, 'timeStamp', { value: time });
      fireEvent(button, event);
    };
    send('pointerDown', 1000, 0);
    send('pointerMove', 1000 + ms / 2, 200);
    send('pointerUp', 1000 + ms, 200);
    fireEvent.click(button);
  };
  render(<Button />);
  touch(150);
  expect(shown()).toBe('corner');
  expect(localStorage.getItem('spot')).toBeNull();
  expect(onClick).not.toHaveBeenCalled();
  touch(600);
  expect(shown()).toBe('8,200');
});
