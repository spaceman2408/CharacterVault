import React, { useId, useState } from 'react';
import { ChevronDown, ChevronRight } from 'lucide-react';

function loadOpen(key: string | undefined, fallback: boolean): boolean {
  if (!key) return fallback;
  try {
    const stored = localStorage.getItem(key);
    return stored === null ? fallback : stored === 'true';
  } catch {
    return fallback;
  }
}

function saveOpen(key: string, open: boolean): void {
  try {
    localStorage.setItem(key, String(open));
  } catch {
    // Storage full or blocked: the group still toggles, it just isn't remembered.
  }
}

interface SettingsGroupProps {
  title: React.ReactNode;
  children: React.ReactNode;
  /** Anchor for sidebar jumps. */
  id?: string;
  /** Right-aligned note on the header, e.g. "All presets". */
  scope?: React.ReactNode;
  /** One-line state shown on a collapsible header. */
  summary?: React.ReactNode;
  collapsible?: boolean;
  defaultOpen?: boolean;
  /** localStorage key that remembers whether the group was left open on this device. */
  storageKey?: string;
  /** Controlled open state for collapsible groups. */
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
  /** Render children as they are, for content that brings its own card. */
  plain?: boolean;
}

export const SettingsGroup: React.FC<SettingsGroupProps> = ({
  title,
  children,
  id,
  scope,
  summary,
  collapsible = false,
  defaultOpen = false,
  storageKey,
  open: openProp,
  onOpenChange,
  plain = false,
}) => {
  const bodyId = useId();
  const [openState, setOpenState] = useState(() => loadOpen(storageKey, defaultOpen));
  const open = !collapsible || (openProp ?? openState);

  const toggle = () => {
    const next = !open;
    if (openProp === undefined) setOpenState(next);
    if (storageKey) saveOpen(storageKey, next);
    onOpenChange?.(next);
  };

  const rowsClass = '[&>*+*]:border-t [&>*+*]:border-border';
  // Own-card content (account panels) sits flush inside the group's box.
  const plainClass =
    '[&>*]:rounded-none! [&>*]:border-0! [&>*]:bg-transparent! [&>*]:shadow-none!';
  const boxClass = 'overflow-hidden rounded-lg border border-border bg-surface';

  if (!collapsible) {
    return (
      <section id={id} className="scroll-mt-4">
        <div className="flex items-baseline gap-2 px-1 pb-2">
          <h3 className="text-sm font-semibold text-fg">{title}</h3>
          {scope != null && <span className="ml-auto text-xs text-fg-muted">{scope}</span>}
        </div>
        <div id={bodyId} className={plain ? undefined : `${boxClass} ${rowsClass}`}>
          {children}
        </div>
      </section>
    );
  }

  const Chevron = open ? ChevronDown : ChevronRight;
  return (
    <section id={id} className="scroll-mt-4">
      <div className={boxClass}>
        <button
          type="button"
          onClick={toggle}
          aria-expanded={open}
          aria-controls={bodyId}
          className="flex min-h-11 w-full items-center gap-2 px-3 text-left text-sm font-semibold text-fg transition-colors hover:bg-hover outline-none! focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-accent/50"
        >
          <Chevron className="h-4 w-4 shrink-0 text-fg-muted" />
          <span className="min-w-0 flex-1 truncate">{title}</span>
          {summary != null && (
            <span className="max-w-[55%] truncate text-xs font-normal text-fg-muted">{summary}</span>
          )}
        </button>
        {open && (
          <div
            id={bodyId}
            className={`border-t border-border ${plain ? plainClass : rowsClass}`}
          >
            {children}
          </div>
        )}
      </div>
    </section>
  );
};
