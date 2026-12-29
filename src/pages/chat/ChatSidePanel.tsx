import React, { useEffect } from 'react';
import { X } from 'lucide-react';

interface ChatSidePanelProps {
  title: string;
  onClose: () => void;
  /** Buttons beside Close. */
  actions?: React.ReactNode;
  children: React.ReactNode;
}

/** Docked beside the chat on wide screens, full screen on narrow ones. */
export function ChatSidePanel({ title, onClose, actions, children }: ChatSidePanelProps): React.ReactElement {
  useEffect(() => {
    const handleKey = (event: KeyboardEvent) => {
      if (event.key !== 'Escape' || event.defaultPrevented) return;
      event.preventDefault();
      onClose();
    };
    document.addEventListener('keydown', handleKey);
    return () => document.removeEventListener('keydown', handleKey);
  }, [onClose]);

  return (
    <aside
      className="fixed inset-0 z-40 flex flex-col bg-surface lg:static lg:z-auto lg:w-[28rem] lg:shrink-0 lg:border-l lg:border-border"
      aria-label={title}
    >
      <div className="flex items-center gap-2 border-b border-border px-4 h-16 shrink-0">
        <h2 className="flex-1 text-sm font-semibold text-fg">{title}</h2>
        {actions}
        <button
          onClick={onClose}
          className="p-1.5 rounded-lg text-fg-muted hover:text-fg hover:bg-hover transition-colors"
          aria-label={`Close ${title.toLowerCase()}`}
        >
          <X className="w-4 h-4" />
        </button>
      </div>
      {children}
    </aside>
  );
}
