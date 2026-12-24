import { useEffect, useLayoutEffect, useRef, useState, type RefObject } from 'react';
import { AGENT_NAME } from '../../utils/agentName';
import { flyFrom } from '../vega/flight';
import { useVegaAction, type VegaAction } from '../vega/useVegaAction';
import { Vega } from '../vega/Vega';

const ACT_MS = 2600;
const TOP_PX = 8;
/** The perches are near the top of the stage, which cuts off anything above it. */
const MAX_LIFT_PX = 24;
/** Room for the Skip button in the top right corner. */
const SKIP = { width: 104, height: 60 };
const WIDE_PX = 260;

/** Where he goes, and what he does once he is there. A new object sends him again. */
export interface TourSpot {
  /** The `data-perch` he stands on. */
  perch: string;
  act?: VegaAction;
}

/** Measures as if the scene had already risen into place, since he sets off while it still does. */
function settledRect(stage: HTMLElement, target: Element): DOMRect {
  const rising = stage.getAnimations?.({ subtree: true }).filter((animation) => animation instanceof CSSAnimation && animation.animationName === 'tour-rise') ?? [];
  const times = rising.map((animation) => animation.currentTime);
  rising.forEach((animation) => { animation.currentTime = 10_000; });
  const rect = target.getBoundingClientRect();
  rising.forEach((animation, index) => { animation.currentTime = times[index]; });
  return rect;
}

function stand(button: HTMLElement, perch: string): void {
  const stage = button.parentElement;
  const target = stage?.querySelector(`[data-perch="${perch}"]`);
  if (!stage || !target) return;
  const area = stage.getBoundingClientRect();
  const spot = settledRect(stage, target);
  const { offsetWidth: size } = button;
  const x = spot.width < WIDE_PX ? spot.x + (spot.width - size) / 2 : spot.right - size - 24;
  const top = Math.max(TOP_PX, spot.y - area.y - size * 0.92);
  const left = Math.max(4, Math.min(x - area.x, area.width - size - (top < SKIP.height ? SKIP.width : 4)));
  button.style.left = `${left}px`;
  button.style.top = `${top}px`;
  stage.parentElement?.style.setProperty('--tour-tail', `${left + size / 2}px`);
}

export function TourVega({ vegaRef, spot, onPoke }: {
  vegaRef: RefObject<HTMLButtonElement | null>;
  spot: TourSpot;
  onPoke: () => void;
}) {
  const [flying, setFlying] = useState(false);
  const [pokes, setPokes] = useState(0);
  const [acted, setActed] = useState<TourSpot | null>(null);
  const flightRef = useRef<Animation | null>(null);
  const placedRef = useRef(false);
  const routine = useVegaAction('idle', flying, pokes);

  useLayoutEffect(() => {
    const button = vegaRef.current;
    if (!button) return;
    const from = button.getBoundingClientRect();
    flightRef.current?.cancel();
    stand(button, spot.perch);
    const flight = placedRef.current ? flyFrom(button, from, MAX_LIFT_PX) : null;
    placedRef.current = true;
    flightRef.current = flight;
    queueMicrotask(() => setFlying(flight !== null));
    if (flight) flight.onfinish = () => setFlying(false);

    const onResize = () => stand(button, spot.perch);
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, [spot, vegaRef]);

  useEffect(() => {
    if (flying) return;
    const timer = setTimeout(() => setActed(spot), ACT_MS);
    return () => clearTimeout(timer);
  }, [flying, spot]);

  return (
    <button
      ref={vegaRef}
      type="button"
      className="tour-vega"
      aria-label={AGENT_NAME}
      onClick={() => {
        setPokes(pokes + 1);
        onPoke();
      }}
    >
      <Vega action={!flying && acted !== spot && spot.act ? spot.act : routine} />
    </button>
  );
}
