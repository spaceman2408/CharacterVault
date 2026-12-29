import { useCallback, useEffect, useRef, useState } from 'react';
import { onBrowserSettingsRestored } from '../utils/browserSettings';

const DRAG_THRESHOLD_PX = 5;
const EDGE_MARGIN_PX = 8;
/** A touch this short was meant to scroll the page. */
const SWIPE_MS = 300;

interface Spot {
  left: number;
  top: number;
}

function readSpot(storageKey: string): Spot | null {
  try {
    const parsed = JSON.parse(localStorage.getItem(storageKey) ?? 'null') as Partial<Spot> | null;
    const { left, top } = parsed ?? {};
    return Number.isFinite(left) && Number.isFinite(top) ? { left: left!, top: top! } : null;
  } catch {
    return null;
  }
}

function keepOnScreen({ left, top }: Spot, button: HTMLElement | null, headerHeight: number): Spot {
  const limit = (value: number, size: number, screen: number, start = EDGE_MARGIN_PX) =>
    Math.max(start, Math.min(value, screen - size - EDGE_MARGIN_PX));
  return {
    left: limit(left, button?.offsetWidth ?? 0, window.innerWidth),
    top: limit(top, button?.offsetHeight ?? 0, window.innerHeight, headerHeight + EDGE_MARGIN_PX),
  };
}

/** A floating button the user can drag anywhere below the header. `spot` is null until it has been moved. */
export function useDraggableSpot(storageKey: string, headerHeight = 0) {
  const [spot, setSpot] = useState<Spot | null>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const dragRef = useRef<{ pointerId: number; x: number; y: number; from: Spot; before: Spot | null; time: number } | null>(null);
  const draggedRef = useRef(false);
  const [dragging, setDragging] = useState(false);

  useEffect(() => {
    const place = (from: Spot | null) => from && keepOnScreen(from, buttonRef.current, headerHeight);
    const frame = requestAnimationFrame(() => setSpot(place(readSpot(storageKey))));
    // From where it was dropped, so it goes back once a phone keyboard closes.
    const onResize = () => setSpot((current) => place(readSpot(storageKey) ?? current));
    window.addEventListener('resize', onResize);
    const stopListening = onBrowserSettingsRestored(() => setSpot(place(readSpot(storageKey))));
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener('resize', onResize);
      stopListening();
    };
  }, [storageKey, headerHeight]);

  const onPointerDown = useCallback((event: React.PointerEvent<HTMLButtonElement>) => {
    if (event.isPrimary === false || (event.button !== 0 && event.pointerType === 'mouse')) return;
    const { left, top } = event.currentTarget.getBoundingClientRect();
    dragRef.current = { pointerId: event.pointerId, x: event.clientX, y: event.clientY, from: { left, top }, before: spot, time: event.timeStamp };
    draggedRef.current = false;
    try {
      event.currentTarget.setPointerCapture(event.pointerId);
    } catch {
      // The drag still works while the pointer is over the button.
    }
  }, [spot]);

  const onPointerMove = useCallback((event: React.PointerEvent<HTMLButtonElement>) => {
    const drag = dragRef.current;
    if (drag?.pointerId !== event.pointerId) return;
    const dx = event.clientX - drag.x;
    const dy = event.clientY - drag.y;
    if (Math.hypot(dx, dy) > DRAG_THRESHOLD_PX) draggedRef.current = true;
    if (!draggedRef.current) return;
    setDragging(true);
    setSpot(keepOnScreen({ left: drag.from.left + dx, top: drag.from.top + dy }, buttonRef.current, headerHeight));
  }, [headerHeight]);

  const endDrag = useCallback((event: React.PointerEvent<HTMLButtonElement>) => {
    const drag = dragRef.current;
    if (drag?.pointerId !== event.pointerId) return;
    dragRef.current = null;
    setDragging(false);
    if (!draggedRef.current || !spot) return;
    if (event.pointerType === 'touch' && event.timeStamp - drag.time < SWIPE_MS) {
      setSpot(drag.before);
      return;
    }
    try {
      localStorage.setItem(storageKey, JSON.stringify(spot));
    } catch {
      // It stays where it was dropped until the page closes.
    }
  }, [spot, storageKey]);

  const reset = useCallback(() => {
    draggedRef.current = false;
    dragRef.current = null;
    setDragging(false);
    setSpot(null);
    try {
      localStorage.removeItem(storageKey);
    } catch {
      // Nothing was stored.
    }
  }, [storageKey]);

  /** True once for the click that ends a drag. */
  const endsDrag = useCallback(() => {
    const dragged = draggedRef.current;
    draggedRef.current = false;
    return dragged;
  }, []);

  return {
    buttonRef,
    spot,
    dragging,
    reset,
    endsDrag,
    dragHandlers: { onPointerDown, onPointerMove, onPointerUp: endDrag, onPointerCancel: endDrag },
  };
}
