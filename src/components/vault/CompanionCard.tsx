import { ArrowRight, RefreshCw, X } from 'lucide-react';
import { Link } from 'react-router-dom';

function Portrait() {
  return (
    <svg viewBox="0 0 300 400" preserveAspectRatio="xMidYMax slice" aria-hidden="true"
      className="absolute inset-0 size-full transition-transform duration-500 ease-out group-hover:scale-105">
      <defs>
        <linearGradient id="companion-sky" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#00284d" /><stop offset="1" stopColor="#0a8ae6" />
        </linearGradient>
        <linearGradient id="companion-shell" x1="0" y1="0" x2=".6" y2="1">
          <stop offset="0" stopColor="#ffffff" /><stop offset="1" stopColor="#a9d3f5" />
        </linearGradient>
        <linearGradient id="companion-visor" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#0b4a7d" /><stop offset="1" stopColor="#00182e" />
        </linearGradient>
      </defs>
      <rect width="300" height="400" fill="url(#companion-sky)" />
      <g fill="#7cc8ff">
        <circle cx="150" cy="190" r="168" opacity=".12" />
        <circle cx="150" cy="190" r="122" opacity=".18" />
        <path d="M58 40l3 9 9 3-9 3-3 9-3-9-9-3 9-3zM214 58l2 6 6 2-6 2-2 6-2-6-6-2 6-2z" />
        <circle cx="96" cy="76" r="2.5" /><circle cx="24" cy="92" r="2" /><circle cx="196" cy="28" r="2" />
      </g>
      <g transform="rotate(-14 48 178)">
        <rect x="10" y="126" width="76" height="104" rx="10" fill="#e6f4ff" />
        <rect x="17" y="133" width="62" height="66" rx="6" fill="#f0a35e" />
        <circle cx="48" cy="158" r="12" fill="#fff3e2" />
        <path d="M24 199q2-24 24-24t24 24z" fill="#fff3e2" />
        <path d="M20 209h38M20 218h26" stroke="#8fbfe6" strokeWidth="5" strokeLinecap="round" />
      </g>
      <path d="M30 400c0-76 48-112 120-112s120 36 120 112z" fill="#00426f" />
      <path d="M30 400c0-76 48-112 120-112-60 14-84 52-84 112z" fill="#0b5c96" />
      <path d="M212 330q44-14 40-76" fill="none" stroke="#00426f" strokeWidth="34" strokeLinecap="round" />
      <path d="M235 256h35" stroke="#7cc8ff" strokeWidth="9" strokeLinecap="round" />
      <g fill="url(#companion-shell)">
        <rect x="231" y="196" width="42" height="52" rx="19" />
        <rect x="231" y="176" width="12" height="40" rx="6" transform="rotate(-10 237 212)" />
        <rect x="246" y="170" width="12" height="44" rx="6" />
        <rect x="261" y="176" width="12" height="40" rx="6" transform="rotate(10 267 212)" />
        <rect x="226" y="206" width="12" height="32" rx="6" transform="rotate(-38 232 238)" />
      </g>
      <path d="M280 168q9 9 9 22M226 166q-7 6-9 15" fill="none" stroke="#e6f4ff" strokeWidth="4" strokeLinecap="round" opacity=".8" />
      <path d="M122 262h56v30q-28 18-56 0z" fill="#6fb2e6" />
      <path d="M104 298q46 28 92 0" fill="none" stroke="#7cc8ff" strokeWidth="8" strokeLinecap="round" />
      <path d="M150 104V76" stroke="#cfe8fb" strokeWidth="7" strokeLinecap="round" />
      <circle cx="150" cy="66" r="20" fill="#ffd98a" opacity=".25" />
      <circle cx="150" cy="66" r="11" fill="#ffd98a" />
      <rect x="66" y="158" width="26" height="58" rx="13" fill="#7cc8ff" />
      <rect x="208" y="158" width="26" height="58" rx="13" fill="#4d9fdb" />
      <rect x="80" y="100" width="140" height="172" rx="66" fill="url(#companion-shell)" />
      <path d="M100 142q10-26 36-31" fill="none" stroke="#fff" strokeWidth="7" strokeLinecap="round" />
      <rect x="94" y="152" width="112" height="76" rx="36" fill="url(#companion-visor)" />
      <path d="M108 178q6-16 22-18" fill="none" stroke="#7cc8ff" strokeWidth="5" strokeLinecap="round" opacity=".45" />
      <path d="M116 192q9-14 18 0M166 192q9-14 18 0" fill="none" stroke="#8ee3ff" strokeWidth="7" strokeLinecap="round" />
      <path d="M138 204q12 11 24 0" fill="none" stroke="#8ee3ff" strokeWidth="5" strokeLinecap="round" />
      <path d="M112 208h.1M188 208h.1" stroke="#ff9eb1" strokeWidth="9" strokeLinecap="round" opacity=".75" />
      <path d="M132 249h36" stroke="#8bbde4" strokeWidth="5" strokeLinecap="round" />
      <circle cx="150" cy="354" r="31" fill="#7cc8ff" opacity=".2" />
      <circle cx="150" cy="354" r="24" fill="#00284d" />
      <g transform="translate(133.2 337.2) scale(1.4)" fill="none" stroke="#8ee3ff" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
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
