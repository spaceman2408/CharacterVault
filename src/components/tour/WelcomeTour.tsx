import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { ChevronLeft, ChevronRight, X } from 'lucide-react';
import { useModalSheet } from '../settings/hooks/useModalSheet';
import { AssistantsScene, ChatScene, ConnectScene, LibraryScene, StartScene, WriteScene, type TourAction, type TourCue } from './TourScenes';
import { TourVega, type TourSpot } from './TourVega';
import './welcome-tour.css';
import { landVega } from '../vega/flight';
import { AGENT_NAME } from '../../utils/agentName';

interface TourPage {
  title: string;
  /** What Vega says until something in the scene is clicked. */
  text: React.ReactNode;
  spot: TourSpot;
  note?: React.ReactNode;
  scene: React.ReactElement;
  /** Night sky from top to ground. */
  sky: [string, string, string];
  /** Where the moon sits, in percent. It crosses the sky as the tour goes on. */
  moon: [number, number];
}

// Kept out of the component: a new object would send him off again.
const SPOTS = {
  library: { perch: 'ground', act: 'wave' },
  write: { perch: 'write' },
  assistants: { perch: 'vega', act: 'wave' },
  chat: { perch: 'chat' },
  connect: { perch: 'map' },
  start: { perch: 'ground', act: 'done' },
} satisfies Record<string, TourSpot>;

const STARS = [[130, 40], [230, 22], [330, 60], [560, 44], [660, 26], [760, 70], [860, 40], [30, 220], [875, 250], [300, 200], [600, 190], [180, 300], [720, 310]];

/** Closing with an action means the caller takes the user there. */
export function WelcomeTour({ onClose }: { onClose: (action?: TourAction) => void }): React.ReactElement {
  const [{ index, cue }, setView] = useState<{ index: number; cue: TourCue | null }>({ index: 0, cue: null });
  const setIndex = (next: number) => setView({ index: next, cue: null });
  const onCue = (next: TourCue) => setView({ index, cue: next });
  const vegaRef = useRef<HTMLButtonElement>(null);
  const dialogRef = useRef<HTMLDivElement>(null);
  const titleRef = useRef<HTMLHeadingElement>(null);
  const bodyRef = useRef<HTMLDivElement>(null);

  const leave = (action?: TourAction) => {
    const from = vegaRef.current?.getBoundingClientRect();
    onClose(action);
    if (from) landVega(from);
  };

  const pages: TourPage[] = [
    {
      title: 'Welcome to your vault', spot: SPOTS.library,
      text: <>Hi, I'm {AGENT_NAME}! Your characters, lorebooks and personas live here, in this browser. No account. Use <b>Backup</b> to keep a copy. Pick a card and I'll tell you what it is.</>,
      scene: <LibraryScene onCue={onCue} />, sky: ['#1b1747', '#6d4bd1', '#271c5c'], moon: [10, 70],
    },
    {
      title: 'Write it yourself, or start from an idea', spot: SPOTS.write,
      text: <>Every change saves as you type. Select any text and AI can rewrite it: try <b>Enhance</b>. Look through the tabs too, or see how <b>Creation Studio</b> makes a card from an idea.</>,
      scene: <WriteScene onCue={onCue} />, sky: ['#06283a', '#1f8a8a', '#0a3a40'], moon: [24, 36],
    },
    {
      title: `Orion talks. ${AGENT_NAME} edits.`, spot: SPOTS.assistants,
      text: <>Orion helps you brainstorm and draft. I'm the one who does the work: I edit characters, lorebooks and personas for you. Go on, <b>approve</b> my edit.</>,
      scene: <AssistantsScene onCue={onCue} />, sky: ['#2e1026', '#d0563f', '#471a2e'], moon: [50, 20],
    },
    {
      title: 'Then go talk to them', spot: SPOTS.chat,
      text: <><b>Chat</b> is the roleplay itself. Swipe for another reply, or branch to try a different path. Your <b>persona</b> is who you are: here, that's Wren.</>,
      scene: <ChatScene onCue={onCue} />, sky: ['#0a1836', '#2f6fc4', '#122a52'], moon: [70, 18],
    },
    {
      title: 'Shared worlds, and SillyTavern', spot: SPOTS.connect,
      text: <>Link one lorebook to many characters. Pick an entry on the map to see what it sets off. The <b>Companion</b> moves your things to and from SillyTavern.</>,
      scene: <ConnectScene onCue={onCue} />, sky: ['#0d2a20', '#5c9b5a', '#163d2b'], moon: [84, 30],
    },
    {
      title: 'Where do you want to start?', spot: SPOTS.start,
      text: "That's the tour! Pick one, and I'll meet you in the vault.",
      note: <>AI features and Chat need a provider first. <button type="button" className="tour-link" onClick={() => leave('ai')}>Set up AI</button></>,
      scene: <StartScene onAction={leave} onCue={onCue} />, sky: ['#35123f', '#d46a9a', '#481f4a'], moon: [92, 58],
    },
  ];
  const page = pages[index];
  const lastIndex = pages.length - 1;
  const isLast = index === lastIndex;

  useModalSheet(true, () => leave());

  useEffect(() => {
    titleRef.current?.focus({ preventScroll: true });
    if (bodyRef.current) bodyRef.current.scrollTop = 0;
  }, [index]);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.ctrlKey || event.metaKey || event.altKey) return;
      if (event.key === 'ArrowRight') setView((view) => ({ index: Math.min(view.index + 1, lastIndex), cue: null }));
      else if (event.key === 'ArrowLeft') setView((view) => ({ index: Math.max(view.index - 1, 0), cue: null }));
      else if (event.key === 'Tab') {
        const buttons = [...(dialogRef.current?.querySelectorAll<HTMLElement>('button') ?? [])];
        const at = buttons.indexOf(document.activeElement as HTMLElement);
        const isOutside = !dialogRef.current?.contains(document.activeElement);
        if (isOutside || at === (event.shiftKey ? 0 : buttons.length - 1)) {
          event.preventDefault();
          buttons.at(event.shiftKey ? -1 : 0)?.focus();
        }
      }
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [lastIndex]);

  return createPortal(
    <div className="welcome-tour">
      <div ref={dialogRef} className="tour-card" role="dialog" aria-modal="true" aria-labelledby="welcome-tour-title">
        <div ref={bodyRef} className="tour-body">
          <div className="tour-stage" style={{ '--tour-ground': page.sky[2] } as React.CSSProperties}>
            <div className="tour-sky" aria-hidden="true">
              {pages.map(({ sky: [top, low, ground] }, i) => (
                <div key={top} style={{ background: `linear-gradient(${top}, ${low} 88%, ${ground})`, opacity: i === index ? 1 : 0 }} />
              ))}
              <svg viewBox="0 0 900 380" preserveAspectRatio="xMidYMid slice">
                <path d="M60 120l4 11 11 4-11 4-4 11-4-11-11-4 11-4zM820 170l4 11 11 4-11 4-4 11-4-11-11-4 11-4zM300 20l3 8 8 3-8 3-3 8-3-8-8-3 8-3z" />
                {STARS.map(([x, y], i) => <circle key={x} cx={x} cy={y} r={1.5 + (i % 3) * 0.6} />)}
              </svg>
              <i className="tour-moon" style={{ left: `${page.moon[0]}%`, top: `${page.moon[1]}%` }} />
              <i className="tour-hill" />
            </div>
            {!isLast && <button type="button" className="tour-skip" onClick={() => leave()}>Skip<X /></button>}
            {page.scene}
            <i className="tour-ground" data-perch="ground" />
            <TourVega vegaRef={vegaRef} spot={cue ?? page.spot} onPoke={() => onCue({ perch: (cue ?? page.spot).perch, line: 'Hey! That tickles.' })} />
          </div>
          <div className="tour-words">
            <div className="tour-speech">
              <svg viewBox="0 0 24 17" aria-hidden="true"><path d="M2 17C4 10 6 5 11 1C11 7 15 13 21 17" /></svg>
              <h2 ref={titleRef} id="welcome-tour-title" tabIndex={-1}>{page.title}</h2>
              <div aria-live="polite"><p key={cue?.line ?? page.title}>{cue?.line ?? page.text}</p></div>
            </div>
            {page.note && <p className="tour-note">{page.note}</p>}
          </div>
        </div>
        <div className="tour-nav">
          {index > 0 ? (
            <button type="button" className="tour-button" onClick={() => setIndex(index - 1)}><ChevronLeft />Back</button>
          ) : <span className="tour-button" aria-hidden="true" />}
          <div className="tour-dots">
            {pages.map(({ title }, i) => (
              <button key={title} type="button" aria-label={`Page ${i + 1}: ${title}`} aria-current={i === index ? 'step' : undefined} onClick={() => setIndex(i)}><i /></button>
            ))}
          </div>
          {isLast ? (
            <button type="button" className="tour-button" onClick={() => leave()}>Look around</button>
          ) : (
            <button type="button" className="tour-button" data-primary onClick={() => setIndex(index + 1)}>Next<ChevronRight /></button>
          )}
        </div>
      </div>
    </div>,
    document.body,
  );
}
