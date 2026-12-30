import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { CHAT_TEXT } from './ChatMessageItem';
import { fitTextBox } from './fitTextBox';

interface ChatSummaryEditorProps {
  /** The saved text, empty for a new summary. */
  original: string;
  /** Text left unsaved earlier. */
  unsaved?: string | null;
  busy: boolean;
  /** Opens without taking the focus or moving the view. */
  quiet?: boolean;
  /** Called when the editor opens; what it returns, when it closes. */
  trackEdit?: () => () => void;
  onChange: (text: string) => void;
  onSave: (text: string) => void;
  onClose: () => void;
}

export function ChatSummaryEditor({ original, unsaved, busy, quiet = false, trackEdit, onChange, onSave, onClose }: ChatSummaryEditorProps): React.ReactElement {
  const [text, setText] = useState(unsaved ?? original);
  const [confirmDiscard, setConfirmDiscard] = useState(false);
  const ref = useRef<HTMLTextAreaElement>(null);

  useLayoutEffect(() => fitTextBox(ref.current), [text]);
  useEffect(() => trackEdit?.(), [trackEdit]);

  const [startedQuiet] = useState(quiet);
  useEffect(() => {
    if (startedQuiet) return;
    ref.current?.scrollIntoView({ block: 'center' });
    ref.current?.focus({ preventScroll: true });
  }, [startedQuiet]);

  const cancel = () => {
    if (text.trim() !== original.trim()) setConfirmDiscard(true);
    else onClose();
  };
  const keepEditing = () => {
    setConfirmDiscard(false);
    ref.current?.focus();
  };
  const canSave = !busy && text.trim() !== '';
  const save = () => {
    if (canSave) onSave(text.trim());
  };

  return (
    <div
      className="rounded-xl border border-accent bg-surface p-2 ring-2 ring-accent/25"
      onKeyDown={(e) => {
        if (e.key !== 'Escape') return;
        e.preventDefault();
        if (confirmDiscard) keepEditing();
        else cancel();
      }}
    >
      <textarea
        ref={ref}
        value={text}
        rows={4}
        onChange={(e) => {
          setText(e.target.value);
          setConfirmDiscard(false);
          onChange(e.target.value);
        }}
        onKeyDown={(e) => {
          if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) save();
        }}
        className={`w-full resize-none bg-transparent px-2 py-1 ${CHAT_TEXT} leading-relaxed outline-none!`}
        aria-label="Summary text"
      />
      <div className="flex flex-wrap items-center justify-end gap-2 px-1 text-sm">
        {confirmDiscard ? (
          <>
            <span role="alert" className="mr-auto text-fg-muted">Discard your changes?</span>
            <button onClick={onClose} className="rounded-lg px-3 py-1.5 font-medium text-danger transition-colors hover:bg-danger-soft">
              Discard
            </button>
            <button onClick={keepEditing} className="rounded-lg bg-accent px-3 py-1.5 font-medium text-accent-fg hover:opacity-90">
              Keep editing
            </button>
          </>
        ) : (
          <>
            <button onClick={cancel} className="rounded-lg px-3 py-1.5 font-medium text-fg-muted transition-colors hover:bg-hover hover:text-fg">
              Cancel
            </button>
            <button
              onClick={save}
              disabled={!canSave}
              className="rounded-lg bg-accent px-3 py-1.5 font-medium text-accent-fg hover:opacity-90 disabled:opacity-40"
            >
              Save
            </button>
          </>
        )}
      </div>
    </div>
  );
}
