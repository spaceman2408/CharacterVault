import React, { useEffect, useRef, useState } from 'react';
import { ChevronRight, Pencil, RotateCcw, Undo2 } from 'lucide-react';
import { FoldedText } from '../../components/ai/components/FoldedText';
import { ConfirmDialog } from '../../components/ui/ConfirmDialog';
import type { ChatStyle } from '../../db/characterTypes';
import { applyChatMacros, countMessages, messageContext, type ChatSummary, type MacroNames } from '../../services/chat';
import { loadUnsavedEdit, saveUnsavedEdit } from '../../utils/chatUnsentText';
import { CHAT_TEXT, DOCUMENT_TEXT, MUTED_EM } from './ChatMessageItem';
import { ChatSummaryEditor } from './ChatSummaryEditor';
import { formatChatText } from './formatChatText';
import type { SummaryDraft } from './useChatSession';

type WrittenDraft = Pick<SummaryDraft, 'text' | 'reasoning'>;

const actionBtn =
  'p-1.5 rounded-md text-fg-subtle hover:text-accent hover:bg-accent-soft disabled:opacity-30 disabled:pointer-events-none transition-colors';

const ORIGINALS: Record<ChatStyle, string> = {
  cv: 'mt-3 pl-3',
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
  draft?: WrittenDraft;
  showReasoning: boolean;
  /** Changes to a new number to open the originals. */
  reveal?: number;
  /** Drawn because of a scroll: an unfinished edit in it must not pull the view or the focus. */
  quiet?: boolean;
  /** Just before the originals open or close. */
  onToggle: () => void;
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
  showReasoning,
  reveal,
  quiet = false,
  onToggle,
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
  const writing = draft !== undefined;
  const [seen, setSeen] = useState({ text, writing });
  const [replaced, setReplaced] = useState(false);
  if (text !== seen.text || writing !== seen.writing) {
    setSeen({ text, writing });
    if (text !== seen.text) setReplaced(seen.writing);
  }
  const toggleRef = useRef<HTMLButtonElement>(null);
  const [unsaved, setUnsaved] = useState(() => loadUnsavedEdit(node.chatId, editId, text));
  const [editing, setEditing] = useState(unsaved !== null);
  const [confirmRestore, setConfirmRestore] = useState(false);

  const closeEditor = () => {
    saveUnsavedEdit(node.chatId, editId, text, null);
    setUnsaved(null);
    setEditing(false);
  };

  const toggle = () => {
    onToggle();
    setOpen((shown) => !shown);
  };
  const closeFromEnd = () => {
    toggle();
    requestAnimationFrame(() => toggleRef.current?.scrollIntoView({ block: 'center' }));
  };
  const reasoning = showReasoning ? node.summary?.reasoning : undefined;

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
        className={`rounded-xl border border-border bg-surface px-4 py-3 ${style === 'flat' ? 'mx-4 sm:mx-6 my-4' : ''} ${replaced ? 'summary-replaced' : ''}`}
        onAnimationEnd={(event) => {
          if (event.target === event.currentTarget) setReplaced(false);
        }}
      >
        <div className="mb-1 flex items-center gap-0.5">
          <span className="mr-auto flex min-h-7 items-center text-xs font-semibold text-fg-muted">Summary</span>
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
        {draft ? (
          <WritingSummary style={style} draft={draft} showReasoning={showReasoning} />
        ) : editing ? (
          <ChatSummaryEditor
            original={text}
            unsaved={unsaved}
            quiet={quiet && unsaved !== null}
            busy={busy}
            onChange={(next) => saveUnsavedEdit(node.chatId, editId, text, next)}
            onSave={(next) => {
              closeEditor();
              if (next !== text) onEdit(next);
            }}
            onClose={closeEditor}
          />
        ) : (
          <>
            {reasoning && <Thinking>{reasoning}</Thinking>}
            <SummaryText style={style}>{applyChatMacros(text, messageContext(node, names))}</SummaryText>
          </>
        )}
        <OriginalsToggle ref={toggleRef} open={open} count={nodes.length} onClick={toggle} />
      </section>
      {open && (
        <div className={`flex flex-col border-l-2 border-accent/40 opacity-60 ${ORIGINALS[style]}`}>{renderOriginals()}</div>
      )}
      {open && (
        <div className={style === 'flat' ? 'px-4 sm:px-6' : 'pl-3'}>
          <OriginalsToggle open count={nodes.length} onClick={closeFromEnd} />
        </div>
      )}
    </div>
  );
}

function OriginalsToggle({
  ref,
  open,
  count,
  onClick,
}: {
  ref?: React.Ref<HTMLButtonElement>;
  open: boolean;
  count: number;
  onClick: () => void;
}): React.ReactElement {
  return (
    <button
      ref={ref}
      type="button"
      aria-expanded={open}
      onClick={onClick}
      className="mt-2 flex min-h-7 items-center gap-1 text-xs font-semibold text-fg-muted transition-colors hover:text-fg"
    >
      <ChevronRight className={`h-3.5 w-3.5 shrink-0 transition-transform ${open ? 'rotate-90' : ''}`} />
      {open ? 'Hide' : 'Show'} {countMessages(count)}
    </button>
  );
}

function Thinking({ live = false, children }: { live?: boolean; children: string }): React.ReactElement {
  return (
    <div className="mb-2">
      <FoldedText label={live ? 'Thinking…' : 'Thinking'}>{children.trim()}</FoldedText>
    </div>
  );
}

function SummaryText({ style, children }: { style: ChatStyle; children: string }): React.ReactElement {
  return (
    <div
      data-summary-text
      className={`leading-relaxed whitespace-pre-wrap break-words ${MUTED_EM} ${style === 'document' ? `font-serif ${DOCUMENT_TEXT}` : CHAT_TEXT}`}
    >
      <span className="text-(--rp-narration)">{formatChatText(children)}</span>
    </div>
  );
}

interface WritingSummaryProps {
  style: ChatStyle;
  draft: WrittenDraft;
  showReasoning: boolean;
}

function WritingSummary({ style, draft, showReasoning }: WritingSummaryProps): React.ReactElement {
  return (
    <>
      <p className="mb-1 animate-pulse text-xs font-semibold text-fg-muted">Writing summary…</p>
      {showReasoning && draft.reasoning.trim() && <Thinking live={!draft.text}>{draft.reasoning}</Thinking>}
      {draft.text && <SummaryText style={style}>{draft.text}</SummaryText>}
    </>
  );
}

/** A range's first summary, while the AI is writing it. */
export function ChatSummaryDraft(props: WritingSummaryProps): React.ReactElement {
  const { style } = props;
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
      <WritingSummary {...props} />
    </section>
  );
}
