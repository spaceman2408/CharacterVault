import { ArrowRight, RefreshCw, X } from 'lucide-react';
import { Link } from 'react-router-dom';
import { CoverArt } from './CoverArt';
import type { CoverPalette } from './coverPalettes';

const PALETTE: CoverPalette = {
  top: '#071d3a', low: '#0a7fd1', glow: '#e4f3ff', far: '#3b93d9', mid: '#1f69ab', near: '#0b2c50', light: '#ffd98a', cover: '#7cc8ff',
};

export function CompanionPortrait() {
  const p = PALETTE;
  return (
    <CoverArt palette={p} moon={{ y: 168, r: 88 }}>
      <path d="M150 112V80" stroke={p.near} strokeWidth="7" strokeLinecap="round" />
      <circle cx="150" cy="70" r="12" fill={p.light} />
      <path d="M30 400c0-84 46-122 120-122s120 38 120 122z" fill={p.near} />
      <path d="M124 246h52v44q-26 18-52 0z" fill={p.mid} />
      <rect x="70" y="160" width="26" height="54" rx="13" fill={p.near} />
      <rect x="204" y="160" width="26" height="54" rx="13" fill={p.near} />
      <rect x="82" y="104" width="136" height="156" rx="58" fill={p.far} />
      <path d="M150 104h10a58 58 0 0 1 58 58v40a58 58 0 0 1-58 58h-10z" fill={p.mid} />
      <rect x="98" y="148" width="104" height="70" rx="33" fill={p.near} />
      <path d="M128 178h.1M172 178h.1" stroke={p.light} strokeWidth="15" strokeLinecap="round" />
      <path d="M138 197q12 9 24 0" fill="none" stroke={p.light} strokeWidth="5" strokeLinecap="round" />
      <path d="M112 288q38 30 76 0" fill="none" stroke={p.cover} strokeWidth="9" strokeLinecap="round" />
      <g transform="translate(126 325) scale(2)" fill="none" stroke={p.light} strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
        <path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71" />
        <path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71" />
      </g>
    </CoverArt>
  );
}

export function CompanionCard({ update, onDismiss }: { update: boolean; onDismiss: () => void }) {
  const Icon = update ? RefreshCw : ArrowRight;
  return (
    <div className="group relative flex flex-col overflow-hidden rounded-2xl border border-[#007acc] bg-surface shadow-xs transition-all duration-300 hover:shadow-xl">
      <Link to="/companion" className="flex flex-1 flex-col rounded-2xl focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-accent">
        <span className="relative block aspect-3/4 w-full overflow-hidden"><CompanionPortrait /></span>
        <span className="flex flex-1 flex-col gap-0.5 p-2.5 sm:gap-2.5 sm:p-4">
          <span className="text-sm font-semibold leading-snug text-fg sm:text-[15px]">{update ? 'Update Companion' : 'Companion'}</span>
          <span className="text-[11px] leading-snug text-fg-muted sm:text-xs sm:leading-relaxed">
            {update ? 'Your SillyTavern extension is too old to connect.' : (
              <>
                <span className="sm:hidden">Pairs with SillyTavern</span>
                <span className="hidden sm:inline">Use SillyTavern? Send cards, personas and lorebooks both ways.</span>
              </>
            )}
          </span>
          <span className="mt-auto hidden items-center gap-1.5 self-start rounded-full bg-[#007acc] px-3 py-1.5 text-xs font-semibold text-white sm:inline-flex">
            {update ? 'How to update' : 'Say hello'}<Icon className="size-3.5" />
          </span>
        </span>
      </Link>
      <button type="button" onClick={onDismiss} title="Dismiss" aria-label="Dismiss Companion card"
        className="absolute right-1.5 top-1.5 rounded-lg bg-[#003559]/70 p-2 text-white hover:bg-[#003559] focus-visible:outline-2 focus-visible:outline-white sm:right-2 sm:top-2 sm:p-1.5">
        <X className="size-4" />
      </button>
    </div>
  );
}
