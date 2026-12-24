import { useEffect, useRef, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { Square, Trash2, X } from 'lucide-react';
import { useLocation, useNavigate } from 'react-router-dom';
import {
  discardPersonaDraft,
  dismissEndedRun,
  findPersonaDraft,
  requestAgentChat,
  stopAgentRun,
  useAgentRows,
  type AgentRow,
} from '../agent';
import { useCharacterContext, useLorebookContext } from '../context';
import { characterDb } from '../db';
import { usePersonaThumbnails } from '../hooks/usePersonaThumbnails';
import { useDraggableSpot } from '../hooks/useDraggableSpot';
import { sayItemDeleted } from '../services/agentReviewStore';
import { readPersonaEntry, readPersonaVault } from '../services/chat/personaVault';
import { queueSave, settleEditors } from '../services/itemSaves';
import { flushChatSessions } from '../utils/chatSessionFlush';
import { useMascotShown } from '../utils/mascotShown';
import { showEphemeralToast } from '../utils/ephemeralToast';
import { ConfirmDialog } from './ui/ConfirmDialog';
import { LorebookCover } from './vault/LorebookCover';
import { PortraitCover } from './vault/PortraitCover';
import { Vega } from './vega/Vega';
import type { VegaMood } from './vega/useVegaAction';
import { AGENT_NAME } from '../utils/agentName';

const NOTHING = 'Nothing running';
const LIST_WIDTH_PX = 288;
const SCREEN_MARGIN_PX = 8;

const STATE: Record<AgentRow['state'], { label: string; count: string; className: string }> = {
  working: { label: 'Working…', count: 'working', className: 'text-accent' },
  review: { label: 'Ready to review', count: 'to review', className: 'text-warning' },
  failed: { label: 'Stopped early', count: 'stopped early', className: 'text-danger' },
  finished: { label: 'Finished', count: 'finished', className: 'text-success' },
  draft: { label: 'Not saved yet', count: 'not saved yet', className: 'text-fg-muted' },
};

const STATES = Object.keys(STATE) as AgentRow['state'][];

const BADGE: Record<VegaMood, string> = {
  idle: 'bg-accent text-accent-fg',
  working: 'bg-accent text-accent-fg',
  waiting: 'bg-warning text-warning-fg',
  stopped: 'bg-danger text-danger-fg',
};

/** What needs the user comes before what is still going. */
function moodOf(rows: AgentRow[]): VegaMood {
  const has = (state: AgentRow['state']) => rows.some((row) => row.state === state);
  if (has('review')) return 'waiting';
  if (has('failed')) return 'stopped';
  return has('working') ? 'working' : 'idle';
}

interface NamedRow extends AgentRow {
  name: string;
  thumbnail?: string;
}

function rowAction({ state, draft, ownerType, ownerId }: AgentRow, onDiscard: () => void) {
  if (state === 'working') {
    return { title: 'Stop', label: `Stop ${AGENT_NAME} on`, icon: <Square className="size-3.5 fill-current" />, run: () => stopAgentRun(ownerType, ownerId) };
  }
  if (draft) return { title: 'Discard draft', label: 'Discard', icon: <Trash2 className="size-4" />, run: onDiscard };
  if (state === 'review') return null;
  return { title: 'Dismiss', label: 'Dismiss', icon: <X className="size-4" />, run: () => dismissEndedRun(ownerType, ownerId) };
}

function SessionRow({ row, onOpen, onDiscard }: { row: NamedRow; onOpen: () => void; onDiscard: () => void }) {
  const state = STATE[row.state];
  const action = rowAction(row, onDiscard);
  return (
    <li className="flex items-center gap-1 rounded-lg pr-1 hover:bg-hover">
      <button type="button" onClick={onOpen} className="flex min-w-0 flex-1 items-center gap-3 rounded-lg p-2 text-left">
        <span className="relative size-9 shrink-0 overflow-hidden rounded-lg">
          {row.thumbnail ? (
            <img src={row.thumbnail} alt="" className="size-full object-cover object-top" />
          ) : row.ownerType === 'lorebook' ? (
            <LorebookCover id={row.ownerId} small />
          ) : (
            <PortraitCover id={row.ownerId} kind={row.ownerType === 'persona' ? 'persona' : 'character'} small />
          )}
        </span>
        <span className="min-w-0 flex-1">
          <span className="block truncate text-sm font-medium text-fg">{row.name}</span>
          <span className={`block text-xs ${state.className}`}>{state.label}</span>
        </span>
      </button>
      {action && (
        <button
          type="button"
          onClick={action.run}
          className="shrink-0 rounded-lg p-2 text-fg-muted transition-colors hover:text-fg"
          title={action.title}
          aria-label={`${action.label} ${row.name}`}
        >
          {action.icon}
        </button>
      )}
    </li>
  );
}

function Dock({ rows, onOpen }: { rows: NamedRow[]; onOpen: (row: NamedRow) => Promise<void> }) {
  const { buttonRef, spot, dragging, endsDrag, dragHandlers } = useDraggableSpot('cv.agentDockSpot');
  const rootRef = useRef<HTMLDivElement>(null);
  const [list, setList] = useState<React.CSSProperties | null>(null);
  const [discarding, setDiscarding] = useState<NamedRow | null>(null);
  const [pokes, setPokes] = useState(0);
  const open = list !== null;

  useEffect(() => {
    if (!open) return;
    const close = () => setList(null);
    const onPointerDown = (event: PointerEvent) => {
      if (!rootRef.current?.contains(event.target as Node)) close();
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      event.stopPropagation();
      close();
      buttonRef.current?.focus();
    };
    document.addEventListener('pointerdown', onPointerDown, true);
    document.addEventListener('keydown', onKeyDown, true);
    window.addEventListener('resize', close);
    return () => {
      document.removeEventListener('pointerdown', onPointerDown, true);
      document.removeEventListener('keydown', onKeyDown, true);
      window.removeEventListener('resize', close);
    };
  }, [buttonRef, open]);

  const toggle = () => {
    if (endsDrag()) return;
    setPokes((count) => count + 1);
    const button = buttonRef.current?.getBoundingClientRect();
    if (open || !button) {
      setList(null);
      return;
    }
    const screenWidth = document.documentElement.clientWidth;
    const width = Math.min(LIST_WIDTH_PX, screenWidth - 2 * SCREEN_MARGIN_PX);
    const left = Math.min(Math.max(SCREEN_MARGIN_PX, button.left), screenWidth - width - SCREEN_MARGIN_PX);
    const above = button.top > window.innerHeight / 2;
    setList({
      width,
      left: left - button.left,
      [above ? 'bottom' : 'top']: button.height + SCREEN_MARGIN_PX,
      maxHeight: (above ? button.top : window.innerHeight - button.bottom) - 2 * SCREEN_MARGIN_PX,
    });
  };

  const summary = STATES
    .map((state) => ({ state, total: rows.filter((row) => row.state === state).length }))
    .filter(({ total }) => total > 0)
    .map(({ state, total }) => `${total} ${STATE[state].count}`)
    .join(' · ');
  const mood = moodOf(rows);

  return (
    <div
      ref={rootRef}
      className={`fixed kb-open:hidden ${open ? 'z-50' : 'z-20'} ${spot ? '' : 'bottom-20 left-4'}`}
      style={spot ?? undefined}
    >
      <button
        ref={buttonRef}
        type="button"
        onClick={toggle}
        {...dragHandlers}
        style={{ touchAction: 'none' }}
        aria-expanded={open}
        aria-label={`${AGENT_NAME} sessions: ${summary || NOTHING}`}
        title={summary || NOTHING}
        className={`relative block size-16 rounded-2xl select-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent ${
          dragging ? 'cursor-grabbing' : 'cursor-pointer'
        }`}
      >
        <Vega mood={mood} carried={dragging} pokes={pokes} />
        {rows.length > 0 ? (
          <span
            aria-hidden="true"
            className={`absolute top-0 -right-1 flex h-5 min-w-5 items-center justify-center rounded-full px-1 text-xs font-semibold ring-2 ring-bg ${BADGE[mood]}`}
          >
            {rows.length}
          </span>
        ) : null}
      </button>
      {open ? (
        <div
          role="dialog"
          aria-label={`${AGENT_NAME} sessions`}
          style={list}
          className="absolute flex flex-col overflow-hidden rounded-xl border border-border bg-surface shadow-xl"
        >
          <p className="shrink-0 border-b border-border px-3 py-2 text-xs text-fg-muted">
            <span className="font-semibold text-fg">{AGENT_NAME}</span> · {summary || NOTHING}
          </p>
          <ul className="min-h-0 overflow-y-auto overscroll-contain p-1 empty:hidden">
            {rows.map((row) => (
              <SessionRow
                key={`${row.ownerType}:${row.ownerId}`}
                row={row}
                onOpen={() => {
                  setList(null);
                  void onOpen(row);
                }}
                onDiscard={() => {
                  setList(null);
                  setDiscarding(row);
                }}
              />
            ))}
          </ul>
        </div>
      ) : null}
      <span role="status" className="sr-only">{summary}</span>
      <ConfirmDialog
        open={discarding !== null}
        title="Discard draft?"
        message={`“${discarding?.name}” was never saved. The draft and its chat with ${AGENT_NAME} will be gone.`}
        variant="danger"
        confirmLabel="Discard"
        onCancel={() => setDiscarding(null)}
        onConfirm={() => {
          if (discarding) void discardPersonaDraft(discarding.ownerId);
          setDiscarding(null);
        }}
      />
    </div>
  );
}

/** The mascot in the corner, who keeps the list of agent sessions. */
export function AgentDock(): React.ReactElement | null {
  const { characterListItems, currentCharacter, openCharacter } = useCharacterContext();
  const { lorebookListItems, currentLorebook, openLorebook } = useLorebookContext();
  const { pathname } = useLocation();
  const navigate = useNavigate();
  const openingRef = useRef(false);
  const shown = useMascotShown();

  const agentRows = useAgentRows();
  const personaIds = agentRows.filter((row) => row.ownerType === 'persona').map((row) => row.ownerId);
  const hasPersonas = personaIds.length > 0;
  const personas = useLiveQuery(async () => (hasPersonas ? (await readPersonaVault(false)).items : []), [hasPersonas]);
  const personaThumbnails = usePersonaThumbnails(personaIds);

  const rows = agentRows.flatMap((row): NamedRow[] => {
    if (row.ownerType === 'persona') {
      const saved = personas?.find(({ id }) => id === row.ownerId);
      if (saved) return [{ ...row, draft: undefined, name: saved.name.trim() || 'User', thumbnail: personaThumbnails.get(saved.id) }];
      return row.draft ? [{ ...row, name: row.draft.entry.name.trim() || 'New persona', thumbnail: row.draft.entry.avatar }] : [];
    }
    if (row.ownerType === 'lorebook') {
      const book = lorebookListItems.find(({ id }) => id === row.ownerId);
      return book ? [{ ...row, name: book.name }] : [];
    }
    const card = characterListItems.find(({ id }) => id === row.ownerId);
    return card ? [{ ...row, name: card.name, thumbnail: card.thumbnailData }] : [];
  });

  const open = async ({ ownerType, ownerId, viewed }: NamedRow) => {
    if (viewed && pathname === '/' && ownerType !== 'persona') return;
    if (openingRef.current) return;
    openingRef.current = true;
    try {
      if (ownerType === 'persona') {
        if (!(await readPersonaEntry(ownerId) ?? await findPersonaDraft(ownerId))) {
          dismissEndedRun(ownerType, ownerId);
          sayItemDeleted(ownerType);
          return;
        }
        await flushChatSessions();
        await queueSave(settleEditors);
        requestAgentChat(ownerType, ownerId);
        if (pathname !== '/personas') await navigate('/personas');
        return;
      }
      const isCard = ownerType === 'character';
      if (await (isCard ? characterDb.characters : characterDb.lorebooks).where('id').equals(ownerId).count() === 0) {
        dismissEndedRun(ownerType, ownerId);
        sayItemDeleted(ownerType);
        return;
      }
      requestAgentChat(ownerType, ownerId);
      const alreadyOpen = (isCard ? currentCharacter : currentLorebook)?.id === ownerId;
      if (!alreadyOpen) {
        await flushChatSessions();
        await queueSave(settleEditors);
        // The personas page closes any open item, so it has to go first.
        if (pathname === '/personas') await navigate('/');
        await (isCard ? openCharacter : openLorebook)(ownerId);
      }
      if (pathname !== '/') await navigate('/');
    } catch (error) {
      console.error('Failed to open an agent session:', error);
      showEphemeralToast({ type: 'error', title: "Couldn't open it", message: 'Please try again.' });
    } finally {
      openingRef.current = false;
    }
  };

  // Leaving the studio would throw away a character that is not saved yet.
  if (pathname === '/ai-create' || (!shown && rows.every((row) => row.viewed))) return null;
  return <Dock rows={rows} onOpen={open} />;
}
