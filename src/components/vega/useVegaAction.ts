import { useEffect, useLayoutEffect, useRef, useState } from 'react';

export type VegaMood = 'idle' | 'working' | 'waiting' | 'stopped';
type Trick = 'play' | 'stretch' | 'dance' | 'chase' | 'sneeze';
type Moment = 'appear' | 'done' | 'poke' | 'notice' | 'nod' | 'stretch';
export type VegaAction =
  | 'idle' | 'doze' | 'watch' | 'listen' | 'read' | 'write' | 'conjure' | 'wave' | 'knock' | 'stop' | 'drag' | 'show' | Trick | Moment;

const ROUTINE: Record<Exclude<VegaMood, 'idle'>, [VegaAction, number][]> = {
  working: [['read', 6800], ['write', 7200], ['conjure', 5700]],
  waiting: [['wave', 5400], ['knock', 6000]],
  stopped: [['stop', 9000]],
};
/** With nothing to do he rests, does a trick, and rests again. Each lasts a whole number of rounds of its animation. */
const REST: [VegaAction, number] = ['idle', 5000];
const TRICKS: [Trick, number][] = [['play', 4800], ['stretch', 2800], ['dance', 4800], ['chase', 4800], ['sneeze', 3000]];
const MOMENT_MS: Record<Moment, number> = { appear: 2500, done: 1900, poke: 900, notice: 1600, nod: 1400, stretch: 2800 };
const TYPING_MS = 1500;
/** Long enough to read a long reply without touching anything. */
const AWAY_MS = 180_000;

const prefersStill = () => window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;

/** What the user is up to, anywhere on the page. */
function useUserActivity(): { typing: boolean; away: boolean } {
  const [typing, setTyping] = useState(false);
  const [away, setAway] = useState(false);
  useEffect(() => {
    let awayTimer: ReturnType<typeof setTimeout>;
    let typingTimer: ReturnType<typeof setTimeout>;
    const onActive = () => {
      setAway(false);
      clearTimeout(awayTimer);
      if (!prefersStill()) awayTimer = setTimeout(() => setAway(true), AWAY_MS);
    };
    const onInput = (event: Event) => {
      // Sliders and checkboxes send a plain Event.
      if (!(event instanceof InputEvent)) return;
      setTyping(true);
      clearTimeout(typingTimer);
      typingTimer = setTimeout(() => setTyping(false), TYPING_MS);
    };
    onActive();
    const signs = ['pointermove', 'pointerdown', 'keydown', 'wheel', 'input'];
    signs.forEach((sign) => window.addEventListener(sign, onActive, { capture: true, passive: true }));
    window.addEventListener('input', onInput, true);
    return () => {
      clearTimeout(awayTimer);
      clearTimeout(typingTimer);
      signs.forEach((sign) => window.removeEventListener(sign, onActive, true));
      window.removeEventListener('input', onInput, true);
    };
  }, []);
  return { typing, away };
}

interface Surroundings {
  /** Goes up with each piece of news. */
  notices?: number;
  /** His bubble shows what he found. */
  showing?: boolean;
  /** A character is writing a reply. */
  replying?: boolean;
  /** Goes up with each reply that came in. */
  replies?: number;
}

/** Walks through the routine of a mood, and reacts when something happens to him or around him. */
export function useVegaAction(
  mood: VegaMood,
  carried: boolean,
  pokes: number,
  { notices = 0, showing = false, replying = false, replies = 0 }: Surroundings = {},
): VegaAction {
  const { typing, away } = useUserActivity();
  const [seen, setSeen] = useState({ mood, carried, pokes, notices, replies, away });
  const [now, setNow] = useState<{ step: number; trick: number; moment: Moment | null }>({
    step: 0,
    trick: 0,
    moment: mood === 'working' ? 'appear' : null,
  });

  const next = { mood, carried, pokes, notices, replies, away };
  if ((Object.keys(next) as (keyof typeof next)[]).some((key) => seen[key] !== next[key])) {
    setSeen(next);
    if (seen.mood !== mood) {
      const finished = seen.mood === 'working' && mood !== 'stopped';
      setNow({ ...now, step: 0, moment: mood === 'working' ? 'appear' : finished ? 'done' : null });
    } else if (!carried) {
      const calm = mood === 'idle' && !now.moment;
      const moment = seen.notices !== notices ? 'notice'
        : seen.pokes !== pokes || seen.carried ? 'poke'
          : calm && seen.replies !== replies ? 'nod'
            : calm && seen.away && !away ? 'stretch' : null;
      if (moment) setNow({ ...now, moment });
    }
  }

  const reaction = showing ? 'show' : mood !== 'idle' ? null : replying ? 'listen' : typing ? 'watch' : away ? 'doze' : null;
  const routine = mood === 'idle' ? [REST, TRICKS[now.trick]] : ROUTINE[mood];
  const [action, duration] = routine[now.step % routine.length];
  const wait = now.moment ? MOMENT_MS[now.moment] : duration;
  const paused = carried || (!now.moment && (reaction !== null || routine.length === 1));

  useEffect(() => {
    if (paused || (!now.moment && prefersStill())) return;
    const timer = setTimeout(() => {
      if (now.moment) setNow({ ...now, moment: null });
      // Skips ahead by one or two, so the last two tricks never come right back.
      else setNow({ ...now, step: now.step + 1, trick: action === 'idle' ? (now.trick + 1 + Math.floor(Math.random() * 2)) % TRICKS.length : now.trick });
    }, wait);
    return () => clearTimeout(timer);
  }, [action, now, paused, wait]);

  return carried ? 'drag' : now.moment ?? reaction ?? action;
}

const GLIDE_MS = 350;

/** Sets his pose. Each moving part glides over from where it was, since a new CSS animation would snap it to its start. */
export function useVegaPose(svgRef: React.RefObject<SVGSVGElement | null>, action: VegaAction): void {
  const glidesRef = useRef<Animation[]>([]);
  useLayoutEffect(() => {
    const svg = svgRef.current!;
    if (!svg.dataset.action || !svg.animate || prefersStill()) {
      svg.dataset.action = action;
      return;
    }
    const parts = [...svg.querySelectorAll('.an, .glance, .tw')];
    const places = () => parts.map((part) => new DOMMatrix(getComputedStyle(part).transform));
    const before = places();
    glidesRef.current.forEach((glide) => glide.cancel());
    svg.dataset.action = action;
    const after = places();
    glidesRef.current = parts.flatMap((part, i) => {
      const gap = after[i].inverse().multiply(before[i]);
      // A part that starts at no size has no way back.
      if (Number.isNaN(gap.a) || gap.isIdentity) return [];
      return [part.animate({ transform: [gap.toString(), 'none'] }, { duration: GLIDE_MS, easing: 'ease-in-out', composite: 'add' })];
    });
  }, [action, svgRef]);
}

/** His eyes follow the pointer, or what is being written. `--tilt` leans his head the same way. */
export function useVegaGaze(svgRef: React.RefObject<SVGSVGElement | null>, action: VegaAction): void {
  const follows = action === 'idle' ? 'pointer' : action === 'watch' ? 'text' : action === 'listen' ? 'page' : null;
  useEffect(() => {
    const svg = svgRef.current;
    if (!follows || !svg || prefersStill()) return;
    const lookAt = (left: number, top: number) => {
      const box = svg.getBoundingClientRect();
      const x = left - box.x - box.width / 2;
      const y = top - box.y - box.height / 2;
      const distance = Math.hypot(x, y) || 1;
      const reach = Math.min(1, distance / 120) / distance;
      svg.style.setProperty('--lx', `${(x * reach * 4).toFixed(1)}px`);
      svg.style.setProperty('--ly', `${(y * reach * 3).toFixed(1)}px`);
      svg.style.setProperty('--tilt', `${(x * reach * 7).toFixed(1)}deg`);
    };
    const onPointerMove = (event: PointerEvent) => lookAt(event.clientX, event.clientY);
    if (follows === 'pointer') window.addEventListener('pointermove', onPointerMove);
    else {
      const box = follows === 'text' ? document.activeElement?.getBoundingClientRect() : undefined;
      if (box) lookAt(box.x + box.width / 2, box.y + box.height / 2);
      else lookAt(window.innerWidth / 2, window.innerHeight / 2);
    }
    return () => {
      window.removeEventListener('pointermove', onPointerMove);
      ['--lx', '--ly', '--tilt'].forEach((name) => svg.style.removeProperty(name));
    };
  }, [follows, svgRef]);
}
