import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import {
  ArrowDownFromLine,
  ArrowDownToLine,
  Check,
  ChevronLeft,
  ChevronRight,
  ChevronsRight,
  Copy,
  Eye,
  EyeOff,
  GitBranch,
  Pencil,
  RotateCcw,
  ScanText,
  X,
} from 'lucide-react';
import type { ChatStyle, StoredChatResponseStats, VaultChatNode } from '../../db/characterTypes';
import { DeleteMessageButton } from '../../components/ai/components/DeleteMessageButton';
import { FoldedText } from '../../components/ai/components/FoldedText';
import { StatsInfoButton } from '../../components/ai/components/StatsInfoButton';
import { loadUnsavedEdit, saveUnsavedEdit } from '../../utils/chatUnsentText';
import { ChatAvatar } from './ChatAvatar';
import { formatChatText } from './formatChatText';
import { fitTextBox } from './fitTextBox';
import './chatScene.css';

const iconBtn =
  'p-1.5 rounded-md text-fg-subtle hover:text-accent hover:bg-accent-soft disabled:opacity-30 disabled:pointer-events-none transition-colors';
const pickedBtn = 'p-1.5 rounded-md text-accent bg-accent-soft disabled:opacity-30 disabled:pointer-events-none';
const actionBtn = `${iconBtn} opacity-100 md:opacity-0 md:group-hover:opacity-100 focus:opacity-100`;

function CopyMessageButton({ text, disabled }: { text: string; disabled: boolean }): React.ReactElement {
  const [copied, setCopied] = useState(false);
  useEffect(() => {
    if (!copied) return;
    const timer = setTimeout(() => setCopied(false), 1500);
    return () => clearTimeout(timer);
  }, [copied]);
  return (
    <button
      className={actionBtn}
      disabled={disabled}
      onClick={() => {
        void navigator.clipboard.writeText(text).then(
          () => setCopied(true),
          () => undefined,
        );
      }}
      title={copied ? 'Copied' : 'Copy'}
      aria-label={copied ? 'Copied' : 'Copy'}
    >
      {copied ? <Check className="w-3.5 h-3.5 text-success" /> : <Copy className="w-3.5 h-3.5" />}
    </button>
  );
}

interface Stepper {
  index: number;
  count: number;
  onPrev: () => void;
  onNext: () => void;
  /** Lets "next" past the end mean "generate another". */
  canGenerateNext?: boolean;
  /** A text button after the arrows, e.g. to show every greeting. */
  open?: { text: string; onClick: () => void };
}

function StepControls({
  stepper,
  label,
  disabled,
}: {
  stepper: Stepper;
  label: string;
  disabled: boolean;
}): React.ReactElement {
  const atEnd = stepper.index >= stepper.count - 1;
  return (
    <div className="flex items-center gap-0.5 text-xs text-fg-muted">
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
      {stepper.open && (
        <button
          type="button"
          onClick={stepper.open.onClick}
          className="ml-1 rounded-md px-2 py-1 font-medium transition-colors hover:text-accent hover:bg-accent-soft"
        >
          {stepper.open.text}
        </button>
      )}
    </div>
  );
}

interface StyleLook {
  root: (isUser: boolean) => string;
  /** Null hides the avatar. */
  avatar: (isUser: boolean) => string | null;
  column: (isUser: boolean) => string;
  text: (isUser: boolean) => string;
  thinking: string;
  showName: boolean;
  /** Actions sit beside the name instead of under the message. */
  actionsInHeader: boolean;
  /** The user's messages run right to left. */
  mirrorsUser?: boolean;
  /** The avatar shows the whole card instead of a square of it. */
  tallPortrait?: boolean;
  /** No name row: actions float over the message's top edge on hover. */
  floatingActions?: boolean;
}

// Italics use the editor's action color, or a muted tone while roleplay colors are off.
/** Font sizes scaled by the chat's text size setting (`--chat-scale` on the page). */
export const CHAT_TEXT = 'text-[length:calc(0.875rem*var(--chat-scale,1))]';
export const DOCUMENT_TEXT = 'text-[length:calc(1.0625rem*var(--chat-scale,1))]';

export const MUTED_EM = '[&_em]:text-[var(--rp-action,var(--fg-muted))]';
// The accent bubble keeps its own text color: roleplay colors would not read on it.
const OWN_COLORS = '[--rp-dialogue:currentColor] [--rp-action:currentColor] [--rp-narration:currentColor]';

const LOOKS: Record<ChatStyle, StyleLook> = {
  cv: {
    root: (isUser) => `group cv-line ${isUser ? 'cv-row' : 'cv-panel'}`,
    avatar: () => 'cv-portrait',
    column: () => 'cv-body min-w-0 flex flex-col',
    text: () => MUTED_EM,
    thinking: 'mb-2',
    showName: true,
    actionsInHeader: false,
    tallPortrait: true,
  },
  flat: {
    root: (isUser) =>
      `group flex gap-3.5 px-4 sm:px-6 py-4 border-b border-border ${isUser ? 'bg-surface/60' : ''}`,
    avatar: () => 'w-12 h-12 rounded-lg',
    column: () => 'min-w-0 flex-1 flex flex-col',
    text: () => MUTED_EM,
    thinking: 'mb-2',
    showName: true,
    actionsInHeader: true,
  },
  bubbles: {
    root: (isUser) =>
      `group flex gap-2.5 max-w-[88%] sm:max-w-[76%] ${isUser ? 'self-end flex-row-reverse' : ''}`,
    avatar: () => 'w-10 h-10 rounded-full mt-6',
    column: (isUser) => `min-w-0 flex flex-col ${isUser ? 'items-end' : ''}`,
    text: (isUser) =>
      isUser
        ? `rounded-2xl rounded-tr-md bg-accent text-accent-fg px-4 py-2.5 ${OWN_COLORS}`
        : `rounded-2xl rounded-tl-md bg-muted px-4 py-2.5 ${MUTED_EM}`,
    thinking: 'mb-2',
    showName: true,
    actionsInHeader: false,
    mirrorsUser: true,
  },
  document: {
    root: (isUser) => `group relative flex gap-3 ${isUser ? 'rounded-xl bg-surface px-4 py-3' : ''}`,
    avatar: (isUser) => (isUser ? 'w-7 h-7 rounded-full mt-1' : null),
    column: () => 'min-w-0 flex-1 flex flex-col',
    text: (isUser) =>
      `font-serif leading-[1.75] ${MUTED_EM} ${isUser ? 'text-fg-muted' : ''}`,
    thinking: 'mb-2 font-sans',
    showName: false,
    actionsInHeader: false,
    floatingActions: true,
  },
};

export type RangeSpot = 'start' | 'inside' | 'end';

export interface ChatMessageItemProps {
  node: VaultChatNode;
  /** Its place in the chat, counting from 1. */
  number: number;
  name: string;
  thumbnail?: string;
  /** Character or persona id, for the drawn portrait when there is no thumbnail. */
  senderId?: string;
  style: ChatStyle;
  text: string;
  /** Hidden when empty or when the preset turns thinking off. */
  reasoning?: string;
  stats?: StoredChatResponseStats | null;
  streaming: boolean;
  busy: boolean;
  swipes?: Stepper;
  /** Set when the chat splits here: how many ways it goes, and showing them. */
  branches?: { count: number; onOpen: () => void };
  /** `swipe` is the one the edit was opened on. */
  onEdit: (text: string, swipe: number) => void;
  /** Saves the edit, then writes a new reply to it. */
  onEditAndRegenerate?: (text: string) => void;
  onDelete: () => void;
  /** Messages a delete removes: this one and everything after it, on every branch. */
  deleteCount?: number;
  onDeleteSwipe?: () => void;
  onToggleHidden?: () => void;
  onBranch?: () => void;
  onRegenerate?: () => void;
  onContinue?: () => void;
  onInspect?: () => void;
  onSummarizeFrom?: () => void;
  /** Set while a summary range is being picked and could end here. */
  onSummarizeTo?: () => void;
  rangeSpot?: RangeSpot;
  /** Raw text to start editing from (macros unfilled). */
  rawText: string;
  /** Changes to a new number to open this message for editing. */
  editRequest?: number;
  /** Called when an edit opens; what it returns, when it closes. */
  trackEdit?: () => () => void;
  /** Edits open anywhere in the chat, this message's included. Nothing generates until they close. */
  openEdits?: number;
  /** Drawn because of a scroll: an unfinished edit in it must not pull the view or the focus. */
  quiet?: boolean;
}

export function ChatMessageItem({
  node,
  number,
  name,
  thumbnail,
  senderId,
  style,
  text,
  reasoning,
  stats,
  streaming,
  busy,
  swipes,
  branches,
  onEdit,
  onEditAndRegenerate,
  onDelete,
  deleteCount = 1,
  onDeleteSwipe,
  onToggleHidden,
  onBranch,
  onRegenerate,
  onContinue,
  onInspect,
  onSummarizeFrom,
  onSummarizeTo,
  rangeSpot,
  rawText,
  editRequest,
  trackEdit,
  openEdits = 0,
  quiet = false,
}: ChatMessageItemProps): React.ReactElement {
  const isUser = node.role === 'user';
  const look = LOOKS[style];
  const mirrored = isUser && !!look.mirrorsUser;
  const [editing, setEditing] = useState<string | null>(() => loadUnsavedEdit(node.chatId, node.id, rawText));
  /** What the open edit started from: the message can move to another swipe meanwhile. */
  const [source, setSource] = useState({ swipe: node.activeSwipe, text: rawText });
  /** Opened with an edit left unfinished earlier. */
  const [restored, setRestored] = useState(editing !== null);
  const [confirmDiscard, setConfirmDiscard] = useState(false);
  const [seenEditRequest, setSeenEditRequest] = useState(editRequest);
  const openEditor = () => {
    setSource({ swipe: node.activeSwipe, text: rawText });
    setEditing(rawText);
  };
  if (editRequest !== seenEditRequest) {
    setSeenEditRequest(editRequest);
    if (editRequest !== undefined && !busy && !streaming && editing === null) openEditor();
  }
  const editorRef = useRef<HTMLTextAreaElement>(null);

  const isEditing = editing !== null;
  const held = openEdits > (isEditing ? 1 : 0);
  useLayoutEffect(() => fitTextBox(editorRef.current), [editing]);

  // After the box has its full height: focusing sooner scrolls to where a two-line box would be.
  useLayoutEffect(() => {
    if (!isEditing || restored) return;
    editorRef.current?.focus({ preventScroll: true });
    editorRef.current?.parentElement?.scrollIntoView({ block: 'nearest' });
  }, [isEditing, restored]);

  useEffect(() => (isEditing ? trackEdit?.() : undefined), [isEditing, trackEdit]);

  useEffect(() => {
    if (!restored || quiet) return;
    editorRef.current?.scrollIntoView({ block: 'center' });
    editorRef.current?.focus({ preventScroll: true });
  }, [restored, quiet]);

  const closeEditor = () => {
    saveUnsavedEdit(node.chatId, node.id, source.text, null);
    setEditing(null);
    setRestored(false);
    setConfirmDiscard(false);
  };

  const cancelEdit = () => {
    if (editing !== source.text) setConfirmDiscard(true);
    else closeEditor();
  };

  const keepEditing = () => {
    setConfirmDiscard(false);
    editorRef.current?.focus();
  };

  const saveEdit = () => {
    if (editing === null || busy) return;
    const next = editing.trim();
    closeEditor();
    if (next && next !== source.text) onEdit(next, source.swipe);
  };

  const saveAndRegenerate = () => {
    if (editing === null || busy || held || !onEditAndRegenerate) return;
    const next = editing.trim();
    if (!next) return;
    closeEditor();
    onEditAndRegenerate(next);
  };

  const avatarClass = look.avatar(isUser);
  const statsButton = stats && !streaming ? <StatsInfoButton stats={stats} /> : null;
  const numberLabel = <span className="text-[11px] leading-4 tabular-nums text-fg-muted">#{number}</span>;
  // Without a name row there is no portrait on every message, so the number sits with the actions.
  const actionsInfo = look.showName ? null : <>{numberLabel}{statsButton}</>;

  const actions =
    editing === null ? (
      <div className="flex flex-wrap items-center justify-end gap-0.5">
        {onInspect && !streaming && (
          <button className={actionBtn} onClick={onInspect} title="Prompt sent" aria-label="Prompt sent">
            <ScanText className="w-3.5 h-3.5" />
          </button>
        )}
        {onContinue && (
          <button className={actionBtn} onClick={onContinue} disabled={busy || held} title="Continue" aria-label="Continue">
            <ChevronsRight className="w-3.5 h-3.5" />
          </button>
        )}
        {onRegenerate && (
          <button className={actionBtn} onClick={onRegenerate} disabled={busy || held} title="Regenerate" aria-label="Regenerate">
            <RotateCcw className="w-3.5 h-3.5" />
          </button>
        )}
        <CopyMessageButton text={text} disabled={busy || streaming || !text} />
        <button
          className={actionBtn}
          onClick={openEditor}
          disabled={busy || streaming}
          title="Edit"
          aria-label="Edit"
        >
          <Pencil className="w-3.5 h-3.5" />
        </button>
        {onToggleHidden && (
          <button
            className={actionBtn}
            onClick={onToggleHidden}
            disabled={busy || streaming}
            title={node.hidden ? 'Show to AI' : 'Hide from AI'}
            aria-label={node.hidden ? 'Show to AI' : 'Hide from AI'}
          >
            {node.hidden ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5" />}
          </button>
        )}
        {onSummarizeFrom && (
          <button
            className={rangeSpot === 'start' ? pickedBtn : actionBtn}
            onClick={onSummarizeFrom}
            disabled={busy || streaming}
            aria-pressed={rangeSpot === 'start'}
            title="Summarize from here"
            aria-label="Summarize from here"
          >
            <ArrowDownFromLine className="w-3.5 h-3.5" />
          </button>
        )}
        {onSummarizeTo && (
          <button
            className={rangeSpot === 'end' ? pickedBtn : iconBtn}
            onClick={onSummarizeTo}
            disabled={busy || streaming}
            aria-pressed={rangeSpot === 'end'}
            title="Summarize to here"
            aria-label="Summarize to here"
          >
            <ArrowDownToLine className="w-3.5 h-3.5" />
          </button>
        )}
        {onBranch && (
          <button className={actionBtn} onClick={onBranch} disabled={busy} title="Branch from here" aria-label="Branch from here">
            <GitBranch className="w-3.5 h-3.5" />
          </button>
        )}
        {onDeleteSwipe && <DeleteMessageButton onDelete={onDeleteSwipe} disabled={busy} label="Delete this swipe" />}
        <DeleteMessageButton
          onDelete={onDelete}
          disabled={busy}
          label={deleteCount === 1 ? 'Delete message' : undefined}
          confirmText={deleteCount === 1 ? 'Delete message' : `Delete ${deleteCount} messages`}
        />
      </div>
    ) : null;

  const swipeControls =
    swipes && editing === null ? (
      <StepControls stepper={swipes} label={node.parentId === null ? 'greeting' : 'swipe'} disabled={busy} />
    ) : null;
  // A row under every message would leave a gap below each one, so only the swiping tip gets it.
  const floating = !!look.floatingActions && !swipeControls;
  const actionsInHeader = !floating && (look.actionsInHeader || !swipeControls);
  const wideEditor = style === 'bubbles' && editing !== null;
  const showHeader = look.showName || !!branches || (actionsInHeader && editing === null);

  return (
    <div
      data-message={node.id}
      className={`${look.root(isUser)} ${wideEditor ? 'w-full' : ''} ${rangeSpot ? (style === 'document' ? 'shadow-[-6px_0_0_var(--bg),-9px_0_0_var(--accent)]' : 'shadow-[-3px_0_0_var(--accent)]') : ''}`}
    >
      {floating && editing === null && (
        <div className="absolute -top-4 right-2 z-10 flex md:hidden md:group-hover:flex md:focus-within:flex items-center rounded-lg border border-border bg-surface pl-2 pr-0.5 shadow-sm">
          {actionsInfo}
          {actions}
        </div>
      )}
      {avatarClass && (
        <div className={style === 'cv' ? avatarClass : 'shrink-0 flex flex-col items-center gap-1'}>
          <ChatAvatar id={senderId} name={name} src={thumbnail} tone={isUser ? 'user' : 'character'} tall={look.tallPortrait} className={style === 'cv' ? 'cv-picture' : avatarClass} />
          {look.showName && numberLabel}
        </div>
      )}
      <div className={`${look.column(isUser)} ${wideEditor ? 'flex-1' : ''}`}>
        {showHeader && (
          <div className={`flex items-center gap-2 mb-1 min-h-7 ${mirrored ? 'flex-row-reverse' : ''} ${style === 'cv' ? 'cv-header flex-wrap gap-y-0' : ''}`}>
            {look.showName && (
              <span className={`inline-flex items-center font-semibold ${style === 'cv' ? 'cv-name text-base text-fg' : 'text-xs text-fg-muted'}`}>
                {name}
                {statsButton}
              </span>
            )}
            {branches && (
              <button
                type="button"
                onClick={branches.onOpen}
                title="Show branches"
                className="inline-flex items-center gap-1 whitespace-nowrap rounded-md px-1.5 py-1 text-xs text-fg-muted transition-colors hover:text-accent hover:bg-accent-soft"
              >
                <GitBranch className="w-3.5 h-3.5" aria-hidden />
                {branches.count} branches
              </button>
            )}
            {actionsInHeader && (
              <div className={`flex items-center ${mirrored ? 'mr-auto flex-row-reverse' : 'ml-auto'}`}>
                {actionsInfo}
                {actions}
              </div>
            )}
          </div>
        )}

        {node.hidden && (
          <p className="mb-1 flex items-center gap-1 text-xs text-fg-muted">
            <EyeOff className="h-3 w-3" aria-hidden /> Hidden from AI
          </p>
        )}

        {editing !== null ? (
          <div
            className="w-full scroll-my-4 rounded-2xl border border-accent bg-surface p-2 ring-2 ring-accent/25"
            onKeyDown={(e) => {
              if (e.key !== 'Escape') return;
              e.preventDefault();
              if (confirmDiscard) keepEditing();
              else cancelEdit();
            }}
          >
            <textarea
              ref={editorRef}
              value={editing}
              onChange={(e) => {
                setEditing(e.target.value);
                saveUnsavedEdit(node.chatId, node.id, source.text, e.target.value);
                setConfirmDiscard(false);
              }}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) saveEdit();
              }}
              className={`w-full resize-none bg-transparent px-2 py-1 ${CHAT_TEXT} leading-relaxed outline-none!`}
              aria-label="Edit message"
            />
            {confirmDiscard ? (
              <div className="flex flex-wrap items-center justify-end gap-2 px-1 text-sm">
                <span role="alert" className="mr-auto text-fg-muted">Discard your changes?</span>
                <button onClick={closeEditor} className="rounded-lg px-3 py-1.5 font-medium text-danger transition-colors hover:bg-danger-soft">
                  Discard
                </button>
                <button onClick={keepEditing} className="rounded-lg bg-accent px-3 py-1.5 font-medium text-accent-fg hover:opacity-90">
                  Keep editing
                </button>
              </div>
            ) : (
              <div className="flex justify-end gap-1">
                <button onClick={cancelEdit} className={iconBtn} title="Cancel" aria-label="Cancel edit">
                  <X className="w-4 h-4" />
                </button>
                {onEditAndRegenerate && (
                  <button
                    onClick={saveAndRegenerate}
                    disabled={busy || held}
                    className={iconBtn}
                    title="Save and regenerate the reply"
                    aria-label="Save and regenerate the reply"
                  >
                    <RotateCcw className="w-4 h-4" />
                  </button>
                )}
                <button onClick={saveEdit} disabled={busy} className={iconBtn} title="Save" aria-label="Save edit">
                  <Check className="w-4 h-4" />
                </button>
              </div>
            )}
          </div>
        ) : (
          <div
            className={`${style === 'document' ? DOCUMENT_TEXT : CHAT_TEXT} leading-relaxed whitespace-pre-wrap break-words ${look.text(isUser)} ${node.hidden ? 'opacity-50' : ''}`}
          >
            {reasoning?.trim() && (
              <div className={`whitespace-normal ${CHAT_TEXT} leading-normal ${look.thinking}`}>
                <FoldedText label={streaming && !text ? 'Thinking…' : 'Thinking'}>{reasoning.trim()}</FoldedText>
              </div>
            )}
            <span className="text-(--rp-narration)">{formatChatText(text)}</span>
            {streaming && <span className="inline-block w-2 h-4 ml-1 align-middle bg-fg-muted animate-pulse" />}
          </div>
        )}

        {floating ? null : !actionsInHeader ? (
          <div className={`mt-1 flex items-center gap-1 ${mirrored ? 'flex-row-reverse' : ''}`}>
            {swipeControls}
            {actionsInfo}
            <span className="w-px h-3.5 bg-border mx-1 hidden md:group-hover:block" />
            {actions}
          </div>
        ) : (
          swipeControls && <div className="mt-1">{swipeControls}</div>
        )}
      </div>
    </div>
  );
}
