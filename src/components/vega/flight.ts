import { useEffect, useRef, useState, type RefObject } from 'react';

const LANDING = 'vega-landing';
const FLIGHT_MS = 700;
const STEPS = 12;

/** Flies an element that is already in its new place in from where it was. Null when it should just be there. */
export function flyFrom(element: HTMLElement, from: DOMRect, maxLift = 90): Animation | null {
  if (!element.animate || window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return null;
  const to = element.getBoundingClientRect();
  const x = from.x - to.x;
  const y = from.y - to.y;
  const distance = Math.hypot(x, y);
  if (distance < 2) return null;
  const lift = Math.min(maxLift, distance * 0.3);
  const frames = Array.from({ length: STEPS + 1 }, (_, step) => {
    const t = step / STEPS;
    return { transform: `translate(${x * (1 - t)}px, ${y * (1 - t) - Math.sin(Math.PI * t) * lift}px)` };
  });
  return element.animate(frames, { duration: FLIGHT_MS, easing: 'ease-in-out' });
}

/** Sends the mascot in the corner to his spot from somewhere else on screen. */
export function landVega(from: DOMRect): void {
  window.dispatchEvent(new CustomEvent(LANDING, { detail: from }));
}

/** True while he is on his way. */
export function useVegaLanding(ref: RefObject<HTMLElement | null>, onLanded: () => void): boolean {
  const [flying, setFlying] = useState(false);
  const landedRef = useRef(onLanded);
  useEffect(() => { landedRef.current = onLanded; });

  useEffect(() => {
    const land = (event: Event) => {
      const flight = ref.current && flyFrom(ref.current, (event as CustomEvent<DOMRect>).detail);
      if (!flight) {
        landedRef.current();
        return;
      }
      setFlying(true);
      flight.onfinish = () => {
        setFlying(false);
        landedRef.current();
      };
    };
    window.addEventListener(LANDING, land);
    return () => window.removeEventListener(LANDING, land);
  }, [ref]);

  return flying;
}
