import React, { useState } from 'react';
import { ChevronLeft } from 'lucide-react';
import type {
  LorebookDepthRole,
  LorebookEntry,
  LorebookPosition,
  LorebookSelectiveLogic,
} from '../../../db/characterTypes';
import { getEntryOrder } from '../../../services/LorebookConverter';
import {
  CARD_BODY_CLASS,
  DEPTH_ROLE_OPTIONS,
  FIELD_CLASS,
  POSITION_OPTIONS,
  SELECTIVE_CHOICES,
  SMALL_LABEL_CLASS,
} from './constants';
import { OptionCard, OptionRow, Segmented, Stepper } from './OptionControls';
import {
  BULK_ARM_THRESHOLD,
  BULK_FLAG_META,
  commonValue,
  describeBulkPatch,
  readBulkFlag,
  TIMING_LABELS,
  type BulkFlagKey,
  type BulkGroup,
  type BulkPatch,
} from './bulkEdit';
import { entryDisplayName } from './recursionGraph';
import { getEntryTiming, TIMING_KEYS } from './utils';

const TRI_OPTIONS = [
  { value: 'keep', label: 'Keep' },
  { value: 'on', label: 'On' },
  { value: 'off', label: 'Off' },
] as const;

type SelectiveChoice = 'keep' | 'off' | LorebookSelectiveLogic;
const SELECTIVE_BULK_CHOICES: { value: SelectiveChoice; label: string }[] = [
  { value: 'keep', label: 'Keep' },
  ...SELECTIVE_CHOICES,
];

function labelOf<T>(options: { value: T; label: string }[], value: T | undefined): string | undefined {
  return options.find((option) => option.value === value)?.label;
}

function BulkNumberField({
  value,
  placeholder,
  onChange,
  min,
  max,
  ariaLabel,
  suffix,
}: {
  value: number | undefined;
  placeholder: string;
  onChange: (next: number | undefined) => void;
  min?: number;
  max?: number;
  ariaLabel: string;
  suffix?: string;
}): React.ReactElement {
  const [draft, setDraft] = useState<string | null>(null);
  const allowNegative = min === undefined || min < 0;

  return (
    <div
      className={`flex items-center gap-1 rounded-xl border bg-bg pr-3 focus-within:ring-2 focus-within:ring-accent/20 ${
        value !== undefined ? 'border-accent' : 'border-border'
      }`}
    >
      <input
        type="text"
        inputMode="numeric"
        aria-label={ariaLabel}
        placeholder={placeholder}
        value={draft ?? (value === undefined ? '' : String(value))}
        onChange={(e) => {
          let text = e.target.value.replace(allowNegative ? /[^\d-]/g : /[^\d]/g, '');
          text = text.replace(/(?!^)-/g, '');
          setDraft(text);
          const num = parseInt(text, 10);
          if (Number.isNaN(num)) {
            onChange(undefined);
            return;
          }
          onChange(Math.min(max ?? Number.POSITIVE_INFINITY, Math.max(min ?? Number.NEGATIVE_INFINITY, num)));
        }}
        onBlur={() => setDraft(null)}
        className="w-full min-w-0 bg-transparent py-2.5 pl-3 text-sm text-fg outline-none placeholder:text-fg-subtle"
      />
      {suffix ? <span className="text-xs text-fg-muted">{suffix}</span> : null}
    </div>
  );
}

export function LorebookBulkEditor({
  selectedEntries,
  patch,
  onPatchChange,
  applyArmed,
  onApply,
  onDiscard,
  onBack,
}: {
  selectedEntries: LorebookEntry[];
  patch: BulkPatch;
  onPatchChange: (patch: BulkPatch) => void;
  applyArmed: boolean;
  onApply: () => void;
  onDiscard: () => void;
  onBack: () => void;
}): React.ReactElement {
  const entries = selectedEntries;
  const n = entries.length;
  const noun = n === 1 ? 'entry' : 'entries';
  const changes = describeBulkPatch(patch);
  const staged = (group: BulkGroup) =>
    changes
      .filter((change) => change.group === group)
      .map((change) => change.text)
      .join(' · ');
  const onCount = (flag: BulkFlagKey) => entries.filter((entry) => readBulkFlag(entry, flag)).length;

  const setFlag = (flag: BulkFlagKey, next: 'keep' | 'on' | 'off') => {
    const flags = { ...patch.flags };
    if (next === 'keep') delete flags[flag];
    else flags[flag] = next === 'on';
    onPatchChange({ ...patch, flags });
  };

  const flagRow = (flag: BulkFlagKey) => {
    const on = onCount(flag);
    const value = patch.flags[flag];
    return (
      <OptionRow
        key={flag}
        label={BULK_FLAG_META[flag].label}
        detail={on === n ? 'All on' : on === 0 ? 'All off' : `${on} of ${n} on`}
        highlighted={value !== undefined}
      >
        <Segmented
          ariaLabel={BULK_FLAG_META[flag].label}
          value={value === undefined ? 'keep' : value ? 'on' : 'off'}
          options={TRI_OPTIONS}
          onChange={(next) => setFlag(flag, next)}
          className="w-40 shrink-0"
        />
      </OptionRow>
    );
  };

  const cardSummary = (group: BulkGroup, idle: string) => {
    const text = staged(group);
    return text ? { summary: text, summaryTone: 'accent' as const } : { summary: idle };
  };

  const commonSelective = commonValue<'off' | LorebookSelectiveLogic>(entries, (entry) =>
    entry.selective ? (entry.selectiveLogic ?? 0) : 'off',
  );
  const commonPosition = commonValue(entries, (entry) => entry.position ?? 'before_char');
  const commonOrder = commonValue(entries, getEntryOrder);
  const commonDepth = commonValue(entries, (entry) => entry.depth ?? 4);
  const commonRole = commonValue(entries, (entry) => entry.role ?? 0);
  const commonProbability = commonValue(entries, (entry) => entry.probability ?? 100);
  const showDepth =
    patch.position === 'at_depth' ||
    (patch.position === undefined && entries.some((entry) => entry.position === 'at_depth'));

  const timingIdle =
    TIMING_KEYS.map((key) => {
      const value = commonValue(entries, (entry) => getEntryTiming(entry, key));
      if (value === 0) return '';
      return value === undefined ? `${TIMING_LABELS[key]} mixed` : `${TIMING_LABELS[key]} ${value}`;
    })
      .filter(Boolean)
      .join(' · ') || 'Off';

  const applyLabel = applyArmed
    ? 'Confirm apply'
    : n > BULK_ARM_THRESHOLD
      ? `Apply to ${n} entries…`
      : `Apply to ${n} ${noun}`;

  return (
    <div className="flex min-h-0 flex-1 flex-col overflow-hidden">
      <div className="flex min-h-15 shrink-0 items-center gap-2 border-b border-border px-1 py-1.5 sm:px-4 md:px-6">
        <button
          type="button"
          onClick={onBack}
          aria-label="Back to entry list"
          className="inline-flex h-11 w-11 items-center justify-center rounded-lg text-fg-muted transition-colors hover:bg-hover hover:text-fg md:hidden touch-manipulation"
        >
          <ChevronLeft className="h-5 w-5" />
        </button>
        <div className="min-w-0 flex-1">
          <p className="text-sm font-semibold text-fg">
            <span className="md:hidden">Edit {n} {noun}</span>
            <span className="hidden md:inline">Bulk edit · {n} {noun}</span>
          </p>
          <p className="truncate text-xs text-fg-muted">
            {n > 0 ? entries.map(entryDisplayName).join(', ') : 'No entries selected'}
          </p>
        </div>
      </div>

      {n === 0 ? (
        <div className="flex min-h-0 flex-1 items-center justify-center bg-bg px-6 text-center text-sm text-fg-muted">
          Select entries to edit them together.
        </div>
      ) : (
        <div className="@container min-h-0 flex-1 overflow-y-auto overscroll-contain bg-bg p-3 [-webkit-overflow-scrolling:touch] md:p-4">
          <div className="flex flex-col gap-2.5 md:gap-4 @3xl:flex-row @3xl:items-start">
            <div className="flex min-w-0 flex-1 flex-col gap-2.5 md:gap-4">
              <OptionCard
                title="Status"
                {...cardSummary(
                  'status',
                  `Enabled ${onCount('enabled')} of ${n} · Constant ${onCount('constant')} of ${n}`,
                )}
              >
                {(['enabled', 'constant', 'context'] as const).map(flagRow)}
              </OptionCard>

              <OptionCard
                title="Triggers"
                {...cardSummary(
                  'triggers',
                  commonSelective === undefined
                    ? 'Mixed logic'
                    : commonSelective === 'off'
                      ? 'No filter'
                      : (labelOf(SELECTIVE_CHOICES, commonSelective) ?? ''),
                )}
              >
                <div className={CARD_BODY_CLASS}>
                  <p className={SMALL_LABEL_CLASS}>Selective logic</p>
                  <Segmented
                    ariaLabel="Selective logic"
                    value={patch.selective ?? 'keep'}
                    options={SELECTIVE_BULK_CHOICES}
                    onChange={(next) =>
                      onPatchChange({ ...patch, selective: next === 'keep' ? undefined : next })
                    }
                    className="flex-wrap sm:flex-nowrap [&>button]:basis-[30%] sm:[&>button]:basis-0"
                  />
                </div>
                {(['case_sensitive', 'matchWholeWords'] as const).map(flagRow)}
              </OptionCard>

              <OptionCard
                title="Placement"
                {...cardSummary(
                  'placement',
                  commonPosition === undefined ? 'Mixed positions' : (labelOf(POSITION_OPTIONS, commonPosition) ?? ''),
                )}
              >
                <div className={`${CARD_BODY_CLASS} space-y-3`}>
                  <div className="grid grid-cols-[minmax(0,1fr)_5.5rem] gap-2.5">
                    <div className="min-w-0">
                      <p className={SMALL_LABEL_CLASS}>Position</p>
                      <select
                        value={patch.position ?? ''}
                        onChange={(e) =>
                          onPatchChange({
                            ...patch,
                            position: e.target.value ? (e.target.value as LorebookPosition) : undefined,
                          })
                        }
                        aria-label="Position"
                        className={`${FIELD_CLASS} ${patch.position !== undefined ? 'border-accent' : ''}`}
                      >
                        <option value="">
                          Keep ({labelOf(POSITION_OPTIONS, commonPosition) ?? 'mixed'})
                        </option>
                        {POSITION_OPTIONS.map((opt) => (
                          <option key={opt.value} value={opt.value}>
                            {opt.label}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <p className={SMALL_LABEL_CLASS}>Order</p>
                      <BulkNumberField
                        value={patch.insertionOrder}
                        placeholder={commonOrder === undefined ? 'Mixed' : String(commonOrder)}
                        ariaLabel="Insertion order"
                        onChange={(insertionOrder) => onPatchChange({ ...patch, insertionOrder })}
                      />
                    </div>
                  </div>
                  {showDepth && (
                    <div className="grid grid-cols-2 gap-2.5">
                      <div>
                        <p className={SMALL_LABEL_CLASS}>Depth</p>
                        <BulkNumberField
                          value={patch.depth}
                          placeholder={commonDepth === undefined ? 'Mixed' : String(commonDepth)}
                          min={0}
                          ariaLabel="Depth"
                          onChange={(depth) => onPatchChange({ ...patch, depth })}
                        />
                      </div>
                      <div>
                        <p className={SMALL_LABEL_CLASS}>Role</p>
                        <select
                          value={patch.role ?? ''}
                          onChange={(e) =>
                            onPatchChange({
                              ...patch,
                              role: e.target.value === '' ? undefined : (Number(e.target.value) as LorebookDepthRole),
                            })
                          }
                          aria-label="Role"
                          className={`${FIELD_CLASS} ${patch.role !== undefined ? 'border-accent' : ''}`}
                        >
                          <option value="">
                            Keep{commonRole === undefined ? '' : ` (${labelOf(DEPTH_ROLE_OPTIONS, commonRole ?? 0)})`}
                          </option>
                          {DEPTH_ROLE_OPTIONS.map((opt) => (
                            <option key={opt.value} value={opt.value}>
                              {opt.label}
                            </option>
                          ))}
                        </select>
                      </div>
                    </div>
                  )}
                </div>
              </OptionCard>
            </div>

            <div className="flex min-w-0 flex-1 flex-col gap-2.5 md:gap-4">
              <OptionCard title="Timing" {...cardSummary('timing', timingIdle)}>
                {TIMING_KEYS.map((key) => {
                  const value = patch.timing[key];
                  const current = commonValue(entries, (entry) => getEntryTiming(entry, key));
                  return (
                    <OptionRow key={key} label={TIMING_LABELS[key]} highlighted={value !== undefined}>
                      <div className="flex items-center gap-2">
                        <span className="text-xs text-fg-muted">msgs</span>
                        <Stepper
                          value={value}
                          placeholder={current === undefined ? 'Mixed' : String(current)}
                          ariaLabel={TIMING_LABELS[key]}
                          highlighted={value !== undefined}
                          onChange={(next) => {
                            const timing = { ...patch.timing };
                            if (next === undefined) delete timing[key];
                            else timing[key] = next;
                            onPatchChange({ ...patch, timing });
                          }}
                        />
                      </div>
                    </OptionRow>
                  );
                })}
              </OptionCard>

              <OptionCard
                title="Recursion"
                {...cardSummary(
                  'recursion',
                  `Non-recursable ${onCount('excludeRecursion')} of ${n} · Prevent ${onCount('preventRecursion')} of ${n}`,
                )}
                aside={
                  <button
                    type="button"
                    onClick={() =>
                      onPatchChange({
                        ...patch,
                        flags: { ...patch.flags, excludeRecursion: true, preventRecursion: true },
                      })
                    }
                    title="Non-recursable and Prevent further recursion on"
                    className="inline-flex min-h-9 items-center rounded-lg border border-border bg-surface px-2.5 text-xs font-medium text-fg-muted transition-colors hover:bg-hover hover:text-fg touch-manipulation md:min-h-7"
                  >
                    Isolate
                  </button>
                }
              >
                {(['excludeRecursion', 'preventRecursion', 'delayUntilRecursion'] as const).map(flagRow)}
              </OptionCard>

              <OptionCard title="Chance" {...cardSummary('chance', `Use % ${onCount('useProbability')} of ${n}`)}>
                {flagRow('useProbability')}
                <OptionRow label="Probability" highlighted={patch.probability !== undefined}>
                  <div className="w-28 shrink-0">
                    <BulkNumberField
                      value={patch.probability}
                      placeholder={commonProbability === undefined ? 'Mixed' : String(commonProbability)}
                      min={0}
                      max={100}
                      suffix="%"
                      ariaLabel="Probability"
                      onChange={(probability) => onPatchChange({ ...patch, probability })}
                    />
                  </div>
                </OptionRow>
              </OptionCard>
            </div>
          </div>
        </div>
      )}

      {n > 0 && (
      <div className="flex shrink-0 flex-wrap items-center gap-2 border-t border-border bg-surface px-3 py-2.5 pb-[max(0.625rem,env(safe-area-inset-bottom))] sm:px-4 md:px-6">
        <p className="shrink-0 text-sm font-semibold text-fg" aria-live="polite">
          {changes.length === 0 ? 'No changes' : `${changes.length} change${changes.length === 1 ? '' : 's'}`}
        </p>
        <div className="hidden min-w-0 flex-1 gap-1.5 overflow-hidden md:flex">
          {changes.map((change) => (
            <span
              key={change.text}
              className="shrink-0 rounded-full bg-accent-soft px-2.5 py-1 text-xs font-medium text-accent"
            >
              {change.text}
            </span>
          ))}
        </div>
        <button
          type="button"
          onClick={onDiscard}
          disabled={changes.length === 0}
          className="ml-auto min-h-9 rounded-lg px-3 text-sm font-medium text-fg-muted transition-colors hover:bg-hover hover:text-fg disabled:pointer-events-none disabled:opacity-40 touch-manipulation"
        >
          Discard
        </button>
        <button
          type="button"
          onClick={onApply}
          disabled={changes.length === 0}
          className={`min-h-11 w-full rounded-xl px-4 text-sm font-semibold transition-opacity disabled:pointer-events-none disabled:opacity-40 touch-manipulation md:min-h-9 md:w-auto md:rounded-lg ${
            applyArmed ? 'bg-warning text-fg-inverse' : 'bg-accent text-accent-fg hover:opacity-90'
          }`}
        >
          {applyLabel}
        </button>
      </div>
      )}
    </div>
  );
}
