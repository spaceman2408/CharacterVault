import React from 'react';

/** `**bold**`, then `*italic*` or `_italic_` (an underscore inside a word doesn't count), each kept on one line. */
const INLINE = /\*\*([^*\n]+?)\*\*|\*([^*\n]+?)\*|(?<![\p{L}\p{N}])_([^_\n]+?)_(?![\p{L}\p{N}])/gu;

/** Roleplay markdown without HTML: actions in italics, emphasis in bold. Everything else stays as typed. */
export function formatChatText(text: string): React.ReactNode[] {
  const nodes: React.ReactNode[] = [];
  let last = 0;
  let key = 0;
  for (const match of text.matchAll(INLINE)) {
    const index = match.index ?? 0;
    if (index > last) nodes.push(text.slice(last, index));
    if (match[1] !== undefined) {
      nodes.push(
        <strong key={key++} className="font-semibold">
          {match[1]}
        </strong>,
      );
    } else {
      nodes.push(
        <em key={key++} className="text-fg-muted">
          {match[2] ?? match[3]}
        </em>,
      );
    }
    last = index + match[0].length;
  }
  if (last < text.length) nodes.push(text.slice(last));
  return nodes;
}
