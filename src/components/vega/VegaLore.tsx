import type { LoreRow } from '../../services/chat/replyLore';
import { summaryLine, type ChatLook } from '../../utils/chatLook';

const MAX_ROWS = 5;
const MAX_INDENT = 3;

/** What the latest reply brought in. The prompt inspector has the rest. */
export function VegaLore({ look, onOpen }: { look: ChatLook; onOpen: (key: string) => void }) {
  const { rows, alwaysOn, stillOn, summarized } = look;
  const more = rows.length - MAX_ROWS;
  const quiet = [
    more > 0 && `+${more} more`,
    alwaysOn > 0 && `${alwaysOn} always on`,
    stillOn > 0 && `${stillOn} still on`,
  ].filter(Boolean).join(' · ');
  if (rows.length === 0) return null;
  const text = ({ label, reason, depth }: LoreRow) => (
    <>
      <span className="min-w-0 flex-1 truncate" style={{ paddingLeft: `${Math.max(0, Math.min(depth, MAX_INDENT) - 1) * 0.75}rem` }} title={label}>
        {depth > 0 && <span className="mr-1 text-fg-muted">↳</span>}
        {label}
      </span>
      <span className="max-w-[45%] shrink-0 truncate text-xs text-fg-muted" title={reason}>{reason}</span>
    </>
  );
  const row = 'flex w-full items-baseline gap-2 rounded-lg px-2 py-1 text-left pointer-coarse:py-2';
  return (
    <div className="-mx-2 min-h-0 overflow-y-auto overscroll-contain px-2">
      <ul className="-mx-2 mt-1">
        {rows.slice(0, MAX_ROWS).map((entry, index) => (
          <li key={index}>
            {entry.key
              ? <button type="button" className={`${row} hover:bg-accent-soft`} onClick={() => onOpen(entry.key!)}>{text(entry)}</button>
              : <div className={row}>{text(entry)}</div>}
          </li>
        ))}
      </ul>
      {quiet && <p className="mt-1 text-xs text-fg-muted">{quiet}</p>}
      {summarized && <p className="mt-1 text-xs text-fg-muted">{summaryLine(summarized)}</p>}
    </div>
  );
}
