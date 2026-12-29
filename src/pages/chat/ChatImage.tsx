import React, { useState } from 'react';
import { ImageDown } from 'lucide-react';
import { formatUrlForDisplay } from '../../editor/markdownImage/findMarkdownImages';

/** Images asked for since the page loaded, so swiping or scrolling back doesn't ask again. */
const allowed = new Set<string>();

/** Waits for a click before contacting the image's host. */
export function ChatImage({ url, alt }: { url: string; alt: string }): React.ReactElement {
  const [state, setState] = useState<'waiting' | 'shown' | 'failed'>(allowed.has(url) ? 'shown' : 'waiting');

  if (state === 'shown') {
    return (
      <img
        src={url}
        alt={alt}
        referrerPolicy="no-referrer"
        onError={() => {
          allowed.delete(url);
          setState('failed');
        }}
        className="my-1 block max-h-[70vh] max-w-full rounded-xl"
      />
    );
  }

  return (
    <button
      type="button"
      onClick={() => {
        allowed.add(url);
        setState('shown');
      }}
      title={url}
      className="my-1 inline-flex max-w-full items-center gap-2 rounded-xl border border-border bg-surface px-3 py-2 text-left font-sans text-sm not-italic leading-normal text-fg transition-colors hover:border-accent/40 hover:bg-hover"
    >
      <ImageDown aria-hidden="true" className="size-4 shrink-0 text-fg-muted" />
      <span className="shrink-0 font-medium">{state === 'failed' ? "Couldn't load. Try again" : 'Load image'}</span>{' '}
      <span className="truncate text-fg-muted">{alt.trim() || formatUrlForDisplay(url).host}</span>
    </button>
  );
}
