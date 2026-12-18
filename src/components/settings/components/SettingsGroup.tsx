import React, { useId, useState } from 'react';
import { ChevronDown, ChevronRight } from 'lucide-react';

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
  /** Controlled open state for collapsible groups. */
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
}

export const SettingsGroup: React.FC<SettingsGroupProps> = ({
  title,
  children,
  id,
  scope,
  summary,
  collapsible = false,
  defaultOpen = false,
  open: openProp,
  onOpenChange,
}) => {
  const bodyId = useId();
  const [openState, setOpenState] = useState(defaultOpen);
  const open = !collapsible || (openProp ?? openState);

  const toggle = () => {
    const next = !open;
    if (openProp === undefined) setOpenState(next);
    onOpenChange?.(next);
  };

  const body = (
    <div
      id={bodyId}
      className="overflow-hidden rounded-lg border border-border bg-surface [&>*+*]:border-t [&>*+*]:border-border"
    >
      {children}
    </div>
  );

  if (!collapsible) {
    return (
      <section id={id} className="scroll-mt-4">
        <div className="flex items-baseline gap-2 px-1 pb-2">
          <h3 className="text-sm font-semibold text-fg">{title}</h3>
          {scope != null && <span className="ml-auto text-xs text-fg-muted">{scope}</span>}
        </div>
        {body}
      </section>
    );
  }

  const Chevron = open ? ChevronDown : ChevronRight;
  return (
    <section id={id} className="scroll-mt-4">
      <button
        type="button"
        onClick={toggle}
        aria-expanded={open}
        aria-controls={bodyId}
        className="flex min-h-11 w-full items-center gap-2 rounded-lg border border-border bg-surface px-3 text-left text-sm font-semibold text-fg transition-colors hover:bg-hover focus:outline-none focus-visible:ring-2 focus-visible:ring-accent/50"
      >
        <Chevron className="h-4 w-4 shrink-0 text-fg-muted" />
        <span className="min-w-0 flex-1 truncate">{title}</span>
        {summary != null && (
          <span className="max-w-[55%] truncate text-xs font-normal text-fg-muted">{summary}</span>
        )}
      </button>
      {open && <div className="mt-1.5">{body}</div>}
    </section>
  );
};
