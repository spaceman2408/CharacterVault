import React, { useEffect, useRef, useState, type RefObject } from 'react';
import type { VaultChatNode } from '../../db/characterTypes';
import { isSummary } from '../../services/chat';
import { useMessageWindow } from './useMessageWindow';

interface ChatSummaryOriginalsProps {
  nodes: readonly VaultChatNode[];
  scrollRef: RefObject<HTMLElement | null>;
  className: string;
  /** Changes when a message in here is to be brought into view. */
  reveal?: { id: string; n: number };
  isPinnedToEnd: () => boolean;
  /** `scrolled` is true once messages have been drawn because of a scroll. */
  renderMessage: (node: VaultChatNode, scrolled: boolean) => React.ReactNode;
}

/** The messages behind an opened summary. There can be thousands, so it limits them the way the chat itself does. */
export function ChatSummaryOriginals({ nodes, scrollRef, className, reveal, isPinnedToEnd, renderMessage }: ChatSummaryOriginalsProps): React.ReactElement {
  const contentRef = useRef<HTMLDivElement>(null);
  const revealAt = reveal ? nodes.findIndex((node) => node.id === reveal.id) : -1;
  const { rows, moved, place, follow } = useMessageWindow({ items: nodes, scrollRef, contentRef, startAt: Math.max(0, revealAt) });
  const [placed, setPlaced] = useState(reveal);
  if (reveal !== placed) {
    setPlaced(reveal);
    place(revealAt);
  }

  const followRef = useRef<() => void>(() => undefined);
  useEffect(() => {
    followRef.current = () => follow(isPinnedToEnd());
  });
  useEffect(() => {
    const scroller = scrollRef.current;
    const content = contentRef.current;
    if (!scroller || !content) return;
    const onMove = () => followRef.current();
    const observer = new ResizeObserver(onMove);
    observer.observe(scroller);
    observer.observe(content);
    scroller.addEventListener('scroll', onMove);
    return () => {
      observer.disconnect();
      scroller.removeEventListener('scroll', onMove);
    };
  }, [scrollRef]);

  return (
    <div ref={contentRef} data-originals className={className}>
      {rows.map((row) => {
        if ('height' in row) return <div key={row.key} aria-hidden className="shrink-0" style={{ height: row.height }} />;
        return isSummary(row.item) ? null : renderMessage(row.item, moved);
      })}
    </div>
  );
}
