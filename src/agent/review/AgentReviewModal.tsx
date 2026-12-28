import { estimateTokens } from '../../services/AIService';
import { PortalTarget } from '../../components/ui/PortalTarget';
import { useContext, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  Book,
  Check,
  ChevronDown,
  ChevronsDownUp,
  ChevronsUpDown,
  FileText,
  ListPlus,
  ListX,
  MessagesSquare,
  Pencil,
  Settings2,
  ShieldCheck,
  Trash2,
  User,
  X,
} from 'lucide-react';
import {
  DiffStat,
  LineDiffView,
  useLazyLineDiff,
  type DiffLabels,
  type TextPair,
} from '../../components/diff';
import type { ChatOwnerType } from '../../db/characterTypes';
import { itemWord } from '../../services/agentReviewStore';
import { SettingList } from '../../components/history/SnapshotChangeList';
import { keepDecisionDraft, readDecisionDraft } from './decisionDraft';
import { countApproved, defaultDecisions, formatGreetingsForEdit, greetingsEditSeparator } from './diff';
import type { AgentReviewChange, ReviewDecision, ReviewDecisions } from './types';
import { AGENT_NAME } from '../../utils/agentName';

export interface ReviewGroup {
  key: string;
  type: ChatOwnerType;
  /** Set for an item that is not the open one. */
  name?: string;
  changes: AgentReviewChange[];
}

/** By group key, then by change id. */
export type GroupDecisions = Record<string, ReviewDecisions>;

interface AgentReviewModalProps {
  /** Closing and opening the same review again keeps what was decided in it. */
  reviewId: string;
  groups: ReviewGroup[];
  isApplying: boolean;
  onApply: (decisions: GroupDecisions) => void;
  onDiscard: () => void;
  onMinimize: () => void;
}

function changeTitle(change: AgentReviewChange, other: boolean): { label: string; detail: string } {
  const title = describeChange(change, other);
  if (!change.conflict) return title;
  return {
    ...title,
    detail: change.kind === 'entry-added'
      ? 'You deleted this. Approve to bring it back.'
      : 'You changed this too. Approve to replace yours.',
  };
}

function describeChange(change: AgentReviewChange, other: boolean): { label: string; detail: string } {
  switch (change.kind) {
    case 'persona':
      return { label: change.label, detail: other ? 'Persona' : 'Persona draft' };
    case 'field':
      return { label: change.label, detail: 'Character field' };
    case 'greeting':
      if (change.added) {
        return { label: `Greeting #${change.index + 1}`, detail: 'New alternate greeting' };
      }
      if (change.after === '') {
        return { label: `Greeting #${change.index + 1}`, detail: 'Deleted alternate greeting' };
      }
      return { label: `Greeting #${change.index + 1}`, detail: 'Alternate greeting' };
    case 'greetings':
      return { label: 'Greetings list', detail: 'Added, removed, or reordered greetings' };
    case 'entry-added':
      return { label: change.title, detail: `New lorebook entry #${change.entryId}` };
    case 'entry-updated':
      return { label: change.title, detail: `Updated lorebook entry #${change.entryId}` };
    case 'entry-deleted':
      return { label: change.title, detail: `Deleted lorebook entry #${change.entryId}` };
    case 'book-settings':
      return { label: 'Book settings', detail: 'Lorebook name, description, or scan settings' };
  }
}

function ChangeIcon({ change }: { change: AgentReviewChange }): React.ReactElement {
  const className = 'h-4 w-4 shrink-0 text-accent';
  switch (change.kind) {
    case 'persona':
      return <User className={className} />;
    case 'field':
      return change.fieldId === 'name' ? <User className={className} /> : <FileText className={className} />;
    case 'greeting':
    case 'greetings':
      return <MessagesSquare className={className} />;
    case 'entry-added':
      return <ListPlus className={className} />;
    case 'entry-deleted':
      return <ListX className={className} />;
    case 'entry-updated':
      return <Book className={className} />;
    case 'book-settings':
      return <Settings2 className={className} />;
  }
}

type EntryEditChange = Extract<
  AgentReviewChange,
  { kind: 'entry-added' } | { kind: 'entry-updated' }
>;

function entryProposedContent(change: EntryEditChange): string {
  return change.kind === 'entry-added' ? change.content : change.afterContent;
}

function entryProposedKeys(change: EntryEditChange): string[] {
  return change.kind === 'entry-added' ? change.keys : change.afterKeys;
}

function changeTextPair(change: AgentReviewChange): TextPair | null {
  switch (change.kind) {
    case 'persona':
      return change.id === 'avatar' ? null : { before: change.before, after: change.after };
    case 'field':
    case 'greeting':
      return { before: change.before, after: change.after };
    case 'greetings':
      return null;
    case 'entry-added':
      return { before: '', after: change.content };
    case 'entry-updated':
      return { before: change.beforeContent, after: change.afterContent };
    case 'entry-deleted':
      return { before: change.content, after: '' };
    case 'book-settings':
      return null;
  }
}

const REVIEW_LABELS: DiffLabels = { before: 'Original', after: AGENT_NAME };
const CONFLICT_LABELS: DiffLabels = { before: 'Yours', after: AGENT_NAME };

function GreetingsStat({ before, after }: { before: string[]; after: string[] }): React.ReactElement | null {
  const added = Math.max(0, after.length - before.length);
  const removed = Math.max(0, before.length - after.length);
  if (added === 0 && removed === 0) return null;
  return (
    <span className="inline-flex shrink-0 items-center gap-1 text-[11px] font-semibold">
      {added > 0 && (
        <span className="rounded bg-success-soft px-1.5 py-0.5 text-success-soft-fg">
          +{added} greeting{added === 1 ? '' : 's'}
        </span>
      )}
      {removed > 0 && (
        <span className="rounded bg-danger-soft px-1.5 py-0.5 text-danger-soft-fg">
          −{removed} greeting{removed === 1 ? '' : 's'}
        </span>
      )}
    </span>
  );
}

function GreetingBlock({
  index,
  text,
  badge,
  badgeClassName,
  accent,
}: {
  index: number;
  text: string;
  badge?: string;
  badgeClassName?: string;
  accent?: boolean;
}): React.ReactElement {
  return (
    <div
      className={`rounded-lg border p-2.5 ${
        accent ? 'border-accent/30 bg-bg' : 'border-border bg-bg'
      }`}
    >
      <p className="mb-1 flex items-center gap-1.5 text-[11px] font-semibold text-fg-subtle">
        Greeting #{index + 1}
        {badge && (
          <span className={`rounded px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wide ${badgeClassName ?? ''}`}>
            {badge}
          </span>
        )}
      </p>
      <div className="max-h-40 overflow-y-auto whitespace-pre-wrap wrap-break-word text-xs leading-relaxed text-fg">
        {text || <span className="italic text-fg-subtle">(empty)</span>}
      </div>
    </div>
  );
}

function GreetingsListView({ before, after }: { before: string[]; after: string[] }): React.ReactElement {
  const isAppend =
    after.length > before.length && before.every((greeting, index) => greeting === after[index]);
  const isTruncate =
    before.length > after.length && after.every((greeting, index) => greeting === before[index]);
  const MAX_RENDERED_GREETINGS = 100;
  const renderTruncatedNotice = (total: number): React.ReactElement | null => {
    if (total <= MAX_RENDERED_GREETINGS) return null;
    return (
      <p className="rounded-lg border border-border bg-bg p-2.5 text-xs italic text-fg-subtle">
        …and {total - MAX_RENDERED_GREETINGS} more (approve to keep them; edit to prune).
      </p>
    );
  };
  return (
    <div className="grid grid-cols-1 gap-2 md:grid-cols-2">
      <div className="min-w-0 space-y-2">
        <p className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-fg-subtle">
          <span aria-hidden="true" className="inline-block h-2 w-2 rounded-full bg-fg-subtle" />
          Original · {before.length} greeting{before.length === 1 ? '' : 's'}
        </p>
        {before.length === 0 && (
          <p className="rounded-lg border border-border bg-bg p-2.5 text-xs italic text-fg-subtle">
            (no greetings)
          </p>
        )}
        {before.slice(0, MAX_RENDERED_GREETINGS).map((greeting, index) => (
          <GreetingBlock
            key={index}
            index={index}
            text={greeting}
            badge={isTruncate && index >= after.length ? 'Removed' : undefined}
            badgeClassName="bg-danger-soft text-danger-soft-fg"
          />
        ))}
        {renderTruncatedNotice(before.length)}
      </div>
      <div className="min-w-0 space-y-2">
        <p className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-fg-subtle">
          <span aria-hidden="true" className="inline-block h-2 w-2 rounded-full bg-accent" />
          {AGENT_NAME} · {after.length} greeting{after.length === 1 ? '' : 's'}
        </p>
        {after.length === 0 && (
          <p className="rounded-lg border border-border bg-bg p-2.5 text-xs italic text-fg-subtle">
            (no greetings)
          </p>
        )}
        {after.slice(0, MAX_RENDERED_GREETINGS).map((greeting, index) => (
          <GreetingBlock
            key={index}
            index={index}
            text={greeting}
            accent
            badge={isAppend && index >= before.length ? 'New' : undefined}
            badgeClassName="bg-success-soft text-success-soft-fg"
          />
        ))}
        {renderTruncatedNotice(after.length)}
      </div>
    </div>
  );
}

interface ChangeRowProps {
  change: AgentReviewChange;
  /** The change is in an item that is not open. */
  other: boolean;
  decision: ReviewDecision;
  expanded: boolean;
  onToggleExpanded: () => void;
  onApproveChange: (approved: boolean) => void;
  onEditText: (edited: string) => void;
  onEditKeys: (raw: string) => void;
}

function DescriptionTokens({ before, after }: TextPair) {
  const original = estimateTokens(before);
  const proposed = estimateTokens(after);
  const delta = proposed - original;
  return (
    <span className="block text-xs font-normal tabular-nums text-fg-muted" title="Estimated description tokens">
      {original.toLocaleString()} → {proposed.toLocaleString()} tokens
      {delta !== 0 && ` (${delta > 0 ? '+' : ''}${delta.toLocaleString()})`}
    </span>
  );
}

function ChangeRow({
  change,
  other,
  decision,
  expanded,
  onToggleExpanded,
  onApproveChange,
  onEditText,
  onEditKeys,
}: ChangeRowProps): React.ReactElement {
  const [isEditing, setIsEditing] = useState(false);
  const { label, detail } = changeTitle(change, other);
  // A conflict starts denied, so its diff has to show before the user approves it.
  const showBody = expanded && (decision.approved || change.conflict === true);
  const pair = useMemo(() => changeTextPair(change), [change]);
  const { counts, diff: lineDiff } = useLazyLineDiff(pair, showBody && !isEditing);
  const labels = change.conflict ? CONFLICT_LABELS : REVIEW_LABELS;
  const editable =
    (change.kind === 'persona' && change.id !== 'avatar') ||
    change.kind === 'field' ||
    change.kind === 'greeting' ||
    change.kind === 'greetings' ||
    change.kind === 'entry-added' ||
    change.kind === 'entry-updated';
  const editedText =
    decision.edited ??
    (change.kind === 'persona' || change.kind === 'field' || change.kind === 'greeting'
      ? change.after
      : change.kind === 'greetings'
        ? formatGreetingsForEdit(change.after)
        : change.kind === 'entry-added' || change.kind === 'entry-updated'
          ? entryProposedContent(change)
          : '');

  return (
    <article
      className={`overflow-hidden rounded-xl border transition-colors ${
        decision.approved ? 'border-border bg-surface' : 'border-border bg-bg opacity-90'
      }`}
    >
      <div className="flex items-center gap-1.5 p-2 sm:gap-2 sm:p-2.5">
        <button
          type="button"
          onClick={onToggleExpanded}
          aria-expanded={expanded}
          aria-label={`${expanded ? 'Collapse' : 'Expand'} ${label}`}
          className="flex min-w-0 flex-1 items-center gap-2 rounded-lg p-1 text-left transition-colors hover:bg-hover/60"
        >
          <ChevronDown
            className={`h-4 w-4 shrink-0 text-fg-subtle transition-transform ${expanded ? '' : '-rotate-90'}`}
          />
          <span className="rounded-lg bg-accent-soft p-1.5">
            <ChangeIcon change={change} />
          </span>
          <span className="min-w-0 flex-1">
            <span className="block truncate text-sm font-semibold text-fg">{label}</span>
            <span className={`block text-[11px] ${change.conflict ? 'text-warning-soft-fg' : 'truncate text-fg-subtle'}`}>{detail}</span>
            {change.kind === 'persona' && change.id === 'description' && (
              <DescriptionTokens before={change.before} after={editedText} />
            )}
          </span>
        </button>
        {counts && (
          <DiffStat addedWords={counts.addedWords} removedWords={counts.removedWords} />
        )}
        {change.kind === 'greetings' && (
          <GreetingsStat before={change.before} after={change.after} />
        )}
        {editable && decision.approved && expanded && (
          <button
            type="button"
            onClick={() => setIsEditing((editing) => !editing)}
            className={`rounded-lg p-1.5 transition-colors ${
              isEditing ? 'bg-accent text-accent-fg' : 'text-fg-subtle hover:bg-hover hover:text-fg'
            }`}
            title={isEditing ? 'Stop editing' : 'Edit proposed text'}
            aria-label={isEditing ? `Stop editing ${label}` : `Edit proposed ${label}`}
            aria-pressed={isEditing}
          >
            <Pencil className="h-3.5 w-3.5" />
          </button>
        )}
        <button
          type="button"
          onClick={() => onApproveChange(!decision.approved)}
          aria-pressed={decision.approved}
          aria-label={decision.approved ? `Deny ${label}` : `Approve ${label}`}
          className={`inline-flex shrink-0 items-center gap-1 rounded-full border px-2.5 py-1 text-xs font-medium transition-colors ${
            decision.approved
              ? 'border-success/40 bg-success-soft text-success-soft-fg'
              : 'border-border bg-muted text-fg-muted hover:text-fg'
          }`}
        >
          {decision.approved ? <Check className="h-3 w-3" /> : <X className="h-3 w-3" />}
          {decision.approved ? 'Approved' : 'Denied'}
        </button>
      </div>

      {showBody && (
        <div className="space-y-2 border-t border-border px-3 py-3">
          {(change.kind === 'entry-added' || change.kind === 'entry-updated') && (
            <div className="grid grid-cols-1 gap-2 md:grid-cols-2">
              <p className="truncate text-[11px] text-fg-subtle">
                Keys: {(change.kind === 'entry-added' ? change.keys : change.beforeKeys).join(', ') || '—'}
              </p>
              <p className="truncate text-[11px] text-fg-subtle">
                <span className="font-semibold text-accent">{AGENT_NAME}'s keys: </span>
                {(decision.editedKeys ?? entryProposedKeys(change)).join(', ') || '—'}
              </p>
            </div>
          )}
          {isEditing && decision.approved ? (
            <div className="space-y-2">
              {(change.kind === 'entry-added' || change.kind === 'entry-updated') && (
                <KeysInput
                  keys={decision.editedKeys ?? entryProposedKeys(change)}
                  onChange={onEditKeys}
                  label={`Edited keys for ${label}`}
                />
              )}
              <textarea
                value={editedText}
                onChange={(e) => onEditText(e.target.value)}
                rows={change.kind === 'persona' || change.kind === 'field' || change.kind === 'greeting' ? 6 : 8}
                className="w-full rounded-lg border border-accent/40 bg-bg p-2.5 text-xs leading-relaxed text-fg outline-none focus:ring-2 focus:ring-accent/30"
                aria-label={`Edited ${label}`}
              />
              {change.kind === 'greetings' && (
                <p className="text-[11px] text-fg-subtle">
                  Separate greetings with a line containing only {greetingsEditSeparator(change.after)}.
                </p>
              )}
            </div>
          ) : (
            <>
              {change.kind === 'entry-updated' && <SettingList settings={change.settings} labels={labels} />}
              {change.kind === 'persona' && change.id === 'avatar' && (
                <div className="flex justify-around gap-3">
                  {[change.before, change.after].map((src, i) => (
                    <figure key={i} className="text-center text-xs">
                      <figcaption>{i ? 'Proposed' : 'Current'}</figcaption>
                      {src ? <img className="mt-2 h-36 object-contain" src={src} alt={i ? 'Proposed portrait' : 'Current portrait'} /> : 'None'}
                    </figure>
                  ))}
                </div>
              )}
              {lineDiff && <LineDiffView diff={lineDiff} labels={labels} />}
              {change.kind === 'greetings' && (
                <GreetingsListView before={change.before} after={change.after} />
              )}
              {change.kind === 'book-settings' && (
                <ul className="space-y-1 rounded-lg border border-accent/25 bg-accent-soft/40 p-2.5">
                  {change.summary.map((line) => (
                    <li key={line} className="text-xs text-fg">
                      {line}
                    </li>
                  ))}
                </ul>
              )}
            </>
          )}
        </div>
      )}
    </article>
  );
}

/** Keeps the text as typed: rebuilding it from the parsed keys would eat every comma and space. */
function KeysInput({ keys, onChange, label }: {
  keys: string[];
  onChange: (raw: string) => void;
  label: string;
}): React.ReactElement {
  const [text, setText] = useState(() => keys.join(', '));
  return (
    <input
      value={text}
      onChange={(e) => {
        setText(e.target.value);
        onChange(e.target.value);
      }}
      placeholder="Keys, comma separated"
      className="w-full rounded-lg border border-accent/40 bg-bg px-2.5 py-1.5 text-xs text-fg outline-none focus:ring-2 focus:ring-accent/30"
      aria-label={label}
    />
  );
}

interface ReviewRow {
  /** Unique across groups. */
  key: string;
  group: ReviewGroup;
  change: AgentReviewChange;
}

const rowKey = (group: ReviewGroup, change: AgentReviewChange) => `${group.key}|${change.id}`;

function initiallyExpanded(rows: ReviewRow[]): Set<string> {
  const conflicts = rows.filter((row) => row.change.conflict);
  return new Set((conflicts.length > 0 ? conflicts : rows.slice(0, 1)).map((row) => row.key));
}

function defaultRowDecisions(rows: ReviewRow[]): ReviewDecisions {
  return Object.fromEntries(rows.map(({ key, change }) => [key, defaultDecisions([change])[change.id]]));
}

/** New conflicts go back to denied; everything else keeps the user's decisions and edits. */
function carryDecisions(rows: ReviewRow[], prev: ReviewDecisions): ReviewDecisions {
  const next = defaultRowDecisions(rows);
  for (const { key, change } of rows) {
    if (prev[key]) next[key] = change.conflict ? { ...prev[key], approved: false } : prev[key];
  }
  return next;
}

const isBookChange = ({ kind }: AgentReviewChange) => kind.startsWith('entry-') || kind === 'book-settings';

function GroupTitle({ group }: { group: ReviewGroup }): React.ReactElement {
  const word = itemWord(group.type);
  const Icon = group.type === 'lorebook' ? Book : User;
  return (
    <h3 className="flex items-center gap-2 text-sm font-bold text-fg">
      <Icon className="h-4 w-4 shrink-0 text-accent" aria-hidden />
      <span className="truncate">{group.name === undefined ? `This ${word}` : group.name.trim() || '(unnamed)'}</span>
      {group.name !== undefined && (
        <span className="shrink-0 rounded bg-muted px-1.5 py-0.5 text-[11px] font-medium text-fg-muted">{word}</span>
      )}
    </h3>
  );
}

export function AgentReviewModal({
  reviewId,
  groups,
  isApplying,
  onApply,
  onDiscard,
  onMinimize,
}: AgentReviewModalProps): React.ReactElement {
  const portalTarget = useContext(PortalTarget);
  const rows: ReviewRow[] = groups.flatMap((group) =>
    group.changes.map((change) => ({ key: rowKey(group, change), group, change })));
  const rowsKey = rows.map(({ key, change }) => `${key}:${change.conflict ?? false}`).join('\n');
  const [decisions, setDecisions] = useState<ReviewDecisions>(() => {
    const kept = readDecisionDraft(reviewId);
    if (!kept) return defaultRowDecisions(rows);
    return kept.rowsKey === rowsKey ? kept.decisions : carryDecisions(rows, kept.decisions);
  });
  const [expanded, setExpanded] = useState<ReadonlySet<string>>(
    () => initiallyExpanded(rows),
  );
  const [confirmDiscard, setConfirmDiscard] = useState(false);

  // An item can change while the modal is open.
  const decidedRowsRef = useRef(rowsKey);
  useEffect(() => {
    if (decidedRowsRef.current === rowsKey) return;
    decidedRowsRef.current = rowsKey;
    setDecisions((prev) => carryDecisions(rows, prev));
    setExpanded(initiallyExpanded(rows));
    setConfirmDiscard(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [rowsKey]);

  useEffect(() => {
    keepDecisionDraft(reviewId, { rowsKey, decisions });
  }, [decisions, reviewId, rowsKey]);

  useEffect(() => {
    const handleKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        onMinimize();
      }
    };
    document.addEventListener('keydown', handleKey);
    return () => document.removeEventListener('keydown', handleKey);
  }, [onMinimize]);

  const approvedCount = useMemo(() => countApproved(decisions), [decisions]);

  const setApproved = (key: string, approved: boolean) => {
    setDecisions((prev) => ({ ...prev, [key]: { ...prev[key], approved } }));
  };

  const setEdited = (key: string, edited: string) => {
    setDecisions((prev) => ({ ...prev, [key]: { ...prev[key], approved: true, edited } }));
  };

  const setEditedKeys = (key: string, raw: string) => {
    const editedKeys = raw
      .split(',')
      .map((part) => part.trim())
      .filter((part) => part.length > 0);
    setDecisions((prev) => ({ ...prev, [key]: { ...prev[key], approved: true, editedKeys } }));
  };

  const toggleExpanded = (key: string) => {
    setExpanded((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  };

  const setAll = (approved: boolean) => {
    setDecisions((prev) => Object.fromEntries(rows.map(({ key }) => [key, { ...prev[key], approved }])));
  };

  const denyAll = () => {
    setAll(false);
    setConfirmDiscard(false);
  };

  const expandAll = () => setExpanded(new Set(rows.map((row) => row.key)));
  const collapseAll = () => setExpanded(new Set());

  const apply = () => onApply(Object.fromEntries(groups.map((group) => [
    group.key,
    Object.fromEntries(group.changes.map((change) => [
      change.id, decisions[rowKey(group, change)] ?? { approved: false },
    ])),
  ])));

  const renderSection = (group: ReviewGroup, sectionChanges: AgentReviewChange[]) => (
    <>
      {sectionChanges.map((change) => {
        const key = rowKey(group, change);
        return (
          <ChangeRow
            key={key}
            change={change}
            other={group.name !== undefined}
            decision={decisions[key] ?? { approved: !change.conflict }}
            expanded={expanded.has(key)}
            onToggleExpanded={() => toggleExpanded(key)}
            onApproveChange={(approved) => setApproved(key, approved)}
            onEditText={(edited) => setEdited(key, edited)}
            onEditKeys={(raw) => setEditedKeys(key, raw)}
          />
        );
      })}
    </>
  );

  const renderGroup = (group: ReviewGroup) => {
    const specChanges = group.changes.filter((change) => !isBookChange(change));
    const bookChanges = group.changes.filter(isBookChange);
    return (
      <>
        {specChanges.length > 0 && (
          <section aria-label={specChanges[0].kind === 'persona' ? 'Persona changes' : 'Character changes'} className="space-y-2">
            {bookChanges.length > 0 && (
              <h4 className="text-xs font-bold uppercase tracking-wider text-fg-muted">
                Character
              </h4>
            )}
            {renderSection(group, specChanges)}
          </section>
        )}
        {bookChanges.length > 0 && (
          <section aria-label="Lorebook changes" className="space-y-2">
            {specChanges.length > 0 && (
              <h4 className="text-xs font-bold uppercase tracking-wider text-fg-muted">
                Lorebook
              </h4>
            )}
            {renderSection(group, bookChanges)}
          </section>
        )}
      </>
    );
  };

  const shown = groups.filter((group) => group.changes.length > 0);
  const titled = shown.length > 1 || shown.some((group) => group.name !== undefined);

  return createPortal(
    <div
      className="fixed inset-0 z-100 flex items-center justify-center bg-overlay p-3 backdrop-blur-sm sm:p-6"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onMinimize();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="agent-review-title"
        className="flex max-h-[88vh] w-full max-w-4xl flex-col overflow-hidden rounded-2xl bg-bg shadow-2xl ring-1 ring-border"
      >
        <div className="flex shrink-0 items-center gap-2 border-b border-border bg-surface px-4 py-3 sm:px-5">
          <span className="rounded-xl bg-accent-soft p-2">
            <ShieldCheck className="h-5 w-5 text-accent" />
          </span>
          <div className="min-w-0 flex-1">
            <h2 id="agent-review-title" className="truncate text-base font-bold text-fg">
              Review {AGENT_NAME}'s edits
            </h2>
            <p className="text-xs text-fg-muted">
              {approvedCount} of {rows.length} approved · nothing is applied until you confirm
            </p>
          </div>
          <button
            type="button"
            onClick={onMinimize}
            className="rounded-lg p-2 text-fg-muted transition-colors hover:bg-muted hover:text-fg"
            aria-label="Minimize review (decide later)"
            title="Decide later"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="flex shrink-0 items-center gap-1 border-b border-border bg-bg px-4 py-1.5 sm:px-5">
          <span className="mr-auto text-[11px] text-fg-subtle">
            {rows.length} {rows.length === 1 ? 'edit' : 'edits'} proposed{shown.length > 1 ? ` in ${shown.length} items` : ''}
          </span>
          <button
            type="button"
            onClick={expandAll}
            className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-medium text-fg-muted transition-colors hover:bg-muted hover:text-fg"
          >
            <ChevronsUpDown className="h-3.5 w-3.5" />
            Expand all
          </button>
          <button
            type="button"
            onClick={collapseAll}
            className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-medium text-fg-muted transition-colors hover:bg-muted hover:text-fg"
          >
            <ChevronsDownUp className="h-3.5 w-3.5" />
            Collapse all
          </button>
        </div>

        <div className="min-h-0 flex-1 space-y-4 overflow-y-auto overscroll-contain p-3 sm:p-5">
          {shown.map((group) => (
            <div
              key={group.key}
              className={titled ? 'space-y-3 [&:not(:first-child)]:border-t [&:not(:first-child)]:border-border [&:not(:first-child)]:pt-4' : 'space-y-4'}
            >
              {titled && <GroupTitle group={group} />}
              {renderGroup(group)}
            </div>
          ))}
        </div>

        <div className="flex shrink-0 flex-wrap items-center gap-2 border-t border-border bg-surface px-4 py-3 sm:px-5">
          <button
            type="button"
            onClick={() => setAll(true)}
            className="rounded-lg px-3 py-2 text-xs font-medium text-fg-muted transition-colors hover:bg-muted hover:text-fg"
          >
            Approve all
          </button>
          <button
            type="button"
            onClick={denyAll}
            className="rounded-lg px-3 py-2 text-xs font-medium text-fg-muted transition-colors hover:bg-muted hover:text-fg"
          >
            Deny all
          </button>
          <span className="flex-1" />
          {confirmDiscard ? (
            <>
              <button
                type="button"
                onClick={() => setConfirmDiscard(false)}
                className="rounded-lg px-3 py-2 text-xs font-medium text-fg-muted transition-colors hover:bg-muted hover:text-fg"
              >
                Keep
              </button>
              <button
                type="button"
                onClick={onDiscard}
                disabled={isApplying}
                className="inline-flex items-center gap-1.5 rounded-lg bg-danger px-4 py-2 text-xs font-medium text-danger-fg transition-opacity hover:opacity-90 disabled:opacity-50"
              >
                <Trash2 className="h-3.5 w-3.5" />
                Confirm discard
              </button>
            </>
          ) : (
            <button
              type="button"
              onClick={() => setConfirmDiscard(true)}
              disabled={isApplying}
              className="rounded-lg px-3 py-2 text-xs font-medium text-danger transition-colors hover:bg-danger-soft disabled:opacity-50"
            >
              Discard all
            </button>
          )}
          <button
            type="button"
            onClick={apply}
            disabled={isApplying || approvedCount === 0}
            className="inline-flex items-center gap-1.5 rounded-lg bg-accent px-4 py-2 text-xs font-medium text-accent-fg transition-opacity hover:opacity-90 disabled:opacity-50"
          >
            <Check className="h-3.5 w-3.5" />
            {isApplying ? 'Applying…' : `Apply ${approvedCount}`}
          </button>
        </div>
      </div>
    </div>,
    portalTarget ?? document.body,
  );
}
