import type {
  LorebookDepthRole,
  LorebookEntry,
  LorebookPosition,
  LorebookSelectiveLogic,
} from '../../../db/characterTypes';
import { DEPTH_ROLE_OPTIONS, POSITION_OPTIONS, SELECTIVE_LOGIC_OPTIONS } from './constants';
import {
  isEntryContextEnabled,
  isProbabilityOn,
  TIMING_KEYS,
  withEntryTiming,
  type TimingKey,
} from './utils';

export const BULK_ARM_THRESHOLD = 25;

export const BULK_FLAG_KEYS = [
  'enabled',
  'constant',
  'context',
  'case_sensitive',
  'matchWholeWords',
  'excludeRecursion',
  'preventRecursion',
  'delayUntilRecursion',
  'useProbability',
] as const;
export type BulkFlagKey = (typeof BULK_FLAG_KEYS)[number];

export type BulkGroup = 'status' | 'triggers' | 'placement' | 'timing' | 'recursion' | 'chance';

export const BULK_FLAG_META: Record<BulkFlagKey, { label: string; group: BulkGroup }> = {
  enabled: { label: 'Enabled', group: 'status' },
  constant: { label: 'Constant', group: 'status' },
  context: { label: 'In AI context', group: 'status' },
  case_sensitive: { label: 'Case sensitive', group: 'triggers' },
  matchWholeWords: { label: 'Match whole words', group: 'triggers' },
  excludeRecursion: { label: 'Non-recursable', group: 'recursion' },
  preventRecursion: { label: 'Prevent further recursion', group: 'recursion' },
  delayUntilRecursion: { label: 'Delay until recursion', group: 'recursion' },
  useProbability: { label: 'Use probability', group: 'chance' },
};

export const TIMING_LABELS: Record<TimingKey, string> = {
  sticky: 'Sticky',
  cooldown: 'Cooldown',
  delay: 'Delay',
};

/** Fields left out are kept as they are on each entry. */
export interface BulkPatch {
  flags: Partial<Record<BulkFlagKey, boolean>>;
  selective?: 'off' | LorebookSelectiveLogic;
  position?: LorebookPosition;
  insertionOrder?: number;
  depth?: number;
  role?: LorebookDepthRole;
  timing: Partial<Record<TimingKey, number>>;
  probability?: number;
}

export const EMPTY_BULK_PATCH: BulkPatch = { flags: {}, timing: {} };

export function readBulkFlag(entry: LorebookEntry, key: BulkFlagKey): boolean {
  switch (key) {
    case 'enabled':
      return entry.enabled;
    case 'context':
      return isEntryContextEnabled(entry);
    case 'useProbability':
      return isProbabilityOn(entry);
    default:
      return entry[key] === true;
  }
}

function patchEntry(entry: LorebookEntry, patch: BulkPatch): LorebookEntry {
  let next: LorebookEntry = { ...entry, extensions: { ...(entry.extensions || {}) } };

  for (const key of BULK_FLAG_KEYS) {
    const value = patch.flags[key];
    if (value === undefined) continue;
    if (key === 'context') next.extensions.context_enabled = value;
    else next[key] = value;
  }

  if (patch.selective === 'off') {
    next.selective = false;
  } else if (patch.selective !== undefined) {
    next.selective = true;
    next.selectiveLogic = patch.selective;
  }

  const fromPosition = entry.position ?? 'before_char';
  if (patch.position !== undefined && patch.position !== fromPosition) {
    // A stored SillyTavern slot only round-trips while the curated position is unchanged.
    delete next.extensions._st_position;
    next.position = patch.position;
  }
  if ((next.position ?? 'before_char') === 'at_depth') {
    const movedToDepth = fromPosition !== 'at_depth';
    if (patch.depth !== undefined) next.depth = patch.depth;
    else if (movedToDepth) next.depth = next.depth ?? 4;
    if (patch.role !== undefined) next.role = patch.role;
    else if (movedToDepth) next.role = next.role ?? 0;
  }

  if (patch.insertionOrder !== undefined) next.insertion_order = patch.insertionOrder;

  for (const key of TIMING_KEYS) {
    const value = patch.timing[key];
    if (value !== undefined) next = withEntryTiming(next, key, value);
  }

  if (patch.probability !== undefined) {
    next.probability = patch.probability;
    if (patch.flags.useProbability === undefined && patch.probability < 100) {
      next.useProbability = true;
    }
  }

  return next;
}

export function applyBulkPatch(
  entries: LorebookEntry[],
  ids: Iterable<number>,
  patch: BulkPatch,
): LorebookEntry[] {
  const idSet = new Set(ids);
  if (idSet.size === 0 || describeBulkPatch(patch).length === 0) return entries;
  return entries.map((entry) => (idSet.has(entry.id) ? patchEntry(entry, patch) : entry));
}

function optionLabel<T>(options: { value: T; label: string }[], value: T): string {
  return options.find((option) => option.value === value)?.label ?? String(value);
}

export function describeBulkPatch(patch: BulkPatch): { group: BulkGroup; text: string }[] {
  const changes: { group: BulkGroup; text: string }[] = [];
  for (const key of BULK_FLAG_KEYS) {
    const value = patch.flags[key];
    if (value === undefined) continue;
    const meta = BULK_FLAG_META[key];
    changes.push({ group: meta.group, text: `${meta.label} → ${value ? 'On' : 'Off'}` });
  }
  if (patch.selective !== undefined) {
    const label = patch.selective === 'off' ? 'Off' : optionLabel(SELECTIVE_LOGIC_OPTIONS, patch.selective);
    changes.push({ group: 'triggers', text: `Selective → ${label}` });
  }
  if (patch.position !== undefined) {
    changes.push({ group: 'placement', text: `Position → ${optionLabel(POSITION_OPTIONS, patch.position)}` });
  }
  if (patch.insertionOrder !== undefined) {
    changes.push({ group: 'placement', text: `Order → ${patch.insertionOrder}` });
  }
  if (patch.depth !== undefined) {
    changes.push({ group: 'placement', text: `Depth → ${patch.depth}` });
  }
  if (patch.role !== undefined) {
    changes.push({ group: 'placement', text: `Role → ${optionLabel(DEPTH_ROLE_OPTIONS, patch.role)}` });
  }
  for (const key of TIMING_KEYS) {
    const value = patch.timing[key];
    if (value !== undefined) changes.push({ group: 'timing', text: `${TIMING_LABELS[key]} → ${value}` });
  }
  if (patch.probability !== undefined) {
    changes.push({ group: 'chance', text: `Probability → ${patch.probability}%` });
  }
  return changes;
}

/** The shared value across entries, or undefined when they differ. */
export function commonValue<T>(entries: LorebookEntry[], read: (entry: LorebookEntry) => T): T | undefined {
  if (entries.length === 0) return undefined;
  const first = read(entries[0]);
  return entries.every((entry) => read(entry) === first) ? first : undefined;
}
