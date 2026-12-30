import React from 'react';
import type { PickedRange, SuggestedRange } from '../../services/chat';
import { activeText, countMessages } from '../../services/chat';
import { estimateTokens } from '../../services/AIService';

const buttonClass = 'rounded-lg px-3 py-1.5 font-semibold text-accent transition-colors hover:bg-accent-soft';
const quietClass = 'rounded-lg px-3 py-1.5 font-medium transition-colors hover:bg-hover hover:text-fg';
const number = new Intl.NumberFormat();

const barClass =
  'flex flex-wrap items-center gap-x-1 rounded-xl border border-accent/40 bg-surface py-1 pl-4 pr-1 text-sm text-fg-muted';

interface ChatSummaryReminderProps {
  range: SuggestedRange;
  onChoose: () => void;
  onPutOff: () => void;
}

export function ChatSummaryReminder({ range, onChoose, onPutOff }: ChatSummaryReminderProps): React.ReactElement {
  return (
    <div role="status" className={barClass}>
      <span className="mr-auto py-1.5">Summarize {countMessages(range.count)}?</span>
      <button onClick={onChoose} className={buttonClass}>
        Choose
      </button>
      <button onClick={onPutOff} className={quietClass}>
        Not now
      </button>
    </div>
  );
}

interface ChatSummaryBarProps {
  range: PickedRange;
  /** The first message, as one line. */
  startText: string;
  canGenerate: boolean;
  onSummarize: () => void;
  onWrite: () => void;
  onCancel: () => void;
}

export function ChatSummaryBar({ range, startText, canGenerate, onSummarize, onWrite, onCancel }: ChatSummaryBarProps): React.ReactElement {
  const tokens = range.nodes.reduce((sum, node) => sum + (node.hidden ? 0 : estimateTokens(activeText(node))), 0);
  return (
    <div role="status" className={barClass}>
      {range.complete ? (
        <span className="mr-auto py-1.5">
          {countMessages(range.nodes.length)} · ~{number.format(tokens)} tokens
        </span>
      ) : (
        <span className="mr-auto min-w-0 flex-1 basis-48 truncate py-1.5">
          Summarize from “{startText}” to…
        </span>
      )}
      <div className="ml-auto flex">
        {range.complete && (
          <>
            <button onClick={onSummarize} disabled={!canGenerate} className={`${buttonClass} disabled:opacity-40 disabled:hover:bg-transparent`}>
              AI summary
            </button>
            <button onClick={onWrite} className={buttonClass}>
              Write my own
            </button>
          </>
        )}
        <button onClick={onCancel} className={quietClass}>
          Cancel
        </button>
      </div>
    </div>
  );
}
