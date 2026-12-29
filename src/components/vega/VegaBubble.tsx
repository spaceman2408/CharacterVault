import { useEffect, useLayoutEffect, useRef, useState, type ReactNode, type RefObject } from 'react';
import { X } from 'lucide-react';
import { AGENT_NAME } from '../../utils/agentName';
import { star } from './star';

export type BubbleLook = 'talk' | 'done' | 'warn' | 'sad' | 'busy' | 'dream';

const PIN = star(9);
const DOT = star(5);
const SPARK = star(6);
const SPARKS: (React.CSSProperties & Record<`--${string}`, string>)[] = [
  { left: '4%', top: '0%', '--dx': '-22px', '--dy': '-20px' },
  { left: '50%', top: '-8%', '--dx': '0px', '--dy': '-26px' },
  { left: '94%', top: '0%', '--dx': '22px', '--dy': '-18px' },
  { left: '98%', top: '70%', '--dx': '24px', '--dy': '10px' },
];
const PUFF = Array.from({ length: 9 }, (_, index): (typeof SPARKS)[number] => {
  const angle = (index / 9) * 2 * Math.PI;
  const reach = index % 2 ? 24 : 38;
  return { '--dx': `${Math.cos(angle) * reach}px`, '--dy': `${Math.sin(angle) * reach}px`, '--size': index % 2 ? '9px' : '14px' };
});

const MARGIN_PX = 8;
const GAP_PX = 16;
/** How far the bubble reaches past the middle of the mascot, so its tail is not on a round corner. */
const OVERHANG_PX = 40;
const TAIL_INSET_PX = 24;
const FADE_CHECK_MS = 250;

/** Puts the bubble over the mascot, or under him near the top of the screen, and above a phone keyboard. */
function place(bubble: HTMLElement, mascot: HTMLElement): void {
  const spot = mascot.getBoundingClientRect();
  const { clientWidth: screenWidth, clientHeight } = document.documentElement;
  const visible = window.visualViewport;
  const top = (visible?.offsetTop ?? 0) + MARGIN_PX;
  const bottom = Math.min(clientHeight, visible ? visible.offsetTop + visible.height : clientHeight) - MARGIN_PX;
  const middle = spot.left + spot.width / 2;
  const { offsetWidth: width, offsetHeight: height } = bubble;
  const flip = middle > screenWidth / 2;
  const left = Math.max(MARGIN_PX, Math.min(screenWidth - width - MARGIN_PX, flip ? middle - width + OVERHANG_PX : middle - OVERHANG_PX));
  const under = spot.top - GAP_PX - height < top && spot.bottom + GAP_PX + height <= bottom;
  const y = under ? spot.bottom + GAP_PX : Math.max(top, Math.min(spot.top - GAP_PX, bottom) - height);
  bubble.classList.toggle('flip', flip);
  bubble.classList.toggle('under', under);
  bubble.style.left = `${left - spot.left}px`;
  bubble.style.top = `${y - spot.top}px`;
  bubble.style.setProperty('--tail', `${Math.max(TAIL_INSET_PX, Math.min(width - TAIL_INSET_PX, middle - left))}px`);
}

interface VegaBubbleProps {
  look: BubbleLook;
  mascotRef: RefObject<HTMLElement | null>;
  leaving: boolean;
  /** Goes away by itself after this long, not counting time spent pointing at it or typing in it. */
  fadeMs?: number;
  /** Set for a bubble the user can act on. */
  label?: string;
  onClose: () => void;
  title: ReactNode;
  children?: ReactNode;
}

export function VegaBubble({ look, mascotRef, leaving, fadeMs, label, onClose, title, children }: VegaBubbleProps) {
  const ref = useRef<HTMLDivElement>(null);
  const small = look === 'busy' || look === 'dream';
  const [faded, setFaded] = useState(false);
  if (faded && !leaving) setFaded(false);
  const poof = leaving && (small || faded);

  useLayoutEffect(() => {
    if (ref.current && mascotRef.current) place(ref.current, mascotRef.current);
  });

  useEffect(() => {
    const update = () => {
      if (ref.current && mascotRef.current) place(ref.current, mascotRef.current);
    };
    const sizes = new ResizeObserver(update);
    if (ref.current) sizes.observe(ref.current);
    const targets = [window, window.visualViewport];
    targets.forEach((target) => target?.addEventListener('resize', update));
    window.visualViewport?.addEventListener('scroll', update);
    return () => {
      sizes.disconnect();
      targets.forEach((target) => target?.removeEventListener('resize', update));
      window.visualViewport?.removeEventListener('scroll', update);
    };
  }, [mascotRef]);

  const closeRef = useRef(onClose);
  useEffect(() => { closeRef.current = onClose; });
  useEffect(() => {
    if (!fadeMs || leaving) return;
    let left = fadeMs;
    const timer = setInterval(() => {
      const bubble = ref.current;
      if (bubble?.matches(':hover') || bubble?.contains(document.activeElement)) left = fadeMs;
      else if ((left -= FADE_CHECK_MS) <= 0) {
        setFaded(true);
        closeRef.current();
      }
    }, FADE_CHECK_MS);
    return () => clearInterval(timer);
  }, [fadeMs, leaving]);

  return (
    <div
      ref={ref}
      role={label && !leaving ? 'dialog' : undefined}
      aria-label={leaving ? undefined : label}
      aria-hidden={small || leaving || undefined}
      inert={leaving}
      className={`vega-bubble ${look} ${label ? 'wide' : ''} ${poof ? 'poof' : leaving ? 'leaving' : ''}`}
    >
      {look === 'done' && SPARKS.map((style, index) => (
        <svg key={index} className="spark" viewBox="-8 -8 16 16" style={style} aria-hidden="true"><path d={SPARK} /></svg>
      ))}
      {poof && PUFF.map((style, index) => (
        <svg key={index} className="spark puff" viewBox="-8 -8 16 16" style={style} aria-hidden="true"><path d={SPARK} /></svg>
      ))}
      {small ? <span>{title}</span> : (
        <>
          <svg className="pin" viewBox="-12 -12 24 24" aria-hidden="true"><path d={PIN} /></svg>
          <div className="flex shrink-0 items-start gap-2">
            <div className="min-w-0 flex-1 font-medium wrap-break-word">{title}</div>
            <button
              type="button"
              onClick={() => {
                onClose();
                mascotRef.current?.focus();
              }}
              aria-label={`Close ${AGENT_NAME}'s message`}
              className="-mt-0.5 -mr-1.5 flex size-6 shrink-0 items-center justify-center rounded-full text-fg-muted hover:bg-accent-soft hover:text-fg pointer-coarse:-my-1.5 pointer-coarse:size-8"
            >
              <X className="size-4" />
            </button>
          </div>
          {children}
        </>
      )}
      {look === 'dream' ? (
        <svg className="tail" viewBox="0 0 24 20" aria-hidden="true"><circle cx="13" cy="6" r="4" /><circle cx="9" cy="15" r="2.4" /></svg>
      ) : (
        <svg className="tail" viewBox="0 0 24 17" aria-hidden="true"><path d="M2 0C4 7 6 12 11 16C11 10 15 4 21 0" /></svg>
      )}
    </div>
  );
}

export function BusyLine({ children }: { children: ReactNode }) {
  return (
    <span className="flex items-center gap-2">
      <svg className="dots" viewBox="0 0 34 12">
        {[5, 17, 29].map((x) => <g key={x} transform={`translate(${x} 6)`}><path d={DOT} /></g>)}
      </svg>
      {children}
    </span>
  );
}
