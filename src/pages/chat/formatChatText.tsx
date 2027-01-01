import React from 'react';
import { findRoleplayRanges } from '../../editor/extensions/roleplayHighlight';
import { isOpenableHttpUrl } from '../../editor/markdownImage/findMarkdownImages';
import { findChatImages } from '../../services/chat/chatImages';
import { ChatImage } from './ChatImage';

/** `**bold**`, then `*italic*` or `_italic_` (an underscore inside a word doesn't count), each kept on one line. */
const INLINE = /\*\*([^*\n]+?)\*\*|\*([^*\n]+?)\*|(?<![\p{L}\p{N}])_([^_\n]+?)_(?![\p{L}\p{N}])/gu;

/** Quoted dialogue takes `--rp-dialogue`; unset, it keeps the surrounding color. */
const DIALOGUE_CLASS = 'text-(--rp-dialogue)';

/**
 * Roleplay markdown without HTML, apart from images: actions in italics, emphasis in bold, quotes marked as dialogue
 * (found the same way as the editor's roleplay colors), web images behind a button. Everything else stays as typed.
 */
export function formatChatText(text: string): React.ReactNode[] {
  const images = findChatImages(text).filter((image) => isOpenableHttpUrl(image.url));
  // Same length, so offsets still match: marks inside a URL must not count as emphasis or quotes.
  const prose = images.reduce(
    (out, { from, to }) => out.slice(0, from) + '\uFFFC'.repeat(to - from) + out.slice(to),
    text,
  );
  const dialogue = findRoleplayRanges(prose).filter((range) => range.kind === 'dialogue');
  let key = 0;

  const words = (from: number, to: number): React.ReactNode[] => {
    const out: React.ReactNode[] = [];
    let cursor = from;
    for (const span of dialogue) {
      const start = Math.max(span.from, from);
      const end = Math.min(span.to, to);
      if (start >= end) continue;
      if (start > cursor) out.push(text.slice(cursor, start));
      out.push(
        <span key={key++} className={DIALOGUE_CLASS}>
          {text.slice(start, end)}
        </span>,
      );
      cursor = end;
    }
    if (cursor < to) out.push(text.slice(cursor, to));
    return out;
  };

  const piece = (from: number, to: number): React.ReactNode[] => {
    const out: React.ReactNode[] = [];
    let cursor = from;
    for (const image of images) {
      if (image.from < from || image.to > to) continue;
      if (image.from > cursor) out.push(...words(cursor, image.from));
      // Keyed by URL so another swipe's image asks for itself.
      out.push(<ChatImage key={`${key++}:${image.url}`} url={image.url} alt={image.alt} />);
      cursor = image.to;
    }
    if (cursor < to) out.push(...words(cursor, to));
    return out;
  };

  const nodes: React.ReactNode[] = [];
  let last = 0;
  for (const match of prose.matchAll(INLINE)) {
    const index = match.index ?? 0;
    if (index > last) nodes.push(...piece(last, index));
    const bold = match[1] !== undefined;
    const inner = match[1] ?? match[2] ?? match[3];
    const start = index + (bold ? 2 : 1);
    const children = piece(start, start + inner.length);
    nodes.push(
      bold ? (
        <strong key={key++} className="font-semibold">
          {children}
        </strong>
      ) : (
        <em key={key++}>{children}</em>
      ),
    );
    last = index + match[0].length;
  }
  if (last < text.length) nodes.push(...piece(last, text.length));
  return nodes;
}
