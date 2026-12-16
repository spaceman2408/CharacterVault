import type {
  LorebookDepthRole,
  LorebookPosition,
  LorebookSelectiveLogic,
} from '../../../db/characterTypes';

export const SELECTIVE_LOGIC_OPTIONS: { value: LorebookSelectiveLogic; label: string }[] = [
  { value: 0, label: 'AND ANY' },
  { value: 1, label: 'NOT ALL' },
  { value: 2, label: 'NOT ANY' },
  { value: 3, label: 'AND ALL' },
];

/** Selective toggle and logic as one control; ANDs and NOTs grouped. */
export const SELECTIVE_CHOICES: { value: 'off' | LorebookSelectiveLogic; label: string }[] = [
  { value: 'off', label: 'Off' },
  { value: 0, label: 'AND ANY' },
  { value: 3, label: 'AND ALL' },
  { value: 2, label: 'NOT ANY' },
  { value: 1, label: 'NOT ALL' },
];

export const DEPTH_ROLE_OPTIONS: { value: LorebookDepthRole; label: string }[] = [
  { value: 0, label: 'System' },
  { value: 1, label: 'User' },
  { value: 2, label: 'Assistant' },
];

export const POSITION_OPTIONS: { value: LorebookPosition; label: string }[] = [
  { value: 'before_char', label: 'Before Character' },
  { value: 'after_char', label: 'After Character' },
  { value: 'before_example', label: 'Before Example Messages' },
  { value: 'after_example', label: 'After Example Messages' },
  { value: 'at_depth', label: 'At Depth' },
];

export const FIELD_CLASS =
  'w-full rounded-xl border border-border bg-bg px-3 py-2.5 text-sm text-fg placeholder:text-fg-subtle outline-none transition-colors focus:border-border-strong focus:ring-2 focus:ring-accent/20';

export const SMALL_LABEL_CLASS = 'mb-1.5 flex items-center gap-1 text-xs font-medium text-fg-muted';

export const CARD_BODY_CLASS =
  'border-t border-border/70 px-3.5 pb-3.5 pt-3 md:border-t-0 md:px-4 md:pb-4 md:pt-0';
