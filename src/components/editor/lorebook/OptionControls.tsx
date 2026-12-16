import React, { useState } from 'react';
import { ChevronDown } from 'lucide-react';
import { FieldInfoTip } from './FieldInfoTip';

export function OptionCard({
  title,
  summary,
  summaryTone = 'muted',
  aside,
  children,
}: {
  title: string;
  summary?: string;
  summaryTone?: 'muted' | 'accent';
  aside?: React.ReactNode;
  children: React.ReactNode;
}): React.ReactElement {
  const [open, setOpen] = useState(false);

  return (
    <section className="shrink-0 overflow-hidden rounded-xl border border-border bg-surface">
      <div className="flex min-h-14 items-center gap-2 px-3.5 py-2 md:min-h-12 md:px-4">
        {/* Below md the cards fold to their summary line; from md up they stay open. */}
        <button
          type="button"
          onClick={() => setOpen((value) => !value)}
          aria-expanded={open}
          className="flex min-w-0 flex-1 items-center gap-2 text-left touch-manipulation md:pointer-events-none"
        >
          <span className="flex min-w-0 flex-1 flex-col md:flex-row md:items-center md:justify-between md:gap-3">
            <span className="text-sm font-semibold text-fg md:text-[13px]">{title}</span>
            {summary ? (
              <span
                className={`mt-0.5 truncate text-xs md:mt-0 ${
                  summaryTone === 'accent' ? 'font-medium text-accent' : 'text-fg-muted'
                }`}
              >
                {summary}
              </span>
            ) : null}
          </span>
          <ChevronDown
            className={`h-4 w-4 shrink-0 text-fg-muted transition-transform md:hidden ${open ? 'rotate-180' : ''}`}
          />
        </button>
        {aside ? <div className="flex shrink-0 items-center gap-2">{aside}</div> : null}
      </div>
      <div className={open ? 'block' : 'hidden md:block'}>{children}</div>
    </section>
  );
}

export function Switch({
  on,
  label,
  onChange,
}: {
  on: boolean;
  label: string;
  onChange: (next: boolean) => void;
}): React.ReactElement {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={on}
      aria-label={label}
      onClick={() => onChange(!on)}
      className={`relative h-6 w-11 shrink-0 rounded-full transition-colors touch-manipulation md:h-5 md:w-9 ${
        on ? 'bg-accent' : 'bg-border-strong'
      }`}
    >
      <span
        className={`absolute left-0.5 top-0.5 h-5 w-5 rounded-full bg-surface shadow-sm transition-transform md:h-4 md:w-4 ${
          on ? 'translate-x-5 md:translate-x-4' : ''
        }`}
      />
    </button>
  );
}

export function OptionRow({
  label,
  help,
  detail,
  highlighted = false,
  children,
}: {
  label: string;
  help?: string;
  detail?: string;
  highlighted?: boolean;
  children: React.ReactNode;
}): React.ReactElement {
  return (
    <div
      className={`flex min-h-13 items-center justify-between gap-3 border-t border-border/70 px-3.5 py-1.5 md:min-h-11 md:px-4 ${
        highlighted ? 'bg-accent-soft/50' : ''
      }`}
    >
      <div className="min-w-0">
        <div className="flex items-center gap-1.5 text-sm text-fg md:text-[13px]">
          {highlighted ? <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-accent" aria-hidden /> : null}
          <span>{label}</span>
          {help ? <FieldInfoTip text={help} label={`About ${label}`} /> : null}
        </div>
        {detail ? <p className="text-xs text-fg-muted">{detail}</p> : null}
      </div>
      {children}
    </div>
  );
}

export function Segmented<T extends string | number>({
  value,
  options,
  onChange,
  ariaLabel,
  className = '',
}: {
  value: T;
  options: readonly { value: T; label: string }[];
  onChange: (next: T) => void;
  ariaLabel: string;
  className?: string;
}): React.ReactElement {
  return (
    <div role="group" aria-label={ariaLabel} className={`flex gap-0.5 rounded-lg bg-muted p-0.5 ${className}`}>
      {options.map((option) => {
        const active = option.value === value;
        return (
          <button
            key={String(option.value)}
            type="button"
            aria-pressed={active}
            onClick={() => onChange(option.value)}
            className={`min-h-9 min-w-0 flex-1 rounded-md px-1 text-[11px] font-medium whitespace-nowrap transition-colors touch-manipulation sm:text-xs md:min-h-7.5 ${
              active ? 'bg-surface text-accent shadow-sm' : 'text-fg-muted hover:text-fg'
            }`}
          >
            {option.label}
          </button>
        );
      })}
    </div>
  );
}

/** Whole-number field with −/+ for message counts and other small values. */
export function Stepper({
  value,
  placeholder,
  onChange,
  min = 0,
  max,
  ariaLabel,
  highlighted = false,
}: {
  value: number | undefined;
  placeholder?: string;
  onChange: (next: number | undefined) => void;
  min?: number;
  max?: number;
  ariaLabel: string;
  highlighted?: boolean;
}): React.ReactElement {
  const [draft, setDraft] = useState<string | null>(null);
  const clamp = (num: number) => Math.min(max ?? Number.POSITIVE_INFINITY, Math.max(min, num));
  const base = value ?? (placeholder !== undefined && /^\d+$/.test(placeholder) ? Number(placeholder) : min);

  const buttonClass =
    'flex h-11 w-11 shrink-0 items-center justify-center text-lg text-fg-muted transition-colors hover:bg-hover hover:text-fg disabled:opacity-40 touch-manipulation md:h-9 md:w-9';

  return (
    <div
      className={`flex shrink-0 items-center overflow-hidden rounded-xl border bg-bg ${
        highlighted ? 'border-accent' : 'border-border'
      }`}
    >
      <button
        type="button"
        onClick={() => onChange(clamp(base - 1))}
        disabled={value !== undefined && value <= min}
        aria-label={`Decrease ${ariaLabel}`}
        className={buttonClass}
      >
        −
      </button>
      <input
        type="text"
        inputMode="numeric"
        aria-label={ariaLabel}
        value={draft ?? (value === undefined ? '' : String(value))}
        placeholder={placeholder}
        onFocus={() => setDraft(value === undefined ? '' : String(value))}
        onChange={(e) => {
          const text = e.target.value.replace(/[^\d]/g, '');
          setDraft(text);
          if (text === '') return;
          const num = clamp(parseInt(text, 10));
          if (num !== value) onChange(num);
        }}
        onBlur={() => {
          const text = draft ?? '';
          setDraft(null);
          if (text === '') onChange(undefined);
        }}
        className={`h-11 w-12 min-w-0 bg-transparent text-center text-sm font-semibold outline-none placeholder:font-normal placeholder:text-fg-subtle md:h-9 md:w-11 ${
          highlighted ? 'text-accent' : 'text-fg'
        }`}
      />
      <button
        type="button"
        onClick={() => onChange(clamp(base + 1))}
        disabled={value !== undefined && max !== undefined && value >= max}
        aria-label={`Increase ${ariaLabel}`}
        className={buttonClass}
      >
        +
      </button>
    </div>
  );
}
