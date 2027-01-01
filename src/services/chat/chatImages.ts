import { findMarkdownImages } from '../../editor/markdownImage/findMarkdownImages';

export interface ChatImageMatch {
  from: number;
  to: number;
  alt: string;
  url: string;
}

const IMG_TAG = /<img\s(?:"[^"<]*"|'[^'<]*'|[^'"<>])*>/gi;
const OPENING_TAG = /<([a-z]+)(?:\s[^<>]*)?>\s*$/i;
const CLOSING_TAG = /^\s*<\/([a-z]+)\s*>/i;
/** How far beside an image to look for the tag around it. */
const TAG_REACH = 500;

/** Takes in tags that hold nothing but the image, such as `<center>`, so they don't show as text. */
function withWrappers(text: string, from: number, to: number): { from: number; to: number } {
  for (;;) {
    const open = OPENING_TAG.exec(text.slice(Math.max(0, from - TAG_REACH), from));
    const close = open && CLOSING_TAG.exec(text.slice(to, to + TAG_REACH));
    if (!close || close[1].toLowerCase() !== open[1].toLowerCase()) return { from, to };
    from -= open[0].length;
    to += close[0].length;
  }
}

function findHtmlImages(text: string): ChatImageMatch[] {
  const tags = [...text.matchAll(IMG_TAG)];
  if (tags.length === 0) return [];
  // Parsed rather than matched, so `&amp;` in a URL reads right. This document never loads images.
  const images = new DOMParser().parseFromString(tags.map((tag) => tag[0]).join(''), 'text/html').images;
  return tags.flatMap((tag, i) => {
    const url = images[i]?.getAttribute('src')?.trim();
    if (!url) return [];
    return [{ ...withWrappers(text, tag.index, tag.index + tag[0].length), url, alt: images[i].alt }];
  });
}

/** Images in a message, written as Markdown or as an HTML `<img>`, in order. */
export function findChatImages(text: string): ChatImageMatch[] {
  const markdown = findMarkdownImages(text);
  const html = findHtmlImages(text).filter(
    (image) => !markdown.some((other) => other.from < image.to && image.from < other.to),
  );
  return html.length ? [...markdown, ...html].sort((a, b) => a.from - b.from) : markdown;
}
