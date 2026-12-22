import React from 'react';
import { PortraitCover } from '../../components/vault/PortraitCover';

function initials(name: string): string {
  const words = name.trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return '?';
  return words
    .slice(0, 2)
    .map((word) => Array.from(word)[0].toUpperCase())
    .join('');
}

export function ChatAvatar({
  id,
  name,
  src,
  tone,
  tall = false,
  className,
}: {
  /** Picks the drawn portrait used without a picture. Initials show when it is unknown. */
  id?: string;
  name: string;
  src?: string;
  tone: 'character' | 'user';
  /** Shaped like a card, so a drawn portrait shows whole. */
  tall?: boolean;
  /** Size and shape. */
  className: string;
}): React.ReactElement {
  const fallback = tone === 'user' ? 'bg-accent-soft text-accent' : 'bg-warning-soft text-warning-soft-fg';
  return (
    <div
      className={`${className} relative shrink-0 overflow-hidden flex items-center justify-center font-semibold text-xs select-none ${
        src ? 'bg-muted' : fallback
      }`}
      aria-hidden="true"
    >
      {src
        ? <img src={src} alt="" className="w-full h-full object-cover object-top" />
        : id ? <PortraitCover id={id} kind={tone === 'user' ? 'persona' : 'character'} small={!tall} />
        : initials(name)}
    </div>
  );
}
