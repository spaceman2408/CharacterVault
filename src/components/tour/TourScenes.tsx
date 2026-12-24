import { useLayoutEffect, useRef, useState } from 'react';
import {
  ArrowLeftRight, ArrowRight, Book, Bot, Check, ChevronLeft, ChevronRight, ContactRound, Copy, FileText, GitBranch,
  GitFork, History, MessageCircle, MessageSquare, Pencil, Plus, ShieldCheck, Sparkles, User, X, type LucideIcon,
} from 'lucide-react';
import { CompanionPortrait } from '../vault/CompanionCard';
import { LorebookCover } from '../vault/LorebookCover';
import { PortraitCover } from '../vault/PortraitCover';
import { AGENT_NAME } from '../../utils/agentName';

// Covers are picked from the id, so these ids decide which drawing each one gets.
const ORRIN = 'tour-orrin-23';
const KNIGHT = 'tour-knight-7';
const QUEEN = 'tour-queen-30';
const WREN = 'tour-wren-2';
const SALTMERE = 'tour-saltmere-18';

export type TourAction = 'import' | 'create' | 'companion' | 'ai';

function Character({ id = ORRIN, small = false }: { id?: string; small?: boolean }) {
  return <span className="tour-art"><PortraitCover id={id} kind="character" small={small} /></span>;
}

function Persona({ small = false }: { small?: boolean }) {
  return <span className="tour-art"><PortraitCover id={WREN} kind="persona" small={small} /></span>;
}

function Lorebook({ small = false }: { small?: boolean }) {
  return <span className="tour-art"><LorebookCover id={SALTMERE} small={small} /></span>;
}

function Companion() {
  return <span className="tour-art"><CompanionPortrait /></span>;
}

/** The demos swap their buttons as you use them; without this, keyboard focus would fall out of the dialog. */
function useKeptFocus(state: unknown) {
  const ref = useRef<HTMLDivElement>(null);
  const hadFocus = useRef(false);
  useLayoutEffect(() => {
    if (hadFocus.current && !ref.current?.contains(document.activeElement)) {
      ref.current?.querySelector('button')?.focus({ preventScroll: true });
    }
  }, [state]);
  return {
    ref,
    onFocus: () => { hadFocus.current = true; },
    onBlur: (event: React.FocusEvent) => { if (event.relatedTarget) hadFocus.current = false; },
  };
}

export function LibraryScene() {
  const items: [React.ReactElement, string, LucideIcon, string][] = [
    [<Character />, 'Orrin the Grey', User, 'Character'],
    [<Lorebook />, 'Saltmere', Book, 'Lorebook'],
    [<Persona />, 'Wren', ContactRound, 'Persona'],
  ];
  return (
    <div className="tour-scene tour-fan">
      {items.map(([art, name, Icon, kind]) => (
        <div key={name} className="tour-panel tour-vault-card">
          {art}
          <div><strong>{name}</strong><small><Icon />{kind}</small></div>
        </div>
      ))}
    </div>
  );
}

function EditorDemo() {
  const [step, setStep] = useState<'start' | 'pending' | 'accepted'>('start');
  const focus = useKeptFocus(step);
  const before = 'He keeps the lighthouse and does not like visitors.';
  const after = 'He keeps the lighthouse alone, counts every ship, and greets visitors with the door half shut.';
  return (
    <>
      <div className="tour-head">
        <Character small /><strong>Orrin the Grey</strong>
        <small><i className="tour-dot" />Saved</small>
        <span className="tour-head-end"><History /><span className="tour-wide">Snapshots</span></span>
      </div>
      <div className="tour-tabs" aria-hidden="true">
        {['Name', 'Description', 'First Message', 'Greetings', 'Personality', 'Scenario', 'Lorebook'].map((tab) => (
          <span key={tab} data-on={tab === 'Description' || undefined}>{tab}</span>
        ))}
      </div>
      <div className="tour-toolbar" {...focus}>
        {step === 'start' && (
          <>
            <button type="button" className="tour-chip" data-tone="accent" data-nudge onClick={() => setStep('pending')}>✨ Enhance</button>
            <span className="tour-chip" data-tone="success">💬 Custom</span>
            <span className="tour-chip">More</span>
          </>
        )}
        {step === 'pending' && (
          <>
            <button type="button" className="tour-chip" data-tone="accent" onClick={() => setStep('accepted')}><Check />Accept</button>
            <button type="button" className="tour-chip" onClick={() => setStep('start')}><X />Reject</button>
          </>
        )}
        {step === 'accepted' && (
          <>
            <button type="button" className="tour-chip" onClick={() => setStep('start')}>Again</button>
            <span className="tour-chip" data-tone="success"><Check />Rewritten</span>
          </>
        )}
      </div>
      <p className="tour-text" aria-live="polite">
        Orrin the Grey is a retired wizard on the cold end of Saltmere.{' '}
        {step === 'start' ? <mark>{before}</mark> : step === 'pending' ? <ins>{after}</ins> : after}
      </p>
    </>
  );
}

function StudioDemo() {
  const [made, setMade] = useState(false);
  const focus = useKeptFocus(made);
  return (
    <div className={made ? 'tour-made' : 'tour-studio'} {...focus}>
      {made ? (
        <>
          <Character />
          <div>
            <strong>Orrin the Grey</strong>
            <ul>
              {['Description', 'First message', 'Greetings', 'Lorebook'].map((field) => <li key={field}><Check />{field}</li>)}
            </ul>
            <button type="button" className="tour-chip" onClick={() => setMade(false)}>Again</button>
          </div>
        </>
      ) : (
        <>
          <strong>What character do you want to create?</strong>
          <p className="tour-idea">A retired wizard who runs a lighthouse and hates visitors</p>
          <div className="tour-tags">{['Fantasy', 'Grumpy', 'Mentor', 'Slow burn'].map((tag) => <span key={tag}>{tag}</span>)}</div>
          <button type="button" className="tour-chip" data-tone="accent" data-nudge onClick={() => setMade(true)}><Sparkles />Generate Character</button>
        </>
      )}
    </div>
  );
}

export function WriteScene() {
  const [studio, setStudio] = useState(false);
  return (
    <div className="tour-scene">
      <div className="tour-write tour-rise">
        <div className="tour-switch" role="group" aria-label="Preview">
          <button type="button" aria-pressed={!studio} onClick={() => setStudio(false)}><Pencil />Editor</button>
          <button type="button" aria-pressed={studio} onClick={() => setStudio(true)}><Sparkles />Creation Studio</button>
        </div>
        <div className="tour-panel tour-work">{studio ? <StudioDemo /> : <EditorDemo />}</div>
      </div>
    </div>
  );
}

export function AssistantsScene() {
  const [copied, setCopied] = useState(false);
  const [review, setReview] = useState<'waiting' | 'approved' | 'denied'>('waiting');
  const focus = useKeptFocus(review);
  return (
    <div className="tour-scene tour-duo">
      <section className="tour-panel tour-assistant tour-rise" aria-label="Orion">
        <h3><MessageSquare />Orion</h3>
        <div className="tour-log">
          <span className="tour-me">How could he be grumpier?</span>
          <p className="tour-quote">Let him count the ships, and resent each one that stops.</p>
          <div className="tour-row">
            <button type="button" className="tour-chip" onClick={() => setCopied(true)}>
              {copied ? <Check /> : <Copy />}{copied ? 'Copied' : 'Copy'}
            </button>
          </div>
        </div>
        <p className="tour-foot"><MessageCircle />Never changes your card</p>
      </section>
      <section className="tour-panel tour-assistant tour-rise" aria-label={AGENT_NAME}>
        <h3><Bot />{AGENT_NAME}</h3>
        <div className="tour-log">
          <span className="tour-me">Make him grumpier.</span>
          <div className="tour-edit" data-denied={review === 'denied' || undefined}>
            <span><FileText />Personality</span>
            <p>Resents every ship that stops.</p>
          </div>
          <div className="tour-row" {...focus}>
            {review === 'waiting' ? (
              <>
                <button type="button" className="tour-chip" data-tone="accent" data-nudge onClick={() => setReview('approved')}>Approve</button>
                <button type="button" className="tour-chip" onClick={() => setReview('denied')}>Deny</button>
              </>
            ) : (
              <>
                <button type="button" className="tour-chip" onClick={() => setReview('waiting')}>Again</button>
                <span className="tour-chip" role="status" data-tone={review === 'approved' ? 'success' : undefined}>
                  {review === 'approved' ? <><Check />Approved</> : <><X />Denied</>}
                </span>
              </>
            )}
          </div>
        </div>
        <p className="tour-foot" data-safe><ShieldCheck />Edits your card. Review is optional.</p>
      </section>
    </div>
  );
}

const REPLIES: [string, string][] = [
  ['He squints at your boots.', '"Mud. On the stairs. Every single one of you."'],
  ['He lifts the lantern higher.', '"You rowed here? In that? Sit. Before you fall."'],
  ['He does not move from the door.', '"The light is not a hotel, Wren."'],
];

export function ChatScene() {
  const [swipe, setSwipe] = useState(0);
  const turn = (by: number) => setSwipe((index) => (index + by + REPLIES.length) % REPLIES.length);
  const [action, speech] = REPLIES[swipe];
  return (
    <div className="tour-scene">
      <div className="tour-panel tour-chat tour-rise">
        <div className="tour-head">
          <Character small /><strong>Orrin the Grey</strong>
          <span className="tour-head-end"><span className="tour-wide">You are</span><span className="tour-persona"><Persona small />Wren</span></span>
        </div>
        <div className="tour-messages">
          <div className="tour-message"><Character small /><p><em>The door opens a crack.</em> <q>"We're closed."</q></p></div>
          <div className="tour-message" data-user><Persona small /><p>It's a lighthouse. <em>I hold up the oar.</em></p></div>
          <div className="tour-message">
            <Character small />
            <div>
              <p aria-live="polite"><em>{action}</em> <q>{speech}</q></p>
              <div className="tour-swipe">
                <button type="button" aria-label="Previous reply" onClick={() => turn(-1)}><ChevronLeft /></button>
                <span>{swipe + 1} / {REPLIES.length}</span>
                <button type="button" aria-label="Next reply" data-nudge onClick={() => turn(1)}><ChevronRight /></button>
                <span className="tour-branch"><GitBranch />Branch</span>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

const ENTRIES: [string, number, number, number][] = [
  ['Harbor', 28, 73, 84],
  ['Lighthouse', 211, 25, 102],
  ['Guild', 191, 121, 80],
  ['Smugglers', 294, 73, 98],
];

export function ConnectScene() {
  return (
    <div className="tour-scene tour-connect">
      <section className="tour-panel tour-map tour-rise" aria-label="Lorebook">
        <div className="tour-head"><Lorebook small /><strong>Saltmere</strong><span className="tour-head-end"><GitFork />Recursion map</span></div>
        <svg viewBox="0 0 400 180" role="img" aria-label="Harbor sets off Lighthouse and Guild. Guild sets off Smugglers.">
          <path d="M110 90C160 90 150 42 210 42M110 90C160 90 150 138 190 138M271 138C325 138 343 138 343 109M203 38l8 4-8 4M183 134l8 4-8 4M339 117l4-8 4 8" />
          {ENTRIES.map(([name, x, y, width]) => (
            <g key={name}>
              <rect x={x} y={y} width={width} height="34" rx="10" />
              <text x={x + width / 2} y={y + 22} textAnchor="middle">{name}</text>
            </g>
          ))}
        </svg>
        <p className="tour-linked"><Character small /><Character id={KNIGHT} small /><Character id={QUEEN} small /><span>Linked to 3 characters</span></p>
      </section>
      <section className="tour-panel tour-tavern tour-rise" aria-label="Companion">
        <div className="tour-ends">
          <div><Companion />Your vault</div>
          <span className="tour-wire" aria-hidden="true"><Character /></span>
          <div><span className="tour-st" aria-hidden="true">ST</span>SillyTavern</div>
        </div>
        <ul>
          {([[User, 'Characters'], [ContactRound, 'Personas'], [Book, 'Lorebooks']] as const).map(([Icon, label]) => (
            <li key={label}><Icon />{label}<ArrowLeftRight /></li>
          ))}
        </ul>
      </section>
    </div>
  );
}

export function StartScene({ onAction }: { onAction: (action: TourAction) => void }) {
  const choices: [TourAction, React.ReactElement, string, string][] = [
    ['import', <Character id={KNIGHT} />, 'Import a card', 'PNG or JSON'],
    ['create', <span className="tour-blank"><i><Plus /></i></span>, 'Create one', 'Start with a blank card'],
    ['companion', <Companion />, 'Connect SillyTavern', 'Pair the Companion'],
  ];
  return (
    <div className="tour-scene tour-start">
      {choices.map(([action, art, title, detail]) => (
        <button key={action} type="button" className="tour-panel tour-choice tour-rise" onClick={() => onAction(action)}>
          {art}
          <span><strong>{title}<ArrowRight /></strong><small>{detail}</small></span>
        </button>
      ))}
    </div>
  );
}
