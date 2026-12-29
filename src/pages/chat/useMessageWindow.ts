import { useCallback, useMemo, useState, type RefObject } from 'react';
import { flushSync } from 'react-dom';
import { isSummary, type ChatPathItem } from '../../services/chat';

/** Chats up to this long are drawn whole. */
export const DRAWN_WHOLE = 200;
/** Messages drawn when a longer chat opens or returns to its end. */
const LATEST = 100;
/** Messages drawn on each side of one being jumped to. */
const AROUND = 20;
const FIRST_GUESS = 200;

export type WindowRow =
  | { key: string; item: ChatPathItem }
  /** Stands in for messages that are not drawn. */
  | { key: string; height: number };

interface MessageWindow {
  from: number;
  /** Infinity follows the end of the chat. */
  to: number;
  /** Items outside the window that are being edited. */
  kept: ReadonlySet<string>;
  heights: ReadonlyMap<string, number>;
  /** Used for messages that were never drawn. */
  guess: number;
  /** How many items there were when it was last set. */
  count: number;
}

export interface MessageWindowControls {
  rows: WindowRow[];
  /** Whether the newest message is drawn. */
  atEnd: boolean;
  /** True once the window has followed a scroll. */
  moved: boolean;
  /** Draws the messages around the current scroll position without moving what is on screen. */
  follow: (pinnedToEnd: boolean) => void;
  showLatest: () => void;
  /** Makes sure an item is drawn. Safe while rendering. */
  place: (index: number) => void;
}

export function rowKey(item: ChatPathItem): string {
  return isSummary(item) ? `${item.node.id}:summary` : item.id;
}

export function windowRows(items: readonly ChatPathItem[], win: Omit<MessageWindow, 'count'>, busyKey?: string): WindowRow[] {
  const rows: WindowRow[] = [];
  let gap = 0;
  const closeGap = (at: number) => {
    if (gap > 0) rows.push({ key: `gap:${at}`, height: gap });
    gap = 0;
  };
  items.forEach((item, index) => {
    const key = rowKey(item);
    if ((index >= win.from && index < win.to) || win.kept.has(key) || key === busyKey) {
      closeGap(index);
      rows.push({ key, item });
    } else {
      gap += win.heights.get(key) ?? win.guess;
    }
  });
  closeGap(items.length);
  return rows;
}

const elementKey = (el: HTMLElement) => el.dataset.message ?? (el.dataset.summary && `${el.dataset.summary}:summary`);

function drawnItems(content: HTMLElement): Map<string, HTMLElement> {
  const drawn = new Map<string, HTMLElement>();
  for (const el of content.children) {
    const key = el instanceof HTMLElement && elementKey(el);
    if (key) drawn.set(key, el as HTMLElement);
  }
  return drawn;
}

/** An open editor stays on the page however far the view moves from it. */
function editedItems(drawn: ReadonlyMap<string, HTMLElement>): Set<string> {
  return new Set([...drawn].filter(([, el]) => el.querySelector('textarea')).map(([key]) => key));
}

interface MessageWindowOptions {
  items: readonly ChatPathItem[];
  scrollRef: RefObject<HTMLElement | null>;
  /** Holds the rows as its direct children. */
  contentRef: RefObject<HTMLElement | null>;
  /** The message a summary is being written under, which stays on the page. */
  busyKey?: string;
  /** Index to start at instead of the end. */
  startAt?: number;
}

function around(index: number, count: number): Pick<MessageWindow, 'from' | 'to'> {
  return { from: Math.max(0, index - AROUND), to: index + AROUND >= count ? Infinity : index + AROUND };
}

/** Limits a long chat to the messages near the view: drawing them all makes typing, streaming and scrolling slow. */
export function useMessageWindow({ items, scrollRef, contentRef, busyKey, startAt }: MessageWindowOptions): MessageWindowControls {
  const [win, setWin] = useState<MessageWindow>({ ...(startAt === undefined ? { from: Infinity, to: Infinity } : around(startAt, items.length)), kept: new Set(), heights: new Map(), guess: FIRST_GUESS, count: items.length });
  const [moved, setMoved] = useState(false);
  const count = items.length;
  const partial = count > DRAWN_WHOLE;

  // A delete or a change of branch can end the chat before the window does, or add far more than a window after it.
  if (win.from > Math.max(0, count - AROUND)) setWin({ ...win, from: Math.max(0, count - LATEST), to: Infinity, count });
  else if (count !== win.count) {
    const end = win.to === Infinity && count > win.count + LATEST ? win.count + AROUND : win.to;
    setWin({ ...win, to: end >= count ? Infinity : end, count });
  }

  const rows = useMemo(() => (partial ? windowRows(items, win, busyKey) : items.map((item) => ({ key: rowKey(item), item }))), [items, partial, win, busyKey]);

  const follow = (pinnedToEnd: boolean) => {
    const view = scrollRef.current?.getBoundingClientRect();
    const content = contentRef.current;
    if (!partial || !view || !content || view.height === 0) return;
    const { from } = win;
    const to = Math.min(win.to, count);
    const drawn = drawnItems(content);
    const rectAt = (index: number) => drawn.get(rowKey(items[index]))?.getBoundingClientRect();
    const first = rectAt(from);
    const last = rectAt(to - 1);
    if (!first || !last) return;
    if ((from === 0 || first.top <= view.top - view.height) && (to === count || last.bottom >= view.bottom + view.height)) return;

    const heights = new Map(win.heights);
    const heightOf = (index: number) => heights.get(rowKey(items[index])) ?? win.guess;
    // The message at the top of the view, and where it sits on screen.
    let at = from;
    let top = first.top;
    while (at > 0 && top > view.top) {
      at -= 1;
      top -= heightOf(at);
    }
    for (let index = from; index < to; index += 1) {
      const rect = rectAt(index);
      if (!rect) continue;
      const next = index + 1 < to ? rectAt(index + 1) : undefined;
      heights.set(rowKey(items[index]), next ? next.top - rect.top : rect.height);
      if (rect.top <= view.top) {
        at = index;
        top = rect.top;
      }
    }
    while (at < count - 1 && top + heightOf(at) <= view.top) {
      top += heightOf(at);
      at += 1;
    }

    let nextFrom = at;
    for (let above = view.top - top; nextFrom > 0 && above < view.height * 2; above += heightOf(nextFrom)) nextFrom -= 1;
    let nextTo = at + 1;
    for (let bottom = top + heightOf(at); nextTo < count && bottom < view.bottom + view.height * 2; nextTo += 1) bottom += heightOf(nextTo);
    // An opened summary can be thousands of messages tall, which would ruin the guess for one message.
    const single = items.slice(from, to).flatMap((item) => (isSummary(item) ? [] : (heights.get(rowKey(item)) ?? [])));
    const guess = single.length > 0 ? single.reduce((sum, height) => sum + height, 0) / single.length : win.guess;

    const scroller = scrollRef.current;
    const anchor = rowKey(items[at]);
    flushSync(() => {
      setMoved(true);
      setWin({ from: nextFrom, to: nextTo >= count ? Infinity : nextTo, kept: editedItems(drawn), heights, guess, count });
    });
    if (!scroller) return;
    if (pinnedToEnd) {
      scroller.scrollTop = scroller.scrollHeight;
      return;
    }
    if (scroller.scrollTop <= 0) return;
    // Guessed heights were off by this much; undo it before the browser paints.
    const shift = (drawnItems(content).get(anchor)?.getBoundingClientRect().top ?? top) - top;
    if (Math.abs(shift) >= 1) scroller.scrollTop += shift;
  };

  const showLatest = useCallback(() => {
    const kept = contentRef.current ? editedItems(drawnItems(contentRef.current)) : new Set<string>();
    setWin((prev) => ({ ...prev, from: Infinity, to: Infinity, kept }));
  }, [contentRef]);

  return {
    rows,
    atEnd: win.to === Infinity,
    moved,
    follow,
    showLatest,
    place: (index) => {
      if (index < 0 || (index >= win.from && index < win.to)) return;
      setWin({ ...win, ...around(index, count) });
    },
  };
}
