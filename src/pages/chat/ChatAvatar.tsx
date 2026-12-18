import React from 'react';

function initials(name: string): string {
  const words = name.trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return '?';
  return words
    .slice(0, 2)
    .map((word) => Array.from(word)[0].toUpperCase())
    .join('');
}

export function ChatAvatar({
  name,
  src,
  tone,
  className,
}: {
  name: string;
  src?: string;
  tone: 'character' | 'user';
  /** Size and shape. */
  className: string;
}): React.ReactElement {
  const fallback = tone === 'user' ? 'bg-accent-soft text-accent' : 'bg-warning-soft text-warning-soft-fg';
  return (
    <div
      className={`${className} shrink-0 overflow-hidden flex items-center justify-center font-semibold text-xs select-none ${
        src ? 'bg-muted' : fallback
      }`}
      aria-hidden="true"
    >
      {src ? <img src={src} alt="" className="w-full h-full object-cover object-top" /> : initials(name)}
    </div>
  );
}
