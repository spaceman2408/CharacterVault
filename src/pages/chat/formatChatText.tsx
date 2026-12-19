import React from 'react';
import { findRoleplayRanges } from '../../editor/extensions/roleplayHighlight';

/** `**bold**`, then `*italic*` or `_italic_` (an underscore inside a word doesn't count), each kept on one line. */
const INLINE = /\*\*([^*\n]+?)\*\*|\*([^*\n]+?)\*|(?<![\p{L}\p{N}])_([^_\n]+?)_(?![\p{L}\p{N}])/gu;

/** Quoted dialogue takes `--rp-dialogue`; unset, it keeps the surrounding color. */
const DIALOGUE_CLASS = 'text-(--rp-dialogue)';

/**
 * Roleplay markdown without HTML: actions in italics, emphasis in bold, quotes marked as dialogue
 * (found the same way as the editor's roleplay colors). Everything else stays as typed.
 */
export function formatChatText(text: string): React.ReactNode[] {
  const dialogue = findRoleplayRanges(text).filter((range) => range.kind === 'dialogue');
  let key = 0;

  const piece = (from: number, to: number): React.ReactNode[] => {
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

  const nodes: React.ReactNode[] = [];
  let last = 0;
  for (const match of text.matchAll(INLINE)) {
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
