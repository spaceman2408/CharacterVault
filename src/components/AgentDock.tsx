import { useEffect, useRef, useState, type ReactNode } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { Square, Trash2, X } from 'lucide-react';
import { matchPath, useLocation } from 'react-router-dom';
import {
  discardPersonaDraft,
  dismissEndedRun,
  stopAgentRun,
  useAgentRows,
  type AgentRow,
} from '../agent';
import { useCharacterContext, useLorebookContext } from '../context';
import { DEFAULT_SETTINGS } from '../db/characterTypes';
import { useAskForNewCard, useOpenVaultItem } from '../hooks/useOpenVaultItem';
import { usePersonaThumbnails } from '../hooks/usePersonaThumbnails';
import { useDraggableSpot } from '../hooks/useDraggableSpot';
import { sayItemDeleted } from '../services/agentReviewStore';
import { readPersonaVault } from '../services/chat/personaVault';
import { applyModelBinding } from '../services/resolveOperationConfig';
import { loreTitle, markChatLookSeen, useChatLook, type ChatLook } from '../utils/chatLook';
import { setMascotShown, useMascotShown } from '../utils/mascotShown';
import { CharacterSettingsPanel } from './settings/CharacterSettingsPanel';
import { ConfirmDialog } from './ui/ConfirmDialog';
import { LorebookCover } from './vault/LorebookCover';
import { PortraitCover } from './vault/PortraitCover';
import { Vega } from './vega/Vega';
import { useVegaAction, type VegaAction, type VegaMood } from './vega/useVegaAction';
import { HideVega, VegaAsk, type AskTarget } from './vega/VegaAsk';
import { VegaLore } from './vega/VegaLore';
import { BusyLine, VegaBubble, type BubbleLook } from './vega/VegaBubble';
import { useVegaLanding } from './vega/flight';
import { markVegaMet, vegaGreeting } from './vega/greetings';
import { AGENT_NAME } from '../utils/agentName';
import { labeledName } from '../utils/vaultLabel';

const LIST_TITLE = "Here's what I've got";
const NOTHING = 'Nothing running';
/** As long as the slowest way out in `vega.css`. */
const LEAVE_MS = 1150;
const ASK_FADE_MS = 5000;
const NEWS_FADE_MS = 8000;
const TICKLE_FADE_MS = 3000;
const GOODBYE = 'Bring me back anytime in Settings → Vega.';
const GOODBYE_MS = 5000;
/** Time to cross the gap between him and his bubble. */
const HOVER_LEAVE_MS = 250;
const TICKLE_CLICKS = 3;
/** Another click within this time belongs to the same burst, so he waits this long before he does anything. */
const CLICK_BUFFER_MS = 300;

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

type Note =
  | { kind: 'ask'; line: string; focus: boolean }
  | { kind: 'lore' | 'setup' | 'list' | 'tickle' | 'landed' | 'busy' | 'dream' | 'bye' }
  | { kind: 'news'; row: NamedRow };

// What he acts out while busy runs on a timer, so the label must not claim it is what the run is doing.
const BUSY: Note = { kind: 'busy' };
const AMBIENT: Partial<Record<VegaAction, Note>> = { read: BUSY, write: BUSY, conjure: BUSY, doze: { kind: 'dream' } };

const NEWS: Partial<Record<AgentRow['state'], { look: BubbleLook; say: (name: string) => string }>> = {
  finished: { look: 'done', say: (name) => `Done with ${name}!` },
  review: { look: 'warn', say: () => 'I have changes for you to check.' },
  failed: { look: 'sad', say: (name) => `I got cut off on ${name}.` },
};

const rowKey = ({ ownerType, ownerId }: AgentRow) => `${ownerType}:${ownerId}`;

/** Still waiting on the user to do something with it, so nothing else may replace it. */
const isOpenNote = (note: Note | null) => note?.kind === 'ask' || note?.kind === 'setup' || note?.kind === 'list';

/** Keeps the last value a moment longer, so it can be seen leaving. */
function useLinger<T>(value: T | null): { shown: T | null; leaving: boolean } {
  const [last, setLast] = useState(value);
  if (value !== null && value !== last) setLast(value);
  useEffect(() => {
    if (value !== null || last === null) return;
    const timer = setTimeout(() => setLast(null), LEAVE_MS);
    return () => clearTimeout(timer);
  }, [last, value]);
  return { shown: value ?? last, leaving: value === null };
}

/** The `h-16` header with the staging banner above it. He sits behind them, so he must not end up there. */
const HEADER_HEIGHT = 108;

interface DockProps {
  rows: NamedRow[];
  onOpen: (row: NamedRow) => Promise<void>;
  /** The item on screen. */
  here: AskTarget | null;
  /** In a roleplay chat he only speaks up when he needs the user. */
  quiet: boolean;
  needsModel: boolean;
  /** Null makes a new card. Resolves false when it could not be sent. */
  onAsk: (target: AskTarget | null, message: string) => Promise<boolean>;
  onOpenEntry: (look: ChatLook, key: string) => void;
  /** Switched off, but still here to say goodbye. */
  parting: boolean;
  onHide: () => void;
  onGone: () => void;
}

function Dock({ rows, onOpen, here, quiet, needsModel, onAsk, onOpenEntry, parting, onHide, onGone }: DockProps) {
  const { buttonRef, spot, dragging, endsDrag, dragHandlers } = useDraggableSpot('cv.agentDockSpot', HEADER_HEIGHT);
  const rootRef = useRef<HTMLDivElement>(null);
  const burstRef = useRef<{ clicks: number; timer?: ReturnType<typeof setTimeout> }>({ clicks: 0 });
  const [note, setNote] = useState<Note | null>(null);
  const [draft, setDraft] = useState('');
  const [picked, setPicked] = useState<AskTarget | null>(null);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [discarding, setDiscarding] = useState<NamedRow | null>(null);
  const [pokes, setPokes] = useState(0);
  const mood = moodOf(rows);
  const flying = useVegaLanding(rootRef, () => {
    markVegaMet();
    setNote((current) => current ?? { kind: 'landed' });
  });
  const open = isOpenNote(note);
  const close = () => setNote(null);
  const { look, news, notices, replying, replies } = useChatLook();
  const showsLore = !!look && !dragging && (note?.kind === 'lore' || note?.kind === 'ask' || note?.kind === 'list');
  if (note?.kind === 'lore' && !showsLore) setNote(null);
  const action = useVegaAction(mood, dragging || flying, pokes, { notices, showing: showsLore, replying, replies, tickled: note?.kind === 'tickle' });
  useEffect(() => {
    if (showsLore) markChatLookSeen();
  }, [look, showsLore]);

  const hoverTimerRef = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => {
    const burst = burstRef.current;
    return () => {
      clearTimeout(hoverTimerRef.current);
      clearTimeout(burst.timer);
    };
  }, []);
  const hover = (event: React.PointerEvent) => {
    clearTimeout(hoverTimerRef.current);
    if (event.pointerType === 'mouse' && event.buttons === 0 && look && !note && !flying && !parting) setNote({ kind: 'lore' });
  };
  const unhover = () => {
    clearTimeout(hoverTimerRef.current);
    hoverTimerRef.current = setTimeout(() => setNote((current) => (current?.kind === 'lore' ? null : current)), HOVER_LEAVE_MS);
  };

  const states = rows.map((row) => `${rowKey(row)}=${row.state}`).join(' ');
  const [seen, setSeen] = useState({ states, rows });
  if (seen.states !== states) {
    setSeen({ states, rows });
    const news = rows.find((row) => {
      const before = seen.rows.find((other) => rowKey(other) === rowKey(row))?.state;
      const isNews = before === 'working' || (before === 'finished' && row.state === 'review');
      return isNews && !row.viewed && NEWS[row.state] && (!quiet || row.state === 'review');
    });
    if (news && !open) setNote({ kind: 'news', row: news });
    else if (note?.kind === 'list' && rows.length === 0) setNote(null);
  }

  const { shown, leaving } = useLinger(note ?? (quiet || parting ? null : AMBIENT[action] ?? null));

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (event: PointerEvent) => {
      if (!rootRef.current?.contains(event.target as Node)) setNote(null);
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      event.preventDefault();
      event.stopPropagation();
      setNote(null);
      buttonRef.current?.focus();
    };
    document.addEventListener('pointerdown', onPointerDown, true);
    document.addEventListener('keydown', onKeyDown, true);
    return () => {
      document.removeEventListener('pointerdown', onPointerDown, true);
      document.removeEventListener('keydown', onKeyDown, true);
    };
  }, [buttonRef, open]);

  const saysBye = note?.kind === 'bye';
  // Not the bubble's own timer: the pointer is still over it after the click on Hide, which would hold it open.
  useEffect(() => {
    if (!saysBye) return;
    const timer = setTimeout(() => setNote(null), GOODBYE_MS);
    return () => clearTimeout(timer);
  }, [saysBye]);

  const goneRef = useRef(onGone);
  useEffect(() => { goneRef.current = onGone; });
  const exits = parting && !note;
  useEffect(() => {
    if (!exits) return;
    const timer = setTimeout(() => goneRef.current(), LEAVE_MS);
    return () => clearTimeout(timer);
  }, [exits]);

  const hide = () => {
    clearTimeout(burstRef.current.timer);
    setNote({ kind: 'bye' });
    onHide();
  };

  const click = (event: React.MouseEvent) => {
    if (endsDrag() || parting) return;
    // On a touch screen focus would bring up the keyboard.
    const byMouse = (event.nativeEvent as PointerEvent).pointerType === 'mouse';
    const byKeyboard = event.detail === 0;
    const toggle = () => {
      burstRef.current.clicks = 0;
      if (open) {
        close();
        return;
      }
      setPokes((count) => count + 1);
      if (rows.length > 0) {
        setNote({ kind: 'list' });
      } else if (needsModel) {
        setNote({ kind: 'setup' });
      } else {
        setNote({ kind: 'ask', line: vegaGreeting({ name: here?.name, woken: action === 'doze' || action === 'stretch', turn: pokes }), focus: byKeyboard || byMouse });
        markVegaMet();
      }
    };
    const burst = burstRef.current;
    clearTimeout(burst.timer);
    burst.clicks += 1;
    if (byKeyboard) {
      toggle();
    } else if (burst.clicks >= TICKLE_CLICKS) {
      setPokes((count) => count + 1);
      setNote({ kind: 'tickle' });
      burst.timer = setTimeout(() => { burst.clicks = 0; }, CLICK_BUFFER_MS);
    } else {
      burst.timer = setTimeout(toggle, CLICK_BUFFER_MS);
    }
  };

  const send = async () => {
    close();
    if (await onAsk(here ?? picked, draft.trim())) {
      setDraft('');
      setPicked(null);
    }
  };

  const openEntry = (key: string) => {
    close();
    if (look) onOpenEntry(look, key);
  };
  const lore = look && <VegaLore look={look} onOpen={openEntry} />;

  const summary = [...STATES
    .map((state) => ({ state, total: rows.filter((row) => row.state === state).length }))
    .filter(({ total }) => total > 0)
    .map(({ state, total }) => `${total} ${STATE[state].count}`), ...(news > 0 ? [`${news} new in this chat`] : [])]
    .join(' · ');

  const ask = {
    text: draft,
    onText: setDraft,
    target: here ?? picked,
    onTarget: here ? undefined : setPicked,
    onSend: () => void send(),
  };

  const bubble = (current: Note): ReactNode => {
    const common = { mascotRef: buttonRef, leaving, onClose: close };
    switch (current.kind) {
      case 'lore':
        return look && <VegaBubble key="main" {...common} look="talk" label={loreTitle(look)} title={loreTitle(look)}>{lore}</VegaBubble>;
      case 'busy':
        return <VegaBubble key="busy" {...common} look="busy" title={<BusyLine>{STATE.working.label}</BusyLine>} />;
      case 'dream':
        return <VegaBubble key="dream" {...common} look="dream" title="z z z" />;
      case 'tickle':
        return <VegaBubble key="tickle" {...common} look="talk" fadeMs={TICKLE_FADE_MS} title="Hey! That tickles." />;
      case 'bye':
        return <VegaBubble key="bye" {...common} look="talk" title={GOODBYE} />;
      case 'landed':
        return <VegaBubble key="landed" {...common} look="talk" fadeMs={NEWS_FADE_MS} title="I'll be right here if you need a hand." />;
      case 'news': {
        const { look, say } = NEWS[current.row.state]!;
        return (
          <VegaBubble
            key={`news ${rowKey(current.row)} ${current.row.state}`}
            {...common}
            look={look}
            fadeMs={NEWS_FADE_MS}
            title={(
              <button type="button" className="line-clamp-3 text-left hover:underline" onClick={() => { close(); void onOpen(current.row); }}>
                {say(current.row.name)}
              </button>
            )}
          />
        );
      }
      case 'setup':
        return (
          <VegaBubble key="setup" {...common} look="talk" label={AGENT_NAME} fadeMs={ASK_FADE_MS} title="I need an AI model first.">
            <div className="mt-2 flex shrink-0 items-center gap-2">
              <button
                type="button"
                onClick={() => { close(); setSettingsOpen(true); }}
                className="rounded-full bg-accent px-3.5 py-1.5 font-semibold text-accent-fg hover:opacity-90"
              >
                Set one up
              </button>
              <HideVega onHide={hide} className="-mr-1 ml-auto" />
            </div>
          </VegaBubble>
        );
      case 'ask':
        return (
          <VegaBubble
            key="main"
            {...common}
            look="talk"
            label={AGENT_NAME}
            fadeMs={draft.trim() || look ? undefined : ASK_FADE_MS}
            title={<p className="line-clamp-3">{look ? loreTitle(look) : current.line}</p>}
          >
            {lore}
            <VegaAsk {...ask} focusOnOpen={current.focus} onHide={hide} />
          </VegaBubble>
        );
      case 'list':
        return (
          <VegaBubble key="main" {...common} look="talk" label={`${AGENT_NAME} sessions`} title={look ? loreTitle(look) : LIST_TITLE}>
            {lore}
            {look && <p className="mt-2 font-medium">{LIST_TITLE}</p>}
            <ul className="-mx-2 mt-1 max-h-[45dvh] min-h-0 overflow-y-auto overscroll-contain">
              {rows.map((row) => (
                <SessionRow
                  key={rowKey(row)}
                  row={row}
                  onOpen={() => {
                    close();
                    void onOpen(row);
                  }}
                  onDiscard={() => {
                    close();
                    setDiscarding(row);
                  }}
                />
              ))}
            </ul>
            {!needsModel && <VegaAsk {...ask} focusOnOpen={false} />}
          </VegaBubble>
        );
    }
  };

  return (
    <>
      <div
        ref={rootRef}
        onPointerEnter={hover}
        onPointerLeave={unhover}
        className={`vega-dock fixed ${note?.kind === 'ask' || note?.kind === 'list' ? '' : 'kb-open:hidden'} ${flying ? 'z-120' : open ? 'z-50' : 'z-20'} ${spot ? '' : 'bottom-20 left-4'}`}
        style={spot ?? undefined}
      >
        <button
          ref={buttonRef}
          type="button"
          onClick={click}
          {...dragHandlers}
          style={{ touchAction: 'none' }}
          aria-expanded={open}
          aria-label={`${AGENT_NAME} sessions: ${summary || NOTHING}`}
          title={look ? undefined : summary || undefined}
          className={`relative block size-16 rounded-2xl select-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent ${
            dragging ? 'cursor-grabbing' : 'cursor-pointer'
          }`}
        >
          {/* Not on the button, whose own transition in index.css would win. */}
          <span className={`block size-full transition duration-500 ease-in ${exits ? 'opacity-0 motion-safe:scale-0' : ''}`}>
            <Vega action={saysBye ? 'wave' : action} />
          </span>
          {rows.length > 0 || news > 0 ? (
            <span
              aria-hidden="true"
              className={`absolute top-0 -right-1 flex h-5 min-w-5 items-center justify-center rounded-full px-1 text-xs font-semibold ring-2 ring-bg ${BADGE[mood]}`}
            >
              {rows.length || news}
            </span>
          ) : null}
        </button>
        {shown && bubble(shown)}
        <span role="status" className="sr-only">{saysBye ? GOODBYE : summary}</span>
      </div>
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
      {settingsOpen && <CharacterSettingsPanel isOpen initialTab="ai" onClose={() => setSettingsOpen(false)} />}
    </>
  );
}

/** The mascot in the corner, who keeps the list of agent sessions. */
export function AgentDock(): React.ReactElement | null {
  const { characterListItems, currentCharacter, settings } = useCharacterContext();
  const { lorebookListItems, currentLorebook } = useLorebookContext();
  const { pathname } = useLocation();
  const openItem = useOpenVaultItem();
  const askForNewCard = useAskForNewCard();
  const shown = useMascotShown();
  const [farewell, setFarewell] = useState(false);
  const parting = farewell && !shown;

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
    return card ? [{ ...row, name: labeledName(card), thumbnail: card.thumbnailData }] : [];
  });

  const open = async ({ ownerType, ownerId, viewed }: NamedRow) => {
    if (viewed && pathname === '/' && ownerType !== 'persona') return;
    await openItem(ownerType, ownerId, {
      showAgent: true,
      onMissing: () => {
        dismissEndedRun(ownerType, ownerId);
        sayItemDeleted(ownerType);
      },
    });
  };

  // Leaving the studio would throw away a character that is not saved yet.
  if (pathname === '/ai-create' || (!shown && !parting && rows.every((row) => row.viewed))) return null;

  const chatCharacterId = matchPath('/chat/:characterId/*', pathname)?.params.characterId;
  const chatCharacter = characterListItems.find(({ id }) => id === chatCharacterId);
  const card = chatCharacter ?? (pathname === '/' && currentCharacter);
  const here: AskTarget | null = pathname === '/' && currentLorebook
    ? { type: 'lorebook', id: currentLorebook.id, name: currentLorebook.name }
    : card ? { type: 'character', id: card.id, name: card.name } : null;

  return (
    <Dock
      rows={rows}
      onOpen={open}
      here={here}
      quiet={chatCharacterId !== undefined}
      needsModel={!!settings && !applyModelBinding(settings.ai ?? DEFAULT_SETTINGS.ai, settings.agentModel).modelId?.trim()}
      onAsk={(target, message) => (target
        ? openItem(target.type, target.id, { showAgent: true, message, onMissing: () => sayItemDeleted(target.type) })
        : askForNewCard(message))}
      onOpenEntry={({ characterId }, key) => {
        const split = key.lastIndexOf(':');
        const source = key.slice(0, split);
        const inCard = source === 'card';
        const type = inCard ? 'character' : 'lorebook';
        void openItem(type, inCard ? characterId : source, {
          entryId: Number(key.slice(split + 1)),
          fromChat: characterId,
          onMissing: () => sayItemDeleted(type),
        });
      }}
      parting={parting}
      onHide={() => {
        setFarewell(true);
        setMascotShown(false);
      }}
      onGone={() => setFarewell(false)}
    />
  );
}
