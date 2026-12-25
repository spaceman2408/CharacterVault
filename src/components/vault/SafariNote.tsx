import React, { useState } from 'react';
import { TriangleAlert, X } from 'lucide-react';

const DISMISSED_KEY = 'cv.safariNoteDismissed';

/** Safari drops a site's storage after 7 days without a visit; Home Screen apps are exempt. https://webkit.org/tracking-prevention/ */
function atRisk(): boolean {
  if (!navigator.vendor.startsWith('Apple')) return false;
  if (/CriOS|FxiOS|EdgiOS|OPiOS|OPT\//.test(navigator.userAgent)) return false;
  if (window.matchMedia('(display-mode: standalone)').matches) return false;
  try {
    return localStorage.getItem(DISMISSED_KEY) !== 'true';
  } catch {
    return true;
  }
}

export function SafariNote({ onBackup }: { onBackup: () => void }): React.ReactElement | null {
  const [visible, setVisible] = useState(atRisk);
  if (!visible) return null;

  const dismiss = () => {
    setVisible(false);
    try {
      localStorage.setItem(DISMISSED_KEY, 'true');
    } catch { /* Storage may be disabled. */ }
  };

  return (
    <div role="region" aria-label="Safari and your vault" className="mb-6 flex items-start gap-3 rounded-xl border border-border bg-surface py-2 pl-4 pr-2 text-sm">
      <TriangleAlert className="mt-2 size-4 shrink-0 text-warning" aria-hidden="true" />
      <div className="flex min-w-0 flex-1 flex-wrap items-center gap-x-4 py-1.5">
        <p className="text-fg">Safari can delete your vault if you don't open it for 7 days.</p>
        <button type="button" onClick={onBackup} className="py-1 font-medium text-accent hover:underline">
          Back up
        </button>
        <a
          href={`${import.meta.env.BASE_URL}docs/features/import-export#safari`}
          target="_blank"
          rel="noopener noreferrer"
          className="py-1 font-medium text-accent hover:underline"
        >
          How to keep it safe
        </a>
      </div>
      <button
        type="button"
        onClick={dismiss}
        className="rounded-lg p-2 text-fg-muted transition-colors hover:bg-hover hover:text-fg"
        title="Dismiss"
        aria-label="Dismiss Safari note"
      >
        <X className="size-4" />
      </button>
    </div>
  );
}
