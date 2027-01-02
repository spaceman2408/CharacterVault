import { useEffect, useState } from 'react';

export type VegaMood = 'idle' | 'working' | 'waiting' | 'stopped';
type Moment = 'appear' | 'done' | 'poke' | 'notice';
export type VegaAction =
  | 'idle' | 'play' | 'doze' | 'read' | 'write' | 'conjure' | 'wave' | 'knock' | 'stop' | 'drag' | 'show' | Moment;

const ROUTINE: Record<VegaMood, [VegaAction, number][]> = {
  idle: [['idle', 7500], ['play', 4800], ['idle', 7500], ['doze', 10000]],
  working: [['read', 6800], ['write', 7200], ['conjure', 5700]],
  waiting: [['wave', 5400], ['knock', 6000]],
  stopped: [['stop', 9000]],
};
const MOMENT_MS: Record<Moment, number> = { appear: 2500, done: 1900, poke: 900, notice: 1600 };

const prefersStill = () => window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;

/** Walks through the routine of a mood, with a short moment in between when something happens to him. */
export function useVegaAction(mood: VegaMood, carried: boolean, pokes: number, notices = 0, showing = false): VegaAction {
  const [seen, setSeen] = useState({ mood, carried, pokes, notices });
  const [now, setNow] = useState<{ step: number; moment: Moment | null }>({
    step: 0,
    moment: mood === 'working' ? 'appear' : null,
  });

  if (seen.mood !== mood || seen.carried !== carried || seen.pokes !== pokes || seen.notices !== notices) {
    setSeen({ mood, carried, pokes, notices });
    if (seen.mood !== mood) {
      const finished = seen.mood === 'working' && mood !== 'stopped';
      setNow({ step: 0, moment: mood === 'working' ? 'appear' : finished ? 'done' : null });
    } else if (!carried) {
      setNow({ step: now.step, moment: seen.notices !== notices ? 'notice' : 'poke' });
    }
  }

  const routine = ROUTINE[mood];
  const [action, duration] = routine[now.step % routine.length];

  useEffect(() => {
    if (carried || (!now.moment && (routine.length === 1 || prefersStill()))) return;
    const timer = setTimeout(
      () => setNow(({ step, moment }) => ({ step: moment ? step : step + 1, moment: null })),
      now.moment ? MOMENT_MS[now.moment] : duration,
    );
    return () => clearTimeout(timer);
  }, [carried, duration, now, routine]);

  return carried ? 'drag' : now.moment ?? (showing ? 'show' : action);
}

/** His eyes follow the pointer. */
export function useVegaGaze(svgRef: React.RefObject<SVGSVGElement | null>, active: boolean): void {
  useEffect(() => {
    const svg = svgRef.current;
    if (!active || !svg || prefersStill()) return;
    const onPointerMove = (event: PointerEvent) => {
      const box = svg.getBoundingClientRect();
      const x = event.clientX - box.x - box.width / 2;
      const y = event.clientY - box.y - box.height / 2;
      const distance = Math.hypot(x, y) || 1;
      const reach = Math.min(1, distance / 120) / distance;
      svg.style.setProperty('--lx', `${(x * reach * 4).toFixed(1)}px`);
      svg.style.setProperty('--ly', `${(y * reach * 3).toFixed(1)}px`);
    };
    window.addEventListener('pointermove', onPointerMove);
    return () => {
      window.removeEventListener('pointermove', onPointerMove);
      svg.style.removeProperty('--lx');
      svg.style.removeProperty('--ly');
    };
  }, [active, svgRef]);
}
