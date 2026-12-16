import React, { useLayoutEffect, useRef, useState } from 'react';
import { ChevronLeft, GitFork, X } from 'lucide-react';
import type {
  LorebookDepthRole,
  LorebookEntry,
  LorebookPosition,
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
import { FIELD_HELP } from './fieldHelp';
import { FieldInfoTip, FieldLabel } from './FieldInfoTip';
import { NumberField } from './NumberField';
import { OptionCard, OptionRow, Segmented, Stepper, Switch } from './OptionControls';
import { TIMING_LABELS } from './bulkEdit';
import { getEntryTiming, isProbabilityOn, TIMING_KEYS, withEntryTiming } from './utils';

function labelOf<T>(options: { value: T; label: string }[], value: T): string {
  return options.find((option) => option.value === value)?.label ?? '';
}

function ProbabilityControl({
  value,
  onCommit,
}: {
  value: number;
  onCommit: (next: number) => void;
}): React.ReactElement {
  const [dragging, setDragging] = useState<number | null>(null);
  const shown = dragging ?? value;
  const commit = () => {
    if (dragging !== null && dragging !== value) onCommit(dragging);
    setDragging(null);
  };

  return (
    <div className={`${CARD_BODY_CLASS} flex items-center gap-3`}>
      <input
        type="range"
        min={0}
        max={100}
        value={shown}
        aria-label="Probability"
        onChange={(e) => setDragging(Number(e.target.value))}
        onPointerUp={commit}
        onKeyUp={commit}
        onBlur={commit}
        className="h-8 min-w-0 flex-1 accent-accent touch-manipulation"
      />
      <div className="flex w-24 shrink-0 items-center gap-1 rounded-xl border border-border bg-bg pr-3 focus-within:ring-2 focus-within:ring-accent/20">
        <NumberField
          value={shown}
          fallback={100}
          min={0}
          max={100}
          ariaLabel="Probability percent"
          onCommit={onCommit}
          className="w-full min-w-0 bg-transparent py-2.5 pl-3 text-sm text-fg outline-none"
        />
        <span className="text-xs text-fg-muted">%</span>
      </div>
    </div>
  );
}

export function EntryOptionsPanel({
  entry,
  entryTitle,
  secondaryKeysInput,
  onSecondaryKeysInputChange,
  onSecondaryKeysBlur,
  onPatch,
  onPositionChange,
  onNameChange,
  egoStats,
  onOpenRecursionMap,
  onClose,
  scrollTopRef,
}: {
  entry: LorebookEntry;
  entryTitle: string;
  secondaryKeysInput: string;
  onSecondaryKeysInputChange: (value: string) => void;
  onSecondaryKeysBlur: () => void;
  onPatch: (patch: Partial<LorebookEntry>) => void;
  onPositionChange: (value: LorebookPosition) => void;
  onNameChange: (value: string) => void;
  egoStats: { triggers: number; triggeredBy: number };
  onOpenRecursionMap: () => void;
  onClose: () => void;
  scrollTopRef: { current: number };
}): React.ReactElement {
  const scrollerRef = useRef<HTMLDivElement>(null);

  useLayoutEffect(() => {
    if (scrollerRef.current) scrollerRef.current.scrollTop = scrollTopRef.current;
  }, [scrollTopRef]);

  const selective = entry.selective ?? false;
  const logic = entry.selectiveLogic ?? 0;
  const position = entry.position || 'before_char';
  const atDepth = position === 'at_depth';
  const order = getEntryOrder(entry);
  const probabilityOn = isProbabilityOn(entry);
  const probability = entry.probability ?? 100;

  const filterCount = entry.secondary_keys?.length ?? 0;
  const triggerSummary = [
    selective
      ? `${labelOf(SELECTIVE_CHOICES, logic)} · ${filterCount} filter key${filterCount === 1 ? '' : 's'}`
      : 'No filter',
    entry.case_sensitive ? 'Case sensitive' : '',
    entry.matchWholeWords ? 'Whole words' : '',
  ]
    .filter(Boolean)
    .join(' · ');
  const placementSummary = [
    atDepth
      ? `At depth ${entry.depth ?? 4} · ${labelOf(DEPTH_ROLE_OPTIONS, entry.role ?? 0)}`
      : labelOf(POSITION_OPTIONS, position),
    `order ${order}`,
  ].join(' · ');
  const timingSummary =
    TIMING_KEYS.filter((key) => getEntryTiming(entry, key) > 0)
      .map((key) => `${TIMING_LABELS[key]} ${getEntryTiming(entry, key)}`)
      .join(' · ') || 'Off';
  const recursionSummary =
    egoStats.triggers === 0 && egoStats.triggeredBy === 0
      ? 'No recursion links'
      : `Triggers ${egoStats.triggers} · Triggered by ${egoStats.triggeredBy}`;

  const secondaryHelp = selective
    ? `${FIELD_HELP.secondaryKeys} ${FIELD_HELP.selectiveLogic[logic]}`
    : `${FIELD_HELP.secondaryKeys} ${FIELD_HELP.selective}`;

  return (
    <div
      id="lorebook-entry-options"
      role="dialog"
      aria-label="Entry options"
      className="fixed inset-0 z-50 flex flex-col overflow-hidden bg-bg md:absolute md:z-30 md:rounded-xl md:border md:border-border md:shadow-xl"
    >
      <div className="flex shrink-0 items-center gap-1 border-b border-border bg-surface px-1 pt-[env(safe-area-inset-top)] md:gap-2 md:px-3">
        <button
          type="button"
          onClick={onClose}
          aria-label="Back to entry"
          className="inline-flex h-11 w-11 items-center justify-center rounded-lg text-fg-muted transition-colors hover:bg-hover hover:text-fg md:hidden touch-manipulation"
        >
          <ChevronLeft className="h-5 w-5" />
        </button>
        <div className="min-w-0 flex-1 py-2">
          <p className="text-sm font-semibold text-fg">Entry options</p>
          <p className="truncate text-xs text-fg-muted md:hidden">{entryTitle}</p>
        </div>
        <button
          type="button"
          onClick={onClose}
          className="mr-1.5 inline-flex min-h-9 items-center gap-1 rounded-lg bg-accent px-3.5 text-sm font-semibold text-accent-fg transition-colors touch-manipulation md:mr-0 md:min-h-8 md:bg-transparent md:px-2 md:text-xs md:font-medium md:text-fg-muted md:hover:bg-hover md:hover:text-fg"
        >
          <X className="hidden h-3.5 w-3.5 md:block" />
          Done
        </button>
      </div>

      <div
        ref={scrollerRef}
        onScroll={(e) => {
          scrollTopRef.current = e.currentTarget.scrollTop;
        }}
        className="@container min-h-0 flex-1 overflow-y-auto overscroll-contain p-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] [-webkit-overflow-scrolling:touch] md:p-4"
      >
        <div className="flex flex-col gap-2.5 md:gap-4 @3xl:flex-row @3xl:items-start">
          <div className="flex min-w-0 flex-1 flex-col gap-2.5 md:gap-4">
            <OptionCard title="Triggers" summary={triggerSummary}>
              <div className={CARD_BODY_CLASS}>
                <FieldLabel help={secondaryHelp} helpLabel="About secondary keys" className={SMALL_LABEL_CLASS}>
                  Secondary keys
                </FieldLabel>
                <Segmented
                  ariaLabel="Selective logic"
                  value={selective ? logic : 'off'}
                  options={SELECTIVE_CHOICES}
                  onChange={(next) =>
                    next === 'off'
                      ? onPatch({ selective: false })
                      : onPatch({ selective: true, selectiveLogic: next })
                  }
                />
                <input
                  type="text"
                  value={secondaryKeysInput}
                  onChange={(e) => onSecondaryKeysInputChange(e.target.value)}
                  onBlur={onSecondaryKeysBlur}
                  placeholder="Filter keys, comma separated"
                  aria-label="Secondary keys"
                  disabled={!selective}
                  className={`${FIELD_CLASS} mt-2 disabled:cursor-not-allowed disabled:opacity-50`}
                />
              </div>
              <OptionRow label="Case sensitive" help={FIELD_HELP.caseSensitive}>
                <Switch
                  label="Case sensitive"
                  on={entry.case_sensitive ?? false}
                  onChange={(next) => onPatch({ case_sensitive: next })}
                />
              </OptionRow>
              <OptionRow label="Match whole words" help={FIELD_HELP.matchWholeWords}>
                <Switch
                  label="Match whole words"
                  on={entry.matchWholeWords ?? false}
                  onChange={(next) => onPatch({ matchWholeWords: next })}
                />
              </OptionRow>
            </OptionCard>

            <OptionCard title="Placement" summary={placementSummary}>
              <div className={`${CARD_BODY_CLASS} space-y-3`}>
                <div className="grid grid-cols-[minmax(0,1fr)_5.5rem] gap-2.5">
                  <div className="min-w-0">
                    <FieldLabel help={FIELD_HELP.position} className={SMALL_LABEL_CLASS}>
                      Position
                    </FieldLabel>
                    <select
                      value={position}
                      onChange={(e) => onPositionChange(e.target.value as LorebookPosition)}
                      aria-label="Position"
                      className={FIELD_CLASS}
                    >
                      {POSITION_OPTIONS.map((opt) => (
                        <option key={opt.value} value={opt.value}>
                          {opt.label}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <FieldLabel help={FIELD_HELP.insertionOrder} helpLabel="About Order" className={SMALL_LABEL_CLASS}>
                      Order
                    </FieldLabel>
                    <NumberField
                      value={order}
                      fallback={0}
                      ariaLabel="Insertion order"
                      onCommit={(insertion_order) => onPatch({ insertion_order })}
                      className={FIELD_CLASS}
                    />
                  </div>
                </div>
                {atDepth && (
                  <div className="grid grid-cols-2 gap-2.5">
                    <div>
                      <FieldLabel help={FIELD_HELP.depth} className={SMALL_LABEL_CLASS}>
                        Depth
                      </FieldLabel>
                      <NumberField
                        value={entry.depth ?? 4}
                        fallback={0}
                        min={0}
                        ariaLabel="Depth"
                        onCommit={(depth) => onPatch({ depth })}
                        className={FIELD_CLASS}
                      />
                    </div>
                    <div>
                      <FieldLabel help={FIELD_HELP.role} className={SMALL_LABEL_CLASS}>
                        Role
                      </FieldLabel>
                      <select
                        value={entry.role ?? 0}
                        onChange={(e) => onPatch({ role: Number(e.target.value) as LorebookDepthRole })}
                        aria-label="Role"
                        className={FIELD_CLASS}
                      >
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
            <OptionCard title="Timing" summary={timingSummary}>
              {TIMING_KEYS.map((key) => {
                const value = getEntryTiming(entry, key);
                return (
                  <OptionRow key={key} label={TIMING_LABELS[key]} help={FIELD_HELP[key]}>
                    <div className="flex items-center gap-2">
                      <span className="text-xs text-fg-muted">msgs</span>
                      <Stepper
                        value={value}
                        ariaLabel={TIMING_LABELS[key]}
                        highlighted={value > 0}
                        onChange={(next) => onPatch({ extensions: withEntryTiming(entry, key, next ?? 0).extensions })}
                      />
                    </div>
                  </OptionRow>
                );
              })}
            </OptionCard>

            <OptionCard
              title="Recursion"
              summary={recursionSummary}
              aside={
                <button
                  type="button"
                  onClick={onOpenRecursionMap}
                  className="inline-flex min-h-9 items-center gap-1 rounded-lg border border-border bg-surface px-2.5 text-xs font-medium text-fg-muted transition-colors hover:bg-hover hover:text-fg touch-manipulation md:min-h-7"
                  title="Open recursion map"
                >
                  <GitFork className="h-3.5 w-3.5" />
                  Map
                </button>
              }
            >
              <OptionRow label="Non-recursable" help={FIELD_HELP.excludeRecursion}>
                <Switch
                  label="Non-recursable"
                  on={entry.excludeRecursion ?? false}
                  onChange={(next) => onPatch({ excludeRecursion: next })}
                />
              </OptionRow>
              <OptionRow label="Prevent further recursion" help={FIELD_HELP.preventRecursion}>
                <Switch
                  label="Prevent further recursion"
                  on={entry.preventRecursion ?? false}
                  onChange={(next) => onPatch({ preventRecursion: next })}
                />
              </OptionRow>
              <OptionRow label="Delay until recursion" help={FIELD_HELP.delayUntilRecursion}>
                <Switch
                  label="Delay until recursion"
                  on={entry.delayUntilRecursion ?? false}
                  onChange={(next) => onPatch({ delayUntilRecursion: next })}
                />
              </OptionRow>
            </OptionCard>

            <OptionCard
              title="Chance"
              summary={probabilityOn ? `${probability}%` : 'Always'}
              aside={
                <>
                  <FieldInfoTip text={FIELD_HELP.probability} label="About Chance" side="left" />
                  <Switch
                    label="Use probability"
                    on={probabilityOn}
                    onChange={(next) => onPatch({ useProbability: next })}
                  />
                </>
              }
            >
              <ProbabilityControl
                value={probability}
                onCommit={(next) =>
                  onPatch({
                    probability: next,
                    useProbability: next < 100 ? true : (entry.useProbability ?? false),
                  })
                }
              />
            </OptionCard>

            <OptionCard
              title="Notes"
              aside={<FieldInfoTip text={FIELD_HELP.internalNotes} label="About Notes" side="left" />}
            >
              <div className={CARD_BODY_CLASS}>
                <input
                  type="text"
                  value={entry.name || ''}
                  onChange={(e) => onNameChange(e.target.value)}
                  placeholder="Not used in output"
                  aria-label="Internal notes"
                  className={FIELD_CLASS}
                />
              </div>
            </OptionCard>
          </div>
        </div>
      </div>
    </div>
  );
}
