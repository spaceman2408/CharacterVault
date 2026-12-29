import React, { useEffect, useRef, useState } from 'react';
import { ArrowDown, ArrowUp, GripVertical } from 'lucide-react';
import type { ChatPromptBlock, ChatPromptBlockId } from '../../../db/characterTypes';
import { CHAT_BLOCK_LABELS } from '../../../services/chat/chatPresets';

interface PromptOrderProps {
  blocks: ChatPromptBlock[];
  onReorder: (blocks: ChatPromptBlock[]) => void;
  onToggle: (id: ChatPromptBlockId, enabled: boolean) => void;
}

interface Preview {
  from: number;
  to: number;
  offset: number;
  height: number;
}

function displacement(index: number, drag: Preview | null) {
  if (!drag) return 0;
  if (index === drag.from) return drag.offset;
  if (index > drag.from && index <= drag.to) return -drag.height;
  if (index < drag.from && index >= drag.to) return drag.height;
  return 0;
}

const arrowClass =
  'inline-flex min-h-9 min-w-9 items-center justify-center rounded-lg text-fg-muted hover:text-accent hover:bg-accent-soft disabled:opacity-30 disabled:hover:bg-transparent disabled:hover:text-fg-muted transition-colors';

export function PromptOrder({ blocks, onReorder, onToggle }: PromptOrderProps) {
  const listRef = useRef<HTMLDivElement>(null);
  const cancelDrag = useRef<(() => void) | null>(null);
  const [preview, setPreview] = useState<Preview | null>(null);

  useEffect(() => () => cancelDrag.current?.(), []);

  const move = (from: number, to: number) => {
    if (from === to || to < 0 || to >= blocks.length) return;
    const next = blocks.slice();
    next.splice(to, 0, ...next.splice(from, 1));
    onReorder(next);
  };

  const startDrag = (event: React.PointerEvent<HTMLSpanElement>, from: number) => {
    const list = listRef.current;
    if (!list || !event.isPrimary || event.button !== 0 || cancelDrag.current) return;
    event.preventDefault();
    const handle = event.currentTarget;
    const { pointerId, clientY: startY } = event;
    handle.setPointerCapture(pointerId);
    const panel = list.closest<HTMLElement>('#settings-content');
    const rows = Array.from(list.children, (row) => row.getBoundingClientRect());
    const top = rows[0].top;
    const source = rows[from];
    const height = source.height;
    const centers = rows.map((row) => row.top - top + row.height / 2);
    let y = startY;
    let to = from;
    let frame = 0;

    const update = () => {
      const offset = Math.max(top - source.top, Math.min(
        rows[rows.length - 1].bottom - source.bottom,
        y - startY + top - list.getBoundingClientRect().top,
      ));
      const rowTop = source.top - top + offset;
      to = from;
      if (offset > 0) {
        while (to < rows.length - 1 && rowTop + height >= centers[to + 1]) to++;
      } else {
        while (to > 0 && rowTop <= centers[to - 1]) to--;
      }
      setPreview({ from, to, offset, height });
    };

    const scroll = () => {
      frame = 0;
      if (!panel) return;
      const bounds = panel.getBoundingClientRect();
      const speed = Math.max(0, y - bounds.bottom + 48) - Math.max(0, bounds.top + 48 - y);
      if (!speed) return;
      const before = panel.scrollTop;
      panel.scrollTop += Math.max(-14, Math.min(14, Math.sign(speed) * Math.ceil(Math.abs(speed) / 3)));
      if (panel.scrollTop === before) return;
      update();
      frame = requestAnimationFrame(scroll);
    };

    const pointerMove = (e: PointerEvent) => {
      if (e.pointerId !== pointerId) return;
      y = e.clientY;
      update();
      if (!frame) frame = requestAnimationFrame(scroll);
    };
    const cancel = () => {
      cancelAnimationFrame(frame);
      handle.removeEventListener('pointermove', pointerMove);
      handle.removeEventListener('pointerup', drop);
      handle.removeEventListener('lostpointercapture', cancel);
      handle.removeEventListener('pointercancel', cancel);
      document.removeEventListener('keydown', escape, true);
      if (handle.hasPointerCapture(pointerId)) handle.releasePointerCapture(pointerId);
      cancelDrag.current = null;
      setPreview(null);
    };
    const escape = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      e.stopPropagation();
      cancel();
    };
    const drop = (e: PointerEvent) => {
      if (e.pointerId !== pointerId) return;
      cancel();
      move(from, to);
    };
    cancelDrag.current = cancel;
    handle.addEventListener('pointermove', pointerMove);
    handle.addEventListener('pointerup', drop);
    handle.addEventListener('pointercancel', cancel);
    handle.addEventListener('lostpointercapture', cancel);
    document.addEventListener('keydown', escape, true);
    update();
  };

  return (
    <div ref={listRef} className="isolate divide-y divide-border select-none">
      {blocks.map((block, index) => {
        const label = block.custom?.name ?? CHAT_BLOCK_LABELS[block.id];
        const dragging = preview?.from === index;
        return (
          <div
            key={block.id}
            style={preview ? { transform: `translateY(${displacement(index, preview)}px)` } : undefined}
            className={`relative flex min-h-12 items-center gap-2 pr-1 sm:gap-3 sm:pr-2 ${
              dragging ? 'z-10 bg-surface shadow-lg ring-1 ring-inset ring-accent' : ''
            }`}
          >
            <span
              aria-hidden="true"
              title={`Drag to move ${label}`}
              onPointerDown={(e) => startDrag(e, index)}
              className="flex w-10 shrink-0 touch-none cursor-grab items-center justify-center self-stretch text-fg-subtle hover:text-accent active:cursor-grabbing"
            >
              <GripVertical className="h-5 w-5" />
            </span>
            <span className="w-5 text-right text-xs tabular-nums text-fg-subtle">{index + 1}</span>
            <input
              type="checkbox"
              checked={block.enabled}
              disabled={block.id === 'history'}
              onChange={(e) => onToggle(block.id, e.target.checked)}
              className="h-4 w-4 accent-accent disabled:opacity-40"
              aria-label={`Include ${label}`}
            />
            <span className={`min-w-0 flex-1 wrap-anywhere py-2 text-sm ${block.enabled ? 'text-fg' : 'text-fg-subtle line-through'}`}>
              {label}
            </span>
            <button type="button" onClick={() => move(index, index - 1)} disabled={index === 0}
              className={arrowClass} aria-label={`Move ${label} up`}>
              <ArrowUp className="h-4 w-4" />
            </button>
            <button type="button" onClick={() => move(index, index + 1)} disabled={index === blocks.length - 1}
              className={arrowClass} aria-label={`Move ${label} down`}>
              <ArrowDown className="h-4 w-4" />
            </button>
          </div>
        );
      })}
    </div>
  );
}
