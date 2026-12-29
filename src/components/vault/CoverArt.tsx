import { useId } from 'react';
import type { CoverPalette } from './coverPalettes';

export function CoverArt({
  palette: p,
  moon,
  crop,
  children,
}: {
  palette: CoverPalette;
  moon: { y: number; r: number };
  /** Square viewBox for icon-sized spots. */
  crop?: string;
  children: React.ReactNode;
}): React.ReactElement {
  const skyId = useId();
  return (
    <svg viewBox={crop ?? '0 0 300 400'} preserveAspectRatio="xMidYMid slice" aria-hidden="true"
      className={`absolute inset-0 size-full ${crop ? '' : 'transition-transform duration-500 ease-out group-hover:scale-105'}`}>
      <defs>
        <linearGradient id={skyId} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor={p.top} />
          <stop offset=".72" stopColor={p.low} />
          <stop offset="1" stopColor={p.near} />
        </linearGradient>
      </defs>
      <rect width="300" height="400" fill={`url(#${skyId})`} />
      <g fill={p.glow}>
        <circle cx="150" cy={moon.y} r={moon.r + 76} opacity=".09" />
        <circle cx="150" cy={moon.y} r={moon.r + 36} opacity=".14" />
        <circle cx="150" cy={moon.y} r={moon.r} opacity=".9" />
        <path d="M40 38l3 8 8 3-8 3-3 8-3-8-8-3 8-3zM256 58l2.5 7 7 2.5-7 2.5-2.5 7-2.5-7-7-2.5 7-2.5z" />
        <circle cx="86" cy="12" r="2" /><circle cx="214" cy="14" r="2.5" /><circle cx="272" cy="126" r="2" />
        <circle cx="26" cy="114" r="2.5" /><circle cx="66" cy="88" r="1.5" /><circle cx="238" cy="104" r="1.5" />
      </g>
      {children}
    </svg>
  );
}
