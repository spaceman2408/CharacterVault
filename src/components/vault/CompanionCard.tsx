import { ArrowRight, RefreshCw, X } from 'lucide-react';
import { Link } from 'react-router-dom';

function Portrait() {
  return (
    <svg viewBox="0 0 300 400" preserveAspectRatio="xMidYMax slice" aria-hidden="true"
      className="absolute inset-0 size-full transition-transform duration-500 ease-out group-hover:scale-105">
      <rect width="300" height="400" fill="#007acc" />
      <circle cx="150" cy="175" r="150" fill="#1a8ad6" />
      <circle cx="150" cy="175" r="108" fill="#3a9fe4" />
      <path d="M30 400c0-82 50-124 120-124s120 42 120 124z" fill="#00426f" />
      <path d="M120 250h60v38c0 16-60 16-60 0z" fill="#a9d8fa" />
      <path d="M150 88v-28" stroke="#e6f4ff" strokeWidth="7" strokeLinecap="round" />
      <circle cx="150" cy="52" r="11" fill="#e6f4ff" />
      <rect x="68" y="152" width="164" height="50" rx="25" fill="#00426f" />
      <rect x="82" y="88" width="136" height="172" rx="62" fill="#e6f4ff" />
      <rect x="98" y="138" width="104" height="66" rx="33" fill="#003559" />
      <circle cx="128" cy="171" r="9" fill="#7cc8ff" />
      <circle cx="172" cy="171" r="9" fill="#7cc8ff" />
      <path d="M134 224q16 13 32 0" fill="none" stroke="#003559" strokeWidth="6" strokeLinecap="round" />
      <g transform="translate(123 318) scale(2.25)" fill="none" stroke="#7cc8ff" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        <path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71" />
        <path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71" />
      </g>
    </svg>
  );
}

export function CompanionCard({ update, onDismiss }: { update: boolean; onDismiss: () => void }) {
  const Icon = update ? RefreshCw : ArrowRight;
  return (
    <div className="group relative flex flex-col overflow-hidden rounded-2xl border border-[#007acc] bg-surface shadow-xs transition-all duration-300 hover:shadow-xl">
      <Link to="/companion" className="flex flex-1 flex-col rounded-2xl focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-accent">
        <span className="relative block aspect-3/4 w-full overflow-hidden"><Portrait /></span>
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
