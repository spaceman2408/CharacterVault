import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { ChevronLeft, ChevronRight, X } from 'lucide-react';
import { useModalSheet } from '../settings/hooks/useModalSheet';
import { AssistantsScene, ChatScene, ConnectScene, LibraryScene, StartScene, WriteScene, type TourAction } from './TourScenes';
import './welcome-tour.css';
import { AGENT_NAME } from '../../utils/agentName';

interface TourPage {
  title: string;
  text: React.ReactNode;
  scene: React.ReactElement;
  /** Night sky from top to ground. */
  sky: [string, string, string];
  /** Where the moon sits, in percent. It crosses the sky as the tour goes on. */
  moon: [number, number];
}

const STARS = [[130, 40], [230, 22], [330, 60], [560, 44], [660, 26], [760, 70], [860, 40], [30, 220], [875, 250], [300, 200], [600, 190], [180, 300], [720, 310]];

/** Closing with an action means the caller takes the user there. */
export function WelcomeTour({ onClose }: { onClose: (action?: TourAction) => void }): React.ReactElement {
  const [index, setIndex] = useState(0);
  const dialogRef = useRef<HTMLDivElement>(null);
  const titleRef = useRef<HTMLHeadingElement>(null);
  const bodyRef = useRef<HTMLDivElement>(null);

  const pages: TourPage[] = [
    {
      title: 'Welcome to your vault',
      text: <>Your characters, lorebooks and personas, all in this browser. No account. Use <b>Backup</b> to keep a copy.</>,
      scene: <LibraryScene />, sky: ['#1b1747', '#6d4bd1', '#271c5c'], moon: [10, 70],
    },
    {
      title: 'Write it yourself, or start from an idea',
      text: <>Every change saves as you type. Select any text and AI can rewrite it in place. <b>Creation Studio</b> turns an idea or a few tags into a full card.</>,
      scene: <WriteScene />, sky: ['#06283a', '#1f8a8a', '#0a3a40'], moon: [24, 36],
    },
    {
      title: `Orion talks. ${AGENT_NAME} edits.`,
      text: <>Orion helps you brainstorm and draft. {AGENT_NAME} is the agent: it edits characters and lorebooks, and helps write personas. Not happy with an edit? <b>Snapshots</b> roll it back.</>,
      scene: <AssistantsScene />, sky: ['#2e1026', '#d0563f', '#471a2e'], moon: [50, 20],
    },
    {
      title: 'Then go talk to them',
      text: <><b>Chat</b> is the roleplay itself. Swipe for another reply, or branch to try a different path. Your <b>persona</b> is who you are, and each chat can keep its own.</>,
      scene: <ChatScene />, sky: ['#0a1836', '#2f6fc4', '#122a52'], moon: [70, 18],
    },
    {
      title: 'Shared worlds, and SillyTavern',
      text: <>Link one lorebook to many characters. The recursion map shows which entries set off others. The <b>Companion</b> moves your things to and from SillyTavern.</>,
      scene: <ConnectScene />, sky: ['#0d2a20', '#5c9b5a', '#163d2b'], moon: [84, 30],
    },
    {
      title: 'Where do you want to start?',
      text: <>AI features and Chat need a provider first. <button type="button" className="tour-link" onClick={() => onClose('ai')}>Set up AI</button></>,
      scene: <StartScene onAction={onClose} />, sky: ['#35123f', '#d46a9a', '#481f4a'], moon: [92, 58],
    },
  ];
  const page = pages[index];
  const lastIndex = pages.length - 1;
  const isLast = index === lastIndex;

  useModalSheet(true, () => onClose());

  useEffect(() => {
    titleRef.current?.focus({ preventScroll: true });
    if (bodyRef.current) bodyRef.current.scrollTop = 0;
  }, [index]);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.ctrlKey || event.metaKey || event.altKey) return;
      if (event.key === 'ArrowRight') setIndex((current) => Math.min(current + 1, lastIndex));
      else if (event.key === 'ArrowLeft') setIndex((current) => Math.max(current - 1, 0));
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
            {!isLast && <button type="button" className="tour-skip" onClick={() => onClose()}>Skip<X /></button>}
            {page.scene}
          </div>
          <div className="tour-words">
            <h2 ref={titleRef} id="welcome-tour-title" tabIndex={-1}>{page.title}</h2>
            <p>{page.text}</p>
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
            <button type="button" className="tour-button" onClick={() => onClose()}>Look around</button>
          ) : (
            <button type="button" className="tour-button" data-primary onClick={() => setIndex(index + 1)}>Next<ChevronRight /></button>
          )}
        </div>
      </div>
    </div>,
    document.body,
  );
}
