import { Pencil, X } from 'lucide-react';
import type { QueuedMessage } from './types';

const iconClass = 'rounded-lg p-1.5 text-fg-muted transition-colors hover:bg-accent-soft hover:text-accent pointer-coarse:p-2.5';

/** A message sent while the agent works, until it goes in. */
export function QueuedBubble({ message, onSendNow, onEdit, onRemove }: {
  message: QueuedMessage;
  onSendNow: () => void;
  onEdit: () => void;
  onRemove: () => void;
}): React.ReactElement {
  return (
    <div role="group" aria-label="Queued message" className="mb-2 rounded-xl border border-dashed border-accent/50 bg-surface py-1.5 pr-1.5 pl-3">
      <p className="max-h-24 overflow-y-auto pr-1.5 text-sm whitespace-pre-wrap text-fg wrap-anywhere">{message.text}</p>
      <div className="mt-1 flex items-center gap-0.5">
        <span role="status" className="mr-auto text-[11px] text-fg-muted">{message.now ? 'Sends after this step' : 'Queued'}</span>
        {!message.now && (
          <button
            type="button"
            onClick={onSendNow}
            className="rounded-lg px-2 py-1 text-xs font-medium text-accent transition-colors hover:bg-accent-soft pointer-coarse:py-2"
          >
            Send now
          </button>
        )}
        <button type="button" onClick={onEdit} className={iconClass} title="Edit" aria-label="Edit queued message">
          <Pencil className="size-3.5" />
        </button>
        <button type="button" onClick={onRemove} className={iconClass} title="Remove" aria-label="Remove queued message">
          <X className="size-3.5" />
        </button>
      </div>
    </div>
  );
}
