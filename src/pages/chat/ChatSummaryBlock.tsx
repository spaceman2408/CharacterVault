import React, { useEffect, useRef, useState } from 'react';
import { ChevronRight, Pencil, RotateCcw, Undo2 } from 'lucide-react';
import { ConfirmDialog } from '../../components/ui/ConfirmDialog';
import type { ChatStyle } from '../../db/characterTypes';
import { applyChatMacros, countMessages, messageContext, type ChatSummary, type MacroNames } from '../../services/chat';
import { loadUnsavedEdit, saveUnsavedEdit } from '../../utils/chatUnsentText';
import { CHAT_TEXT, DOCUMENT_TEXT, MUTED_EM } from './ChatMessageItem';
import { ChatSummaryEditor } from './ChatSummaryEditor';
import { formatChatText } from './formatChatText';

const actionBtn =
  'p-1.5 rounded-md text-fg-subtle hover:text-accent hover:bg-accent-soft disabled:opacity-30 disabled:pointer-events-none transition-colors';

const ORIGINALS: Record<ChatStyle, string> = {
  cv: 'mt-3 pl-3 gap-3',
  flat: '',
  bubbles: 'mt-3 pl-3 gap-2',
  document: 'mt-6 pl-3 gap-4',
};

interface ChatSummaryBlockProps {
  summary: ChatSummary;
  names: MacroNames;
  style: ChatStyle;
  busy: boolean;
  /** Its replacement, while the AI is writing one. */
  draft?: string;
  /** Changes to a new number to open the originals. */
  reveal?: number;
  onEdit: (text: string) => void;
  onRegenerate: () => void;
  onRestore: () => void;
  /** Draws the originals; called only while they are open. */
  renderOriginals: () => React.ReactNode;
}

export function ChatSummaryBlock({
  summary,
  names,
  style,
  busy,
  draft,
  reveal,
  onEdit,
  onRegenerate,
  onRestore,
  renderOriginals,
}: ChatSummaryBlockProps): React.ReactElement {
  const { node, nodes, text } = summary;
  const editId = `summary:${node.id}`;
  const [open, setOpen] = useState(reveal !== undefined);
  const [seenReveal, setSeenReveal] = useState(reveal);
  if (reveal !== seenReveal) {
    setSeenReveal(reveal);
    if (reveal !== undefined) setOpen(true);
  }
  const [unsaved, setUnsaved] = useState(() => loadUnsavedEdit(node.chatId, editId, text));
  const [editing, setEditing] = useState(unsaved !== null);
  const [confirmRestore, setConfirmRestore] = useState(false);

  const closeEditor = () => {
    saveUnsavedEdit(node.chatId, editId, text, null);
    setUnsaved(null);
    setEditing(false);
  };

  return (
    <div data-summary={node.id} className="flex flex-col">
      <ConfirmDialog
        open={confirmRestore}
        title="Restore originals?"
        message="The summary will be deleted."
        confirmLabel="Restore"
        onConfirm={() => {
          setConfirmRestore(false);
          closeEditor();
          onRestore();
        }}
        onCancel={() => setConfirmRestore(false)}
      />
      <section
        aria-label="Summary"
        className={`rounded-xl border border-border bg-surface px-4 py-3 ${style === 'flat' ? 'mx-4 sm:mx-6 my-4' : ''}`}
      >
        <div className="mb-1 flex items-center gap-0.5">
          <button
            type="button"
            aria-expanded={open}
            onClick={() => setOpen((shown) => !shown)}
            title={open ? 'Hide originals' : 'Show originals'}
            className="mr-auto flex min-h-7 items-center gap-1 text-xs font-semibold text-fg-muted transition-colors hover:text-fg"
          >
            <ChevronRight className={`h-3.5 w-3.5 shrink-0 transition-transform ${open ? 'rotate-90' : ''}`} />
            Summary · {countMessages(nodes.length)}
          </button>
          {!editing && (
            <>
              <button className={actionBtn} disabled={busy} onClick={() => setEditing(true)} title="Edit summary" aria-label="Edit summary">
                <Pencil className="h-3.5 w-3.5" />
              </button>
              <button className={actionBtn} disabled={busy} onClick={onRegenerate} title="Regenerate summary" aria-label="Regenerate summary">
                <RotateCcw className="h-3.5 w-3.5" />
              </button>
              <button
                className={actionBtn}
                disabled={busy}
                onClick={() => setConfirmRestore(true)}
                title="Restore originals"
                aria-label="Restore originals"
              >
                <Undo2 className="h-3.5 w-3.5" />
              </button>
            </>
          )}
        </div>
        {editing ? (
          <ChatSummaryEditor
            original={text}
            unsaved={unsaved}
            busy={busy}
            onChange={(next) => saveUnsavedEdit(node.chatId, editId, text, next)}
            onSave={(next) => {
              closeEditor();
              if (next !== text) onEdit(next);
            }}
            onClose={closeEditor}
          />
        ) : (
          <div className={draft === undefined ? undefined : 'opacity-50'}>
            <SummaryText style={style}>{applyChatMacros(text, messageContext(node, names))}</SummaryText>
          </div>
        )}
        {draft !== undefined && (
          <div className="mt-3 border-t border-border pt-3">
            <WritingSummary style={style} text={draft} />
          </div>
        )}
      </section>
      {open && (
        <div className={`flex flex-col border-l-2 border-accent/40 opacity-60 ${ORIGINALS[style]}`}>{renderOriginals()}</div>
      )}
    </div>
  );
}

function SummaryText({ style, children }: { style: ChatStyle; children: string }): React.ReactElement {
  return (
    <div
      className={`leading-relaxed whitespace-pre-wrap break-words ${MUTED_EM} ${style === 'document' ? `font-serif ${DOCUMENT_TEXT}` : CHAT_TEXT}`}
    >
      <span className="text-(--rp-narration)">{formatChatText(children)}</span>
    </div>
  );
}

function WritingSummary({ style, text }: { style: ChatStyle; text: string }): React.ReactElement {
  return (
    <>
      <p className="mb-1 animate-pulse text-xs font-semibold text-fg-muted">Writing summary…</p>
      {text && <SummaryText style={style}>{text}</SummaryText>}
    </>
  );
}

/** A range's first summary, while the AI is writing it. */
export function ChatSummaryDraft({ style, text }: { style: ChatStyle; text: string }): React.ReactElement {
  const ref = useRef<HTMLElement>(null);
  useEffect(() => {
    ref.current?.scrollIntoView({ block: 'center' });
  }, []);
  return (
    <section
      ref={ref}
      aria-label="Summary"
      className={`rounded-xl border border-accent/40 bg-surface px-4 py-3 ${style === 'flat' ? 'mx-4 sm:mx-6 my-4' : ''}`}
    >
      <WritingSummary style={style} text={text} />
    </section>
  );
}
