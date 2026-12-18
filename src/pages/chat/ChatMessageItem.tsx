import React, { useEffect, useRef, useState } from 'react';
import {
  Check,
  ChevronLeft,
  ChevronRight,
  ChevronsRight,
  GitBranch,
  Pencil,
  RotateCcw,
  User,
  X,
} from 'lucide-react';
import type { StoredChatResponseStats, VaultChatNode } from '../../db/characterTypes';
import { DeleteMessageButton } from '../../components/ai/components/DeleteMessageButton';
import { FoldedText } from '../../components/ai/components/FoldedText';
import { StatsInfoButton } from '../../components/ai/components/StatsInfoButton';
import { formatChatText } from './formatChatText';

const iconBtn =
  'p-1.5 rounded-md text-fg-subtle hover:text-accent hover:bg-accent-soft disabled:opacity-30 disabled:pointer-events-none transition-colors';
const actionBtn = `${iconBtn} opacity-100 md:opacity-0 md:group-hover:opacity-100 focus:opacity-100`;

interface Stepper {
  index: number;
  count: number;
  onPrev: () => void;
  onNext: () => void;
  /** Lets "next" past the end mean "generate another". */
  canGenerateNext?: boolean;
}

function StepControls({
  stepper,
  label,
  icon,
  disabled,
}: {
  stepper: Stepper;
  label: string;
  icon?: React.ReactNode;
  disabled: boolean;
}): React.ReactElement {
  const atEnd = stepper.index >= stepper.count - 1;
  return (
    <div className="flex items-center gap-0.5 text-xs text-fg-muted">
      {icon}
      <button
        className={iconBtn}
        disabled={disabled || stepper.index <= 0}
        onClick={stepper.onPrev}
        aria-label={`Previous ${label}`}
      >
        <ChevronLeft className="w-4 h-4" />
      </button>
      <span className="tabular-nums min-w-[2.5rem] text-center">
        {stepper.index + 1} / {stepper.count}
      </span>
      <button
        className={iconBtn}
        disabled={disabled || (atEnd && !stepper.canGenerateNext)}
        onClick={stepper.onNext}
        aria-label={atEnd && stepper.canGenerateNext ? `New ${label}` : `Next ${label}`}
      >
        <ChevronRight className="w-4 h-4" />
      </button>
    </div>
  );
}

export interface ChatMessageItemProps {
  node: VaultChatNode;
  name: string;
  thumbnail?: string;
  text: string;
  /** Hidden when empty or when the preset turns thinking off. */
  reasoning?: string;
  stats?: StoredChatResponseStats | null;
  streaming: boolean;
  busy: boolean;
  swipes?: Stepper;
  branches?: Stepper;
  onEdit: (text: string) => void;
  onDelete: () => void;
  onDeleteSwipe?: () => void;
  onBranch?: () => void;
  onRegenerate?: () => void;
  onContinue?: () => void;
  /** Raw text to start editing from (macros unfilled). */
  rawText: string;
}

export function ChatMessageItem({
  node,
  name,
  thumbnail,
  text,
  reasoning,
  stats,
  streaming,
  busy,
  swipes,
  branches,
  onEdit,
  onDelete,
  onDeleteSwipe,
  onBranch,
  onRegenerate,
  onContinue,
  rawText,
}: ChatMessageItemProps): React.ReactElement {
  const isUser = node.role === 'user';
  const [editing, setEditing] = useState<string | null>(null);
  const editorRef = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    const el = editorRef.current;
    if (!el || editing === null) return;
    el.style.height = 'auto';
    el.style.height = `${el.scrollHeight}px`;
  }, [editing]);

  const saveEdit = () => {
    if (editing === null) return;
    const next = editing.trim();
    setEditing(null);
    if (next && next !== rawText) onEdit(next);
  };

  return (
    <div className="group flex gap-3">
      <div className="w-9 h-9 rounded-full overflow-hidden bg-muted shrink-0 flex items-center justify-center">
        {!isUser && thumbnail ? (
          <img src={thumbnail} alt="" className="w-full h-full object-cover object-top" />
        ) : (
          <User className="w-4 h-4 text-fg-muted" />
        )}
      </div>
      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-2 mb-1 min-h-7">
          <span className="inline-flex items-center text-xs font-semibold text-fg-muted">
            {name}
            {stats && !streaming && <StatsInfoButton stats={stats} />}
          </span>
          {branches && (
            <StepControls
              stepper={branches}
              label="branch"
              icon={<GitBranch className="w-3.5 h-3.5 text-fg-subtle" />}
              disabled={busy}
            />
          )}
          <div className="ml-auto flex items-center gap-0.5">
            {editing === null && (
              <>
                {onContinue && (
                  <button className={actionBtn} onClick={onContinue} disabled={busy} title="Continue" aria-label="Continue">
                    <ChevronsRight className="w-3.5 h-3.5" />
                  </button>
                )}
                {onRegenerate && (
                  <button className={actionBtn} onClick={onRegenerate} disabled={busy} title="Regenerate" aria-label="Regenerate">
                    <RotateCcw className="w-3.5 h-3.5" />
                  </button>
                )}
                <button
                  className={actionBtn}
                  onClick={() => setEditing(rawText)}
                  disabled={busy || streaming}
                  title="Edit"
                  aria-label="Edit"
                >
                  <Pencil className="w-3.5 h-3.5" />
                </button>
                {onBranch && (
                  <button className={actionBtn} onClick={onBranch} disabled={busy} title="Branch from here" aria-label="Branch from here">
                    <GitBranch className="w-3.5 h-3.5" />
                  </button>
                )}
                {onDeleteSwipe && (
                  <DeleteMessageButton onDelete={onDeleteSwipe} disabled={busy} label="Delete this swipe" />
                )}
                <DeleteMessageButton onDelete={onDelete} disabled={busy} />
              </>
            )}
          </div>
        </div>

        {editing !== null ? (
          <div className="rounded-2xl border border-accent bg-surface p-2">
            <textarea
              ref={editorRef}
              autoFocus
              value={editing}
              onChange={(e) => setEditing(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Escape') setEditing(null);
                if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) saveEdit();
              }}
              className="w-full resize-none bg-transparent px-2 py-1 text-sm leading-relaxed focus:outline-none"
              aria-label="Edit message"
            />
            <div className="flex justify-end gap-1">
              <button onClick={() => setEditing(null)} className={iconBtn} title="Cancel" aria-label="Cancel edit">
                <X className="w-4 h-4" />
              </button>
              <button onClick={saveEdit} className={iconBtn} title="Save" aria-label="Save edit">
                <Check className="w-4 h-4" />
              </button>
            </div>
          </div>
        ) : (
          <div
            className={`rounded-2xl px-4 py-3 text-sm leading-relaxed whitespace-pre-wrap break-words ${
              isUser ? 'bg-accent-soft' : 'bg-surface border border-border'
            }`}
          >
            {reasoning?.trim() && (
              <div className={`whitespace-normal ${text ? 'mb-2' : ''}`}>
                <FoldedText label={streaming && !text ? 'Thinking…' : 'Thinking'}>{reasoning.trim()}</FoldedText>
              </div>
            )}
            {formatChatText(text)}
            {streaming && <span className="inline-block w-2 h-4 ml-1 align-middle bg-fg-muted animate-pulse" />}
          </div>
        )}

        {swipes && editing === null && (
          <div className="mt-1">
            <StepControls stepper={swipes} label={node.parentId === null ? 'greeting' : 'swipe'} disabled={busy} />
          </div>
        )}
      </div>
    </div>
  );
}
