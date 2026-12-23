import React from 'react';
import { X } from 'lucide-react';
import { countMessages } from '../../services/chat';

interface ChatDeletedBarProps {
  count: number;
  onUndo: () => void;
  onDismiss: () => void;
}

export function ChatDeletedBar({ count, onUndo, onDismiss }: ChatDeletedBarProps): React.ReactElement {
  return (
    <div role="status" className="flex items-center gap-1 rounded-xl border border-border bg-surface py-1 pl-4 pr-1 text-sm text-fg-muted">
      <span className="flex-1">Deleted {countMessages(count)}</span>
      <button onClick={onUndo} className="rounded-lg px-3 py-1.5 font-semibold text-accent transition-colors hover:bg-accent-soft">
        Undo
      </button>
      <button onClick={onDismiss} className="rounded-lg p-2 transition-colors hover:bg-hover hover:text-fg" aria-label="Dismiss">
        <X className="w-4 h-4" />
      </button>
    </div>
  );
}
