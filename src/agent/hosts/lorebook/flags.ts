import type { CharacterBook, LorebookEntry, LorebookPosition } from '../../../db/characterTypes';
import { getEntryTiming, TIMING_KEYS, withEntryTiming } from '../../../components/editor/lorebook/utils';
import { estimateTokens } from '../../../services/AIService';
import { getEntryOrder } from '../../../services/LorebookConverter';
import { parseBoolText } from '../boolText';
import { parseCommaList } from '../commaList';

export const ENTRY_FLAG_KEYS = [
  'enabled',
  'position',
  'depth',
  'insertion_order',
  'secondary_keys',
  'selective',
  'probability',
  'excludeRecursion',
  'preventRecursion',
  'delayUntilRecursion',
  ...TIMING_KEYS,
] as const;

const POSITIONS = new Set<string>([
  'before_char',
  'after_char',
  'before_example',
  'after_example',
  'at_depth',
]);

export type EntryFlagPatch = {
  enabled?: boolean;
  position?: LorebookPosition;
  depth?: number;
  insertion_order?: number;
  secondary_keys?: string[];
  selective?: boolean;
  probability?: number;
  useProbability?: boolean;
  excludeRecursion?: boolean;
  preventRecursion?: boolean;
  delayUntilRecursion?: boolean;
  sticky?: number;
  cooldown?: number;
  delay?: number;
};

export function hasHeader(headers: Record<string, string>, key: string): boolean {
  return Object.prototype.hasOwnProperty.call(headers, key);
}

export function hasAnyFlagHeader(headers: Record<string, string>): boolean {
  return ENTRY_FLAG_KEYS.some((key) => hasHeader(headers, key));
}

/** Keyed by the name in lower case without `_` or `-`. */
const RECURSION_FIELD_ALIASES: Record<string, string> = {
  excluderecursion: 'excludeRecursion',
  nonrecursable: 'excludeRecursion',
  preventrecursion: 'preventRecursion',
  preventfurtherrecursion: 'preventRecursion',
  delayuntilrecursion: 'delayUntilRecursion',
  recursivescanning: 'recursive_scanning',
};

/**
 * Keeps the fields a tool knows. Other spellings of the recursion fields (snake_case,
 * any case, SillyTavern's labels) are renamed to ours, and the exact spelling wins.
 * Only those are matched loosely, so a stray `Name` or `Depth` key never becomes a field.
 */
export function readToolFields(
  headers: Record<string, string>,
  known: readonly string[],
): { headers: Record<string, string>; unknown: string[] } {
  const fields: Record<string, string> = {};
  const unknown: string[] = [];
  for (const [key, value] of Object.entries(headers)) {
    if (known.includes(key)) {
      fields[key] = value;
      continue;
    }
    const alias = RECURSION_FIELD_ALIASES[key.toLowerCase().replace(/[_-]/g, '')];
    if (!alias || !known.includes(alias)) unknown.push(key);
    else if (!hasHeader(headers, alias)) fields[alias] = value;
  }
  return { headers: fields, unknown };
}

export function parseBool(
  raw: string | undefined,
  field: string,
): { ok: true; value: boolean } | { ok: false; message: string } {
  const value = parseBoolText(raw);
  if (value == null) return { ok: false, message: `error: ${field} must be true or false` };
  return { ok: true, value };
}

function parseIntValue(
  raw: string,
  field: string,
  opts: { min?: number; max?: number } = {},
): { ok: true; value: number } | { ok: false; message: string } {
  const trimmed = raw.trim();
  if (!/^-?\d+$/.test(trimmed)) {
    return { ok: false, message: `error: ${field} must be an integer` };
  }
  const value = Number(trimmed);
  if (opts.min != null && value < opts.min) {
    return { ok: false, message: `error: ${field} must be >= ${opts.min}` };
  }
  if (opts.max != null && value > opts.max) {
    return { ok: false, message: `error: ${field} must be <= ${opts.max}` };
  }
  return { ok: true, value };
}

export function parseEntryFlags(
  headers: Record<string, string>,
): { patch: EntryFlagPatch } | { error: string } {
  const patch: EntryFlagPatch = {};

  if (hasHeader(headers, 'enabled')) {
    const parsed = parseBool(headers.enabled, 'enabled');
    if (!parsed.ok) return { error: parsed.message };
    patch.enabled = parsed.value;
  }

  if (hasHeader(headers, 'position')) {
    const position = (headers.position ?? '').trim();
    if (!POSITIONS.has(position)) {
      return {
        error:
          'error: position must be before_char, after_char, before_example, after_example, or at_depth',
      };
    }
    patch.position = position as LorebookPosition;
  }

  if (hasHeader(headers, 'depth')) {
    const parsed = parseIntValue(headers.depth, 'depth', { min: 0 });
    if (!parsed.ok) return { error: parsed.message };
    patch.depth = parsed.value;
  }

  if (hasHeader(headers, 'insertion_order')) {
    const parsed = parseIntValue(headers.insertion_order, 'insertion_order');
    if (!parsed.ok) return { error: parsed.message };
    patch.insertion_order = parsed.value;
  }

  if (hasHeader(headers, 'secondary_keys')) {
    patch.secondary_keys = parseCommaList(headers.secondary_keys ?? '');
  }

  if (hasHeader(headers, 'selective')) {
    const parsed = parseBool(headers.selective, 'selective');
    if (!parsed.ok) return { error: parsed.message };
    patch.selective = parsed.value;
  } else if (patch.secondary_keys && patch.secondary_keys.length > 0) {
    patch.selective = true;
  }

  if (hasHeader(headers, 'probability')) {
    const parsed = parseIntValue(headers.probability, 'probability', { min: 0, max: 100 });
    if (!parsed.ok) return { error: parsed.message };
    patch.probability = parsed.value;
    patch.useProbability = true;
  }

  if (hasHeader(headers, 'excludeRecursion')) {
    const parsed = parseBool(headers.excludeRecursion, 'excludeRecursion');
    if (!parsed.ok) return { error: parsed.message };
    patch.excludeRecursion = parsed.value;
  }

  if (hasHeader(headers, 'preventRecursion')) {
    const parsed = parseBool(headers.preventRecursion, 'preventRecursion');
    if (!parsed.ok) return { error: parsed.message };
    patch.preventRecursion = parsed.value;
  }

  if (hasHeader(headers, 'delayUntilRecursion')) {
    const parsed = parseBool(headers.delayUntilRecursion, 'delayUntilRecursion');
    if (!parsed.ok) return { error: parsed.message };
    patch.delayUntilRecursion = parsed.value;
  }

  for (const key of TIMING_KEYS) {
    if (!hasHeader(headers, key)) continue;
    const parsed = parseIntValue(headers[key], key, { min: 0 });
    if (!parsed.ok) return { error: parsed.message };
    patch[key] = parsed.value;
  }

  return { patch };
}

export function applyEntryFlagPatch(entry: LorebookEntry, patch: EntryFlagPatch): LorebookEntry {
  if (Object.keys(patch).length === 0) return entry;
  let next: LorebookEntry = { ...entry };
  if (patch.enabled !== undefined) next.enabled = patch.enabled;
  if (patch.position !== undefined) next.position = patch.position;
  if (patch.depth !== undefined) next.depth = patch.depth;
  if (patch.insertion_order !== undefined) next.insertion_order = patch.insertion_order;
  if (patch.secondary_keys !== undefined) next.secondary_keys = patch.secondary_keys;
  if (patch.selective !== undefined) next.selective = patch.selective;
  if (patch.probability !== undefined) next.probability = patch.probability;
  if (patch.useProbability !== undefined) next.useProbability = patch.useProbability;
  applyBoolFlag(next, 'excludeRecursion', patch.excludeRecursion);
  applyBoolFlag(next, 'preventRecursion', patch.preventRecursion);
  applyBoolFlag(next, 'delayUntilRecursion', patch.delayUntilRecursion);
  if (next.position === 'at_depth' && next.depth == null) next.depth = 4;
  for (const key of TIMING_KEYS) {
    const value = patch[key];
    if (value !== undefined && getEntryTiming(next, key) !== value) next = withEntryTiming(next, key, value);
  }
  return next;
}

function applyBoolFlag(
  entry: LorebookEntry,
  key: 'excludeRecursion' | 'preventRecursion' | 'delayUntilRecursion',
  value: boolean | undefined,
): void {
  if (value === undefined || Boolean(entry[key]) === value) return;
  // Off is stored as false, never deleted: normalizeCardBook refills a missing flag from the card's extensions.
  entry[key] = value;
}

export function formatEntryFlagLines(entry: LorebookEntry): string[] {
  const lines: string[] = [];
  if (entry.enabled === false) lines.push('enabled: false');
  if (entry.constant) lines.push('constant: true');
  if (entry.secondary_keys?.length) {
    lines.push(`secondary_keys: ${entry.secondary_keys.join(', ')}`);
  }
  if (entry.selective) lines.push('selective: true');
  if (entry.position && entry.position !== 'before_char') {
    lines.push(`position: ${entry.position}`);
  }
  if (entry.position === 'at_depth') {
    lines.push(`depth: ${entry.depth ?? 4}`);
  }
  const order = getEntryOrder(entry);
  if (order !== 0) {
    lines.push(`insertion_order: ${order}`);
  }
  if (entry.probability != null && (entry.useProbability === true || entry.probability < 100)) {
    lines.push(`probability: ${entry.probability}`);
  }
  if (entry.excludeRecursion) lines.push('excludeRecursion: true');
  if (entry.preventRecursion) lines.push('preventRecursion: true');
  if (entry.delayUntilRecursion) lines.push('delayUntilRecursion: true');
  for (const key of TIMING_KEYS) {
    const value = getEntryTiming(entry, key);
    if (value > 0) lines.push(`${key}: ${value}`);
  }
  return lines;
}

const ECHOED_FIELDS = [
  'constant',
  'enabled',
  'position',
  'depth',
  'insertion_order',
  'selective',
  'probability',
  'excludeRecursion',
  'preventRecursion',
  'delayUntilRecursion',
  ...TIMING_KEYS,
] as const;
type EchoedField = (typeof ECHOED_FIELDS)[number];

function echoedValue(entry: LorebookEntry, field: EchoedField): string {
  switch (field) {
    case 'constant':
      return String(entry.constant === true);
    case 'enabled':
      return String(entry.enabled !== false);
    case 'position':
      return entry.position ?? 'before_char';
    case 'depth':
      return String(entry.depth ?? 4);
    case 'insertion_order':
      return String(getEntryOrder(entry));
    case 'selective':
      return String(entry.selective === true);
    case 'probability':
      return String(entry.probability ?? 100);
    case 'sticky':
    case 'cooldown':
    case 'delay':
      return String(getEntryTiming(entry, field));
    default:
      return String(entry[field] === true);
  }
}

/**
 * Stored values of the fields a write sent, plus the two it can set without being asked:
 * depth when position becomes at_depth, and selective when secondary_keys is sent.
 */
export function formatSentFields(entry: LorebookEntry, headers: Record<string, string>): string {
  const implied: Partial<Record<EchoedField, boolean>> = {
    depth: hasHeader(headers, 'position') && entry.position === 'at_depth',
    selective: hasHeader(headers, 'secondary_keys'),
  };
  return ECHOED_FIELDS.filter((field) => hasHeader(headers, field) || implied[field])
    .map((field) => `${field}: ${echoedValue(entry, field)}`)
    .join(', ');
}

export function formatEntryFlagSuffix(entry: LorebookEntry): string {
  const parts: string[] = [`${estimateTokens(entry.content ?? '')} tokens`];
  if (entry.enabled === false) parts.push('disabled');
  if (entry.constant) parts.push('constant');
  const order = getEntryOrder(entry);
  if (order !== 0) {
    parts.push(`order ${order}`);
  }
  if (entry.position && entry.position !== 'before_char') {
    parts.push(
      entry.position === 'at_depth' ? `at_depth ${entry.depth ?? 4}` : entry.position,
    );
  }
  if (entry.probability != null && entry.probability < 100) {
    parts.push(`prob ${entry.probability}`);
  }
  if (entry.secondary_keys?.length) {
    parts.push(`filter: ${entry.secondary_keys.join(', ')}`);
  }
  if (entry.excludeRecursion) parts.push('excludeRecursion');
  if (entry.preventRecursion) parts.push('preventRecursion');
  if (entry.delayUntilRecursion) parts.push('delayUntilRecursion');
  for (const key of TIMING_KEYS) {
    const value = getEntryTiming(entry, key);
    if (value > 0) parts.push(`${key} ${value}`);
  }
  return parts.join(', ');
}

/** Unset counts as off, as in the editor's checkbox and in test_keys. */
export function recursiveScanningLabel(book: CharacterBook): 'on' | 'off' {
  return book.recursive_scanning === true ? 'on' : 'off';
}

export function formatBookSettings(book: CharacterBook): string {
  const name = book.name?.trim();
  const description = book.description ?? '';
  const parts = [
    name ? `name: ${name}` : null,
    description ? `description: ${estimateTokens(description)} tokens` : null,
    `scan_depth: ${book.scan_depth ?? '(default)'}`,
    `token_budget: ${book.token_budget ?? '(default)'}`,
    `recursive_scanning: ${recursiveScanningLabel(book)}`,
  ].filter((part): part is string => part != null);
  return `Book settings: ${parts.join('; ')}`;
}

export function parseBookSettings(
  headers: Record<string, string>,
  body: string,
):
  | { patch: Partial<Pick<CharacterBook, 'name' | 'description' | 'scan_depth' | 'token_budget' | 'recursive_scanning'>> }
  | { error: string } {
  const patch: Partial<
    Pick<CharacterBook, 'name' | 'description' | 'scan_depth' | 'token_budget' | 'recursive_scanning'>
  > = {};

  if (hasHeader(headers, 'name')) patch.name = headers.name ?? '';

  if (hasHeader(headers, 'description')) {
    patch.description = headers.description ?? '';
  } else if (body.trim()) {
    patch.description = body;
  }

  if (hasHeader(headers, 'scan_depth')) {
    const parsed = parseIntValue(headers.scan_depth, 'scan_depth', { min: 0 });
    if (!parsed.ok) return { error: parsed.message };
    patch.scan_depth = parsed.value;
  }

  if (hasHeader(headers, 'token_budget')) {
    const parsed = parseIntValue(headers.token_budget, 'token_budget', { min: 0 });
    if (!parsed.ok) return { error: parsed.message };
    patch.token_budget = parsed.value;
  }

  if (hasHeader(headers, 'recursive_scanning')) {
    const parsed = parseBool(headers.recursive_scanning, 'recursive_scanning');
    if (!parsed.ok) return { error: parsed.message };
    patch.recursive_scanning = parsed.value;
  }

  if (Object.keys(patch).length === 0) {
    return { error: 'error: nothing to update' };
  }
  return { patch };
}
