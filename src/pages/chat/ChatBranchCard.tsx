import React, { useEffect, useRef, useState } from 'react';
import { Pencil, Trash2 } from 'lucide-react';
import { countMessages, type ChatBranch, type MacroNames } from '../../services/chat';
import { ConfirmDialog } from '../../components/ui/ConfirmDialog';
import { formatRelativeTime } from '../../components/vault/utils';
import { branchFirstLine, branchTitle, deleteBranchQuestion } from './branchText';

export interface ChatBranchActions {
  onOpen: (nodeId: string) => void;
  /** Goes to the message a branch split off after. */
  onShowSplit: (nodeId: string) => void;
  /** An empty name goes back to the first line. */
  onRename: (branchId: string, name: string) => void;
  onDelete: (branchId: string) => void;
}

interface ChatBranchCardProps extends ChatBranchActions {
  branch: ChatBranch;
  names: MacroNames;
  /** On the way from the main chat to the current branch. */
  active: boolean;
  here: boolean;
  busy: boolean;
}

const focusRing = 'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent';
const iconButton = `rounded-md p-1.5 text-fg-muted transition-colors ${focusRing} aria-disabled:cursor-wait aria-disabled:opacity-60`;

/** One branch: its name, details and buttons. */
export function ChatBranchCard({
  branch,
  names,
  active,
  here,
  busy,
  onOpen,
  onShowSplit,
  onRename,
  onDelete,
}: ChatBranchCardProps): React.ReactElement {
  const [renaming, setRenaming] = useState<string | null>(null);
  const [confirming, setConfirming] = useState(false);
  const renameRef = useRef<HTMLButtonElement>(null);
  const deleteRef = useRef<HTMLButtonElement>(null);
  const returnFocusRef = useRef(false);
  const editing = renaming !== null;
  const { parent, splitId } = branch;
  const title = branchTitle(branch, names);
  const firstLine = branchFirstLine(branch, names);
  const question = confirming ? deleteBranchQuestion(branch, names) : null;

  useEffect(() => {
    if (editing || !returnFocusRef.current) return;
    returnFocusRef.current = false;
    renameRef.current?.focus();
  }, [editing]);

  const finishRename = () => {
    const next = renaming?.trim() ?? '';
    setRenaming(null);
    if (next !== (branch.name ?? '')) onRename(branch.id, next);
  };

  const details = (
    <>
      {(branch.name || !parent || editing) && <span className="mt-0.5 block truncate text-sm text-fg-muted">{firstLine}</span>}
      <span className="mt-0.5 block text-xs text-fg-muted">
        {countMessages(branch.nodes.length)} · {formatRelativeTime(branch.lastUsed)}
      </span>
    </>
  );

  return (
    <div className={`flex h-full flex-col rounded-lg ${here ? 'bg-accent-soft' : ''}`}>
      {editing ? (
        <div className="flex-1 px-2.5 pt-2.5 pb-1">
          <input
            autoFocus
            value={renaming}
            onChange={(event) => setRenaming(event.target.value)}
            onFocus={(event) => event.currentTarget.select()}
            onBlur={finishRename}
            onKeyDown={(event) => {
              if (event.nativeEvent.isComposing) return;
              if (event.key !== 'Enter' && event.key !== 'Escape') return;
              event.preventDefault();
              returnFocusRef.current = true;
              if (event.key === 'Enter') finishRename();
              else setRenaming(null);
            }}
            placeholder={firstLine}
            maxLength={120}
            className="-mx-1.5 -my-0.5 block h-6 w-[calc(100%+0.75rem)] rounded-md border border-accent bg-bg px-1.25 text-sm text-fg outline-none! ring-2 ring-accent/25"
            aria-label="Branch name"
          />
          {details}
        </div>
      ) : (
        <button
          type="button"
          aria-disabled={busy}
          aria-current={here ? 'true' : undefined}
          onClick={() => !busy && onOpen(branch.id)}
          className={`flex w-full flex-1 flex-col rounded-lg px-2.5 pt-2.5 pb-1 text-left transition-colors hover:bg-hover ${focusRing} aria-disabled:cursor-wait aria-disabled:opacity-60`}
        >
          <span className="flex items-center gap-2 text-sm">
            <span className={`min-w-0 flex-1 truncate ${active ? 'font-semibold text-fg' : 'font-medium text-fg-muted'}`}>{title}</span>
            {here && <span className="rounded-full bg-accent px-1.5 py-px text-xs font-semibold text-accent-fg">Here</span>}
          </span>
          {details}
        </button>
      )}
      {parent && (
        <div className="flex items-center pr-1 pb-1 pl-1.5">
          {splitId && (
            <button
              type="button"
              aria-disabled={busy}
              onClick={() => !busy && onShowSplit(splitId)}
              className={`min-w-0 truncate rounded px-1 py-0.5 text-xs text-fg-muted underline decoration-fg-subtle/60 underline-offset-2 hover:text-fg ${focusRing} aria-disabled:cursor-wait aria-disabled:opacity-60`}
            >
              Branched at message {branch.splitNumber}{' '}
              <span className="sr-only">of {branchTitle(parent, names)}</span>
            </button>
          )}
          <button
            ref={renameRef}
            type="button"
            onClick={() => setRenaming(branch.name ?? '')}
            className={`ml-auto hover:bg-hover hover:text-fg ${iconButton} ${editing ? 'invisible' : ''}`}
            title="Rename"
            aria-label={`Rename ${title}`}
          >
            <Pencil className="size-3.5" />
          </button>
          <button
            ref={deleteRef}
            type="button"
            aria-disabled={busy}
            onClick={() => !busy && setConfirming(true)}
            className={`hover:bg-danger-soft hover:text-danger ${iconButton} ${editing ? 'invisible' : ''}`}
            title="Delete"
            aria-label={`Delete ${title}`}
          >
            <Trash2 className="size-3.5" />
          </button>
        </div>
      )}
      <ConfirmDialog
        open={!!question}
        title={question?.title ?? ''}
        message={question?.message ?? ''}
        confirmLabel="Delete"
        variant="danger"
        onConfirm={() => {
          setConfirming(false);
          onDelete(branch.id);
        }}
        onCancel={() => {
          setConfirming(false);
          deleteRef.current?.focus();
        }}
      />
    </div>
  );
}
