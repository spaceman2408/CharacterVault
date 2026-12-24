import React from 'react';

/** Drawn to one width (20 of 24), in Lucide's stroke style, so the row reads as a set. */
function GuideIcon({ children }: { children: React.ReactNode }): React.ReactElement {
  return (
    <svg viewBox="0 0 24 24" className="size-4.5" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      {children}
    </svg>
  );
}

const TURN_BACK = (
  <>
    <path d="M2 12a10 10 0 1 0 10-10 10.83 10.83 0 0 0-7.49 3.04L2 7.56" />
    <path d="M2 2v5.56h5.56" />
  </>
);

export function GuideReplyIcon(): React.ReactElement {
  return (
    <GuideIcon>
      <path d="M22 17a2 2 0 0 1-2 2H6.828a2 2 0 0 0-1.414.586l-2.202 2.202A.71.71 0 0 1 2 21.286V5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2z" />
      <path d="M7 8.5h10M7 13.5h5" />
    </GuideIcon>
  );
}

export function GuideSwipeIcon(): React.ReactElement {
  return (
    <GuideIcon>
      <rect x="2" y="3" width="20" height="18" rx="2" />
      <path d="M6 9.5h5.5M6 14.5h3.5" />
      <path d="m15 8.5 3.5 3.5-3.5 3.5" />
    </GuideIcon>
  );
}

export function GuideRegenerateIcon(): React.ReactElement {
  return (
    <GuideIcon>
      {TURN_BACK}
      <path d="M8 10h8M8 14.5h4.5" />
    </GuideIcon>
  );
}

export function RecoverIcon(): React.ReactElement {
  return (
    <GuideIcon>
      {TURN_BACK}
      <path d="M12 6.5V12l4.4 2.2" />
    </GuideIcon>
  );
}
