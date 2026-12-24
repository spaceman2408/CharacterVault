import { useEffect, useRef, useState } from 'react';
import { Square, X } from 'lucide-react';
import { useLocation, useNavigate } from 'react-router-dom';
import { dismissEndedRun, requestAgentChat, stopAgentRun, useAgentRows, type AgentRow } from '../agent';
import { useCharacterContext, useLorebookContext } from '../context';
import { characterDb } from '../db';
import { useDraggableSpot } from '../hooks/useDraggableSpot';
import { sayItemDeleted } from '../services/agentReviewStore';
import { queueSave, settleEditors } from '../services/itemSaves';
import { flushChatSessions } from '../utils/chatSessionFlush';
import { showEphemeralToast } from '../utils/ephemeralToast';
import { LorebookCover } from './vault/LorebookCover';
import { PortraitCover } from './vault/PortraitCover';

const LIST_WIDTH_PX = 288;
const SCREEN_MARGIN_PX = 8;

const STATE: Record<AgentRow['state'], { label: string; count: string; className: string }> = {
  working: { label: 'Working…', count: 'working', className: 'text-accent' },
  review: { label: 'Ready to review', count: 'to review', className: 'text-warning' },
  failed: { label: 'Stopped early', count: 'stopped early', className: 'text-danger' },
  finished: { label: 'Finished', count: 'finished', className: 'text-success' },
};

const STATES = Object.keys(STATE) as AgentRow['state'][];

interface NamedRow extends AgentRow {
  name: string;
  thumbnail?: string;
}

function StarFace({ working }: { working: boolean }) {
  return (
    <svg
      viewBox="0 0 48 48"
      aria-hidden="true"
      className={`size-9 text-accent ${working ? 'motion-safe:animate-[agent-bob_1.4s_ease-in-out_infinite]' : ''}`}
    >
      <path
        d="M24 7.5l5 10.6 11.6 1.5-8.5 8 2.1 11.5L24 33.5l-10.2 5.6 2.1-11.5-8.5-8L19 18.1z"
        fill="currentColor"
        stroke="currentColor"
        strokeWidth="5"
        strokeLinejoin="round"
      />
      <g className="fill-surface">
        <ellipse cx="19.5" cy="24" rx="1.9" ry="2.7" />
        <ellipse cx="28.5" cy="24" rx="1.9" ry="2.7" />
      </g>
    </svg>
  );
}

function SessionRow({ row, onOpen }: { row: NamedRow; onOpen: () => void }) {
  const state = STATE[row.state];
  const working = row.state === 'working';
  return (
    <li className="flex items-center gap-1 rounded-lg pr-1 hover:bg-hover">
      <button type="button" onClick={onOpen} className="flex min-w-0 flex-1 items-center gap-3 rounded-lg p-2 text-left">
        <span className="relative size-9 shrink-0 overflow-hidden rounded-lg">
          {row.thumbnail ? (
            <img src={row.thumbnail} alt="" className="size-full object-cover object-top" />
          ) : row.ownerType === 'lorebook' ? (
            <LorebookCover id={row.ownerId} small />
          ) : (
            <PortraitCover id={row.ownerId} kind="character" small />
          )}
        </span>
        <span className="min-w-0 flex-1">
          <span className="block truncate text-sm font-medium text-fg">{row.name}</span>
          <span className={`block text-xs ${state.className}`}>{state.label}</span>
        </span>
      </button>
      {row.state === 'review' ? null : (
        <button
          type="button"
          onClick={() => (working ? stopAgentRun : dismissEndedRun)(row.ownerType, row.ownerId)}
          className="shrink-0 rounded-lg p-2 text-fg-muted transition-colors hover:text-fg"
          title={working ? 'Stop' : 'Dismiss'}
          aria-label={`${working ? 'Stop the agent on' : 'Dismiss'} ${row.name}`}
        >
          {working ? <Square className="size-3.5 fill-current" /> : <X className="size-4" />}
        </button>
      )}
    </li>
  );
}

function Dock({ rows, onOpen }: { rows: NamedRow[]; onOpen: (row: NamedRow) => Promise<void> }) {
  const { buttonRef, spot, endsDrag, dragHandlers } = useDraggableSpot('cv.agentDockSpot');
  const rootRef = useRef<HTMLDivElement>(null);
  const [list, setList] = useState<React.CSSProperties | null>(null);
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
  const needsYou = rows.some((row) => row.state === 'review' || row.state === 'failed');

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
        aria-label={`Agent sessions: ${summary}`}
        title={summary}
        className="relative flex size-13 cursor-pointer items-center justify-center rounded-full border border-border bg-surface shadow-lg transition-colors select-none hover:border-accent"
      >
        <StarFace working={rows.some((row) => row.state === 'working')} />
        <span
          aria-hidden="true"
          className={`absolute -top-1 -right-1 flex h-5 min-w-5 items-center justify-center rounded-full px-1 text-xs font-semibold ${
            needsYou ? 'bg-warning text-warning-fg' : 'bg-accent text-accent-fg'
          }`}
        >
          {rows.length}
        </span>
      </button>
      {open ? (
        <div
          role="dialog"
          aria-label="Agent sessions"
          style={list}
          className="absolute flex flex-col overflow-hidden rounded-xl border border-border bg-surface shadow-xl"
        >
          <p className="shrink-0 border-b border-border px-3 py-2 text-xs text-fg-muted">
            <span className="font-semibold text-fg">Agent</span> · {summary}
          </p>
          <ul className="min-h-0 overflow-y-auto overscroll-contain p-1">
            {rows.map((row) => (
              <SessionRow
                key={`${row.ownerType}:${row.ownerId}`}
                row={row}
                onOpen={() => {
                  setList(null);
                  void onOpen(row);
                }}
              />
            ))}
          </ul>
        </div>
      ) : null}
      <span role="status" className="sr-only">{summary}</span>
    </div>
  );
}

/** Floats over every page while the agent works somewhere or has something waiting. */
export function AgentDock(): React.ReactElement | null {
  const { characterListItems, currentCharacter, openCharacter } = useCharacterContext();
  const { lorebookListItems, currentLorebook, openLorebook } = useLorebookContext();
  const { pathname } = useLocation();
  const navigate = useNavigate();
  const openingRef = useRef(false);

  const rows = useAgentRows().flatMap((row): NamedRow[] => {
    if (row.ownerType === 'lorebook') {
      const book = lorebookListItems.find(({ id }) => id === row.ownerId);
      return book ? [{ ...row, name: book.name }] : [];
    }
    const card = characterListItems.find(({ id }) => id === row.ownerId);
    return card ? [{ ...row, name: card.name, thumbnail: card.thumbnailData }] : [];
  });

  const open = async ({ ownerType, ownerId, viewed }: NamedRow) => {
    if (viewed && pathname === '/') return;
    if (openingRef.current) return;
    openingRef.current = true;
    try {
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
  if (pathname === '/ai-create' || rows.every((row) => row.viewed)) return null;
  return <Dock rows={rows} onOpen={open} />;
}
