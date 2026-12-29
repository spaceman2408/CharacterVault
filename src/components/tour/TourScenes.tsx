import { useLayoutEffect, useRef, useState } from 'react';
import {
  ArrowLeftRight, ArrowRight, Book, Bot, Check, ChevronLeft, ChevronRight, ContactRound, Copy, FileText, GitBranch,
  GitFork, History, MessageCircle, MessageSquare, Pencil, Plus, ShieldCheck, Sparkles, User, X, type LucideIcon,
} from 'lucide-react';
import { CompanionPortrait } from '../vault/CompanionCard';
import { LorebookCover } from '../vault/LorebookCover';
import { PortraitCover } from '../vault/PortraitCover';
import { AGENT_NAME } from '../../utils/agentName';
import type { TourSpot } from './TourVega';

// Covers are picked from the id, so these ids decide which drawing each one gets.
const ORRIN = 'tour-orrin-23';
const KNIGHT = 'tour-knight-7';
const QUEEN = 'tour-queen-30';
const WREN = 'tour-wren-2';
const SALTMERE = 'tour-saltmere-18';

export type TourAction = 'import' | 'create' | 'companion' | 'ai';

export interface TourCue extends TourSpot {
  line: string;
}

interface SceneProps {
  /** Sends Vega somewhere in the scene to say something about it. */
  onCue: (cue: TourCue) => void;
}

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

export function LibraryScene({ onCue }: SceneProps) {
  const items: [string, React.ReactElement, string, LucideIcon, string, string][] = [
    ['character', <Character />, 'Orrin the Grey', User, 'Character', 'A character card. It tells the AI who to play: looks, personality, first words.'],
    ['lorebook', <Lorebook />, 'Saltmere', Book, 'Lorebook', 'A lorebook holds facts about a world. The AI gets a fact when it comes up in the chat.'],
    ['persona', <Persona />, 'Wren', ContactRound, 'Persona', 'A persona is you. It tells your characters who they are talking to.'],
  ];
  return (
    <div className="tour-scene tour-fan">
      {items.map(([perch, art, name, Icon, kind, line]) => (
        <button key={name} type="button" className="tour-panel tour-vault-card" data-perch={perch} onClick={() => onCue({ perch, line })}>
          {art}
          <span><strong>{name}</strong><small><Icon />{kind}</small></span>
        </button>
      ))}
    </div>
  );
}

const FIELDS: { tab: string; text: string; line: string }[] = [
  { tab: 'Name', text: 'Orrin the Grey', line: 'What everyone calls them.' },
  { tab: 'Description', text: '', line: 'Who they are and what they look like. Most of a card lives here.' },
  { tab: 'First Message', text: 'The door opens a crack. "We\'re closed."', line: 'How a new chat opens. It sets the tone for what comes after.' },
  { tab: 'Greetings', text: 'The lantern swings up. "You again."', line: 'More first messages, for when you want a different start.' },
  { tab: 'Personality', text: 'Gruff, exact, lonely. Kinder than he lets on.', line: 'How they act, in a few words.' },
  { tab: 'Scenario', text: 'A storm has closed the harbor. Someone is at the door.', line: 'What is going on when the chat starts.' },
  { tab: 'Lorebook', text: 'Harbor, Lighthouse, Guild, Smugglers', line: 'Facts about their world. The AI gets one when it comes up in the chat.' },
];

function EditorDemo({ onCue }: SceneProps) {
  const [step, setStep] = useState<'start' | 'pending' | 'accepted'>('start');
  const [field, setField] = useState(FIELDS[1]);
  const focus = useKeptFocus(step);
  const before = 'He keeps the lighthouse and does not like visitors.';
  const after = 'He keeps the lighthouse alone, counts every ship, and greets visitors with the door half shut.';
  const move = (next: typeof step, line: string, act?: TourCue['act']) => {
    setStep(next);
    onCue({ perch: 'write', line, act });
  };
  return (
    <>
      <div className="tour-head">
        <Character small /><strong>Orrin the Grey</strong>
        <small><i className="tour-dot" />Saved</small>
        <button
          type="button"
          className="tour-chip tour-head-end"
          aria-label="Snapshots"
          onClick={() => {
            setField(FIELDS[1]);
            if (step === 'accepted') move('start', 'Rolled back! Snapshots keep older versions of a card.', 'done');
            else move(step, 'Snapshots keep older versions of a card, so you can roll back a change you regret.');
          }}
        >
          <History /><span className="tour-wide">Snapshots</span>
        </button>
      </div>
      <div className="tour-tabs" role="group" aria-label="Card fields">
        {FIELDS.map((item) => (
          <button
            key={item.tab}
            type="button"
            aria-pressed={item === field}
            onClick={() => {
              setField(item);
              onCue({ perch: 'write', line: item.line });
            }}
          >
            {item.tab}
          </button>
        ))}
      </div>
      {field.text ? <p className="tour-text tour-field">{field.text}</p> : (
        <>
          <div className="tour-toolbar" {...focus}>
            {step === 'start' && (
              <>
                <button type="button" className="tour-chip" data-tone="accent" data-nudge onClick={() => move('pending', 'Here is a new version. Accept it, or reject it and nothing changes.', 'write')}>✨ Enhance</button>
                <span className="tour-chip" data-tone="success">💬 Custom</span>
                <span className="tour-chip">More</span>
              </>
            )}
            {step === 'pending' && (
              <>
                <button type="button" className="tour-chip" data-tone="accent" onClick={() => move('accepted', 'Much better! Changed your mind? Try Snapshots, up top.', 'done')}><Check />Accept</button>
                <button type="button" className="tour-chip" onClick={() => move('start', 'Rejected. Your words stay just as they were.')}><X />Reject</button>
              </>
            )}
            {step === 'accepted' && (
              <>
                <button type="button" className="tour-chip" onClick={() => move('start', 'Select any text and AI can rewrite just that part.')}>Again</button>
                <span className="tour-chip" data-tone="success"><Check />Rewritten</span>
              </>
            )}
          </div>
          <p className="tour-text" aria-live="polite">
            Orrin the Grey is a retired wizard on the cold end of Saltmere.{' '}
            {step === 'start' ? <mark>{before}</mark> : step === 'pending' ? <ins>{after}</ins> : after}
          </p>
        </>
      )}
    </>
  );
}

const STUDIO_LINE = 'Got an idea but no card? Describe it here, or just pick a few tags.';

function StudioDemo({ onCue }: SceneProps) {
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
            <button type="button" className="tour-chip" onClick={() => { setMade(false); onCue({ perch: 'write', line: STUDIO_LINE }); }}>Again</button>
          </div>
        </>
      ) : (
        <>
          <strong>What character do you want to create?</strong>
          <p className="tour-idea">A retired wizard who runs a lighthouse and hates visitors</p>
          <div className="tour-tags">{['Fantasy', 'Grumpy', 'Mentor', 'Slow burn'].map((tag) => <span key={tag}>{tag}</span>)}</div>
          <button
            type="button"
            className="tour-chip"
            data-tone="accent"
            data-nudge
            onClick={() => { setMade(true); onCue({ perch: 'write', line: 'Ta-da! A whole card from one idea. Then make it yours in the editor.', act: 'conjure' }); }}
          >
            <Sparkles />Generate Character
          </button>
        </>
      )}
    </div>
  );
}

export function WriteScene({ onCue }: SceneProps) {
  const [studio, setStudio] = useState(false);
  const show = (next: boolean) => {
    setStudio(next);
    onCue({ perch: 'write', line: next ? STUDIO_LINE : 'This is the editor. Every part of a card has its own tab, and changes save as you type.' });
  };
  return (
    <div className="tour-scene">
      <div className="tour-write tour-rise">
        <div className="tour-switch" role="group" aria-label="Preview">
          <button type="button" aria-pressed={!studio} onClick={() => show(false)}><Pencil />Editor</button>
          <button type="button" aria-pressed={studio} onClick={() => show(true)}><Sparkles />Creation Studio</button>
        </div>
        <div className="tour-panel tour-work" data-perch="write">{studio ? <StudioDemo onCue={onCue} /> : <EditorDemo onCue={onCue} />}</div>
      </div>
    </div>
  );
}

export function AssistantsScene({ onCue }: SceneProps) {
  const [copied, setCopied] = useState(false);
  const [review, setReview] = useState<'waiting' | 'approved' | 'denied'>('waiting');
  const focus = useKeptFocus(review);
  const decide = (next: typeof review, line: string, act?: TourCue['act']) => {
    setReview(next);
    onCue({ perch: 'vega', line, act });
  };
  return (
    <div className="tour-scene tour-duo">
      <section className="tour-panel tour-assistant tour-rise" aria-label="Orion" data-perch="orion">
        <h3><MessageSquare />Orion</h3>
        <div className="tour-log">
          <span className="tour-me">How could he be grumpier?</span>
          <p className="tour-quote">Let him count the ships, and resent each one that stops.</p>
          <div className="tour-row">
            <button type="button" className="tour-chip" onClick={() => { setCopied(true); onCue({ perch: 'orion', line: 'Orion only talks. Like an idea? Copy it and put it in the card yourself.' }); }}>
              {copied ? <Check /> : <Copy />}{copied ? 'Copied' : 'Copy'}
            </button>
          </div>
        </div>
        <p className="tour-foot"><MessageCircle />Never changes your card</p>
      </section>
      <section className="tour-panel tour-assistant tour-rise" aria-label={AGENT_NAME} data-perch="vega">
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
                <button type="button" className="tour-chip" data-tone="accent" data-nudge onClick={() => decide('approved', 'Done, it is in the card! Trust me? Turn review off and I will edit without asking.', 'done')}>Approve</button>
                <button type="button" className="tour-chip" onClick={() => decide('denied', 'No problem. Your card stays as it was.')}>Deny</button>
              </>
            ) : (
              <>
                <button type="button" className="tour-chip" onClick={() => decide('waiting', 'Here is my edit again. Is it a yes?', 'wave')}>Again</button>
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

export function ChatScene({ onCue }: SceneProps) {
  const [swipe, setSwipe] = useState(0);
  const [branched, setBranched] = useState(false);
  const turn = (by: number) => {
    setSwipe((index) => (index + by + REPLIES.length) % REPLIES.length);
    onCue({ perch: 'chat', line: 'That is a swipe: another take on the same reply. The old ones stay, so flip back any time.' });
  };
  const [action, speech] = REPLIES[swipe];
  return (
    <div className="tour-scene">
      <div className="tour-panel tour-chat tour-rise" data-perch="chat">
        <div className="tour-head">
          <Character small /><strong>Orrin the Grey</strong>
          <span className="tour-head-end"><span className="tour-wide">You are</span><button type="button" className="tour-persona" onClick={() => onCue({ perch: 'chat', line: 'Wren is your persona here. Each chat can keep its own, so you can be someone else next time.' })}><Persona small />Wren</button></span>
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
                <button
                  type="button"
                  className="tour-branch"
                  aria-pressed={branched}
                  onClick={() => {
                    setBranched(!branched);
                    onCue({ perch: 'chat', line: branched ? 'And back on the first path. Nothing was lost.' : 'A branch tries a different path from here. The first one stays as it was.' });
                  }}
                >
                  <GitBranch />{branched ? 'Branch 2' : 'Branch'}
                </button>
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

const SETS_OFF: Record<string, string[]> = {
  Harbor: ['Lighthouse', 'Guild', 'Smugglers'],
  Guild: ['Smugglers'],
};

const SENDS = [
  { kind: 'Characters', Icon: User, art: <Character /> },
  { kind: 'Personas', Icon: ContactRound, art: <Persona /> },
  { kind: 'Lorebooks', Icon: Book, art: <Lorebook /> },
];

export function ConnectScene({ onCue }: SceneProps) {
  const [entry, setEntry] = useState<string | null>(null);
  const [sent, setSent] = useState(SENDS[0]);
  const lit = entry ? [entry, ...(SETS_OFF[entry] ?? [])] : ['Harbor'];
  const pick = (name: string) => {
    const others = SETS_OFF[name];
    setEntry(name);
    onCue({
      perch: 'map',
      line: others
        ? `Mention the ${name} and the AI also hears about ${new Intl.ListFormat('en').format(others.map((other) => `the ${other}`))}. That is recursion.`
        : `${name} sets nothing else off. The AI only hears about that one.`,
    });
  };
  return (
    <div className="tour-scene tour-connect">
      <section className="tour-panel tour-map tour-rise" aria-label="Lorebook" data-perch="map">
        <div className="tour-head"><Lorebook small /><strong>Saltmere</strong><span className="tour-head-end"><GitFork />Recursion map</span></div>
        <svg viewBox="0 0 400 180" role="group" aria-label="Harbor sets off Lighthouse and Guild. Guild sets off Smugglers.">
          <path d="M110 90C160 90 150 42 210 42M110 90C160 90 150 138 190 138M271 138C325 138 343 138 343 109M203 38l8 4-8 4M183 134l8 4-8 4M339 117l4-8 4 8" />
          {ENTRIES.map(([name, x, y, width]) => (
            <g
              key={name}
              role="button"
              tabIndex={0}
              aria-label={name}
              aria-pressed={entry === name}
              data-lit={lit.includes(name) || undefined}
              onClick={() => pick(name)}
              onKeyDown={(event) => {
                if (event.key !== 'Enter' && event.key !== ' ') return;
                event.preventDefault();
                pick(name);
              }}
            >
              <rect x={x} y={y} width={width} height="34" rx="10" />
              <text x={x + width / 2} y={y + 22} textAnchor="middle">{name}</text>
            </g>
          ))}
        </svg>
        <p className="tour-linked"><Character small /><Character id={KNIGHT} small /><Character id={QUEEN} small /><span>Linked to 3 characters</span></p>
      </section>
      <section className="tour-panel tour-tavern tour-rise" aria-label="Companion" data-perch="companion">
        <div className="tour-ends">
          <div><Companion />Your vault</div>
          <span className="tour-wire" aria-hidden="true">{sent.art}</span>
          <div><span className="tour-st" aria-hidden="true">ST</span>SillyTavern</div>
        </div>
        <ul>
          {SENDS.map((item) => (
            <li key={item.kind}>
              <button
                type="button"
                aria-pressed={item === sent}
                onClick={() => {
                  setSent(item);
                  onCue({ perch: 'companion', line: `${item.kind} go both ways: from your vault to SillyTavern, and back.` });
                }}
              >
                <item.Icon />{item.kind}<ArrowLeftRight />
              </button>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}

export function StartScene({ onAction, onCue }: SceneProps & { onAction: (action: TourAction) => void }) {
  const choices: [TourAction, React.ReactElement, string, string, string][] = [
    ['import', <Character id={KNIGHT} />, 'Import a card', 'PNG or JSON', 'Already have cards? Bring them in, one or many.'],
    ['create', <span className="tour-blank"><i><Plus /></i></span>, 'Create one', 'Start with a blank card', 'A fresh start! I can help you fill it in.'],
    ['companion', <Companion />, 'Connect SillyTavern', 'Pair the Companion', 'Coming from SillyTavern? Your cards, personas and lorebooks can come along.'],
  ];
  return (
    <div className="tour-scene tour-start">
      {choices.map(([action, art, title, detail, line]) => (
        <button
          key={action}
          type="button"
          className="tour-panel tour-choice tour-rise"
          data-perch={action}
          onPointerEnter={() => onCue({ perch: action, line })}
          onFocus={() => onCue({ perch: action, line })}
          onClick={() => onAction(action)}
        >
          {art}
          <span><strong>{title}<ArrowRight /></strong><small>{detail}</small></span>
        </button>
      ))}
    </div>
  );
}
