import type { CharacterBook, LorebookEntry } from '../../../db/characterTypes';
import { getEntryTiming, TIMING_KEYS } from '../../../components/editor/lorebook/utils';
import type { ActionResult, ParsedAction } from '../../core/types';
import { parseCommaList } from '../commaList';
import { parseReplaceAll, replaceText, replacementText, searchText } from '../replaceText';
import {
  applyBookReplacements,
  collectBookTargets,
  formatReplaceAcross,
  replaceAcrossTargets,
  searchTargets,
} from '../search';
import { formatBookAudit } from './audit';
import { formatEntryCatalog } from './catalog';
import { entryName } from '../../../utils/lorebookEntryName';
import { formatKeyTest } from './keyTest';
import { entryLabel, formatRecursionMap, neverActivatesReason } from './recursion';
import {
  applyEntryFlagPatch,
  ENTRY_FLAG_KEYS,
  formatBookSettings,
  formatEntryFlagLines,
  formatSentFields,
  hasAnyFlagHeader,
  hasHeader,
  parseBookSettings,
  parseBool,
  parseEntryFlags,
  readToolFields,
  recursiveScanningLabel,
} from './flags';

export const LOREBOOK_TOOL_NAMES = [
  'list_entries',
  'read_entry',
  'add_entry',
  'update_entry',
  'replace_in_entry',
  'delete_entry',
  'search',
  'replace_across',
  'audit_book',
  'read_recursion',
  'test_keys',
  'update_book_settings',
  'suggest_names',
  'suggest_places',
] as const;
export type LorebookToolName = (typeof LOREBOOK_TOOL_NAMES)[number];

export const MAX_NEW_ENTRIES_PER_RUN = 50;
export const MAX_UPDATES_PER_RUN = 150;
export const MAX_DELETES_PER_RUN = 50;

const ADD_ENTRY_FIELDS: readonly string[] = ['name', 'keys', 'constant', ...ENTRY_FLAG_KEYS];
const UPDATE_ENTRY_FIELDS: readonly string[] = ['id', ...ADD_ENTRY_FIELDS];
const BOOK_SETTING_FIELDS: readonly string[] = [
  'name',
  'description',
  'scan_depth',
  'token_budget',
  'recursive_scanning',
];
const MAX_NOTE_ITEMS = 6;

function formatNoteList(items: string[]): string {
  const extra = items.length - MAX_NOTE_ITEMS;
  return `${items.slice(0, MAX_NOTE_ITEMS).join(', ')}${extra > 0 ? `, …+${extra}` : ''}`;
}

/** `parseOkEntry` in ui/formatToolEvent.ts keeps these notes out of the chat row; keep their wording in step. */
function noteEntryState(
  result: ActionResult,
  entry: LorebookEntry | undefined,
  headers: Record<string, string>,
  changed: boolean,
  recursiveScanning: boolean,
): ActionResult {
  if (!result.ok || !entry) return result;
  const sent = formatSentFields(entry, headers);
  const notes = [changed ? (sent ? `now ${sent}` : '') : sent ? `no change, already ${sent}` : 'no change'];
  const sentDelayField = ['excludeRecursion', 'delayUntilRecursion', 'constant'].some((key) => hasHeader(headers, key));
  const never = sentDelayField ? neverActivatesReason(entry, recursiveScanning) : null;
  if (never) notes.push(`warning: ${never}`);
  const suffix = notes
    .filter(Boolean)
    .map((note) => ` — ${note}`)
    .join('');
  return suffix ? { ...result, message: `${result.message}${suffix}` } : result;
}

/** Turning recursive_scanning off strands delayed entries that only a recursive pass could reach. */
function noteStrandedEntries(book: CharacterBook, headers: Record<string, string>): string {
  if (!hasHeader(headers, 'recursive_scanning') || recursiveScanningLabel(book) === 'on') return '';
  const stranded = (book.entries ?? []).filter(
    (entry) => neverActivatesReason(entry, false) && !neverActivatesReason(entry, true),
  );
  if (stranded.length === 0) return '';
  return ` — warning: delayUntilRecursion entries never activate while recursive_scanning is off: ${formatNoteList(
    stranded.map(entryLabel),
  )}`;
}

function noteUnknownFields(result: ActionResult, unknown: string[]): ActionResult {
  if (unknown.length === 0) return result;
  return { ...result, message: `${result.message} — ignored unknown fields: ${formatNoteList(unknown)}` };
}

export { parseCommaList };

function parseConstant(
  headers: Record<string, string>,
  fallback: boolean,
): { ok: true; value: boolean } | { ok: false; message: string } {
  return hasHeader(headers, 'constant') ? parseBool(headers.constant, 'constant') : { ok: true, value: fallback };
}

export function nextAvailableEntryId(entries: LorebookEntry[], reservedIds: ReadonlySet<number> = new Set()): number {
  const usedIds = new Set([...reservedIds, ...entries.map((entry) => entry.id)]);
  let id = 0;
  while (usedIds.has(id)) id += 1;
  return id;
}

export function entryDisplayName(action: ParsedAction): string {
  return (action.headers.name ?? '').trim() || parseCommaList(action.headers.keys)[0] || '';
}

export function findEntryByName(
  entries: LorebookEntry[],
  name: string,
): LorebookEntry | undefined {
  const needle = name.trim().toLowerCase();
  if (!needle) return undefined;
  return entries.find((entry) => entryName(entry).toLowerCase() === needle);
}

export function parseEntryId(raw: string | undefined): number | null {
  if (!raw) return null;
  const trimmed = raw.trim().replace(/^#/, '');
  if (!/^\d+$/.test(trimmed)) return null;
  const id = Number(trimmed);
  if (!Number.isInteger(id) || id < 0) return null;
  return id;
}

export function findEntryById(
  entries: LorebookEntry[],
  id: number,
): LorebookEntry | undefined {
  return entries.find((entry) => entry.id === id);
}

export function formatEntryRead(entry: LorebookEntry): string {
  const name = entryName(entry) || '(unnamed)';
  const keys = entry.keys?.length ? entry.keys.join(', ') : '(none)';
  const lines = [`#${entry.id} ${name}`, `keys: ${keys}`, ...formatEntryFlagLines(entry)];
  lines.push('---', entry.content ?? '');
  return lines.join('\n');
}

export function createBlankLorebookEntry(id: number): LorebookEntry {
  return {
    id,
    keys: [],
    content: '',
    extensions: { context_enabled: false },
    enabled: true,
    case_sensitive: false,
    name: '',
    priority: 0,
    position: 'before_char',
  };
}

export function listEntries(book: CharacterBook): ActionResult {
  const entries = book.entries ?? [];
  const catalog = formatEntryCatalog(book);
  const header = `${entries.length} ${entries.length === 1 ? 'entry' : 'entries'}`;
  return {
    ok: true,
    toolName: 'list_entries',
    message: `${header}\n${catalog}`,
  };
}

export function readEntry(book: CharacterBook, action: ParsedAction): ActionResult {
  const id = parseEntryId(action.headers.id);
  if (id == null) {
    return { ok: false, toolName: 'read_entry', message: 'error: id must be a non-negative integer' };
  }
  const entry = findEntryById(book.entries ?? [], id);
  if (!entry) {
    return { ok: false, toolName: 'read_entry', message: `error: no entry #${id}` };
  }
  return {
    ok: true,
    toolName: 'read_entry',
    message: formatEntryRead(entry),
  };
}

export interface UpdateEntryResult {
  book: CharacterBook;
  result: ActionResult;
  changed: boolean;
  entry?: LorebookEntry;
}

function updateEntryError(
  book: CharacterBook,
  message: string,
  toolName: 'update_entry' | 'replace_in_entry' = 'update_entry',
): UpdateEntryResult {
  return {
    book,
    result: { ok: false, toolName, message },
    changed: false,
  };
}

export function updateEntry(book: CharacterBook, action: ParsedAction): UpdateEntryResult {
  const fields = readToolFields(action.headers, UPDATE_ENTRY_FIELDS);
  const applied = applyUpdateEntry(book, { ...action, headers: fields.headers });
  const scanning = recursiveScanningLabel(book) === 'on';
  const result = noteEntryState(applied.result, applied.entry, fields.headers, applied.changed, scanning);
  return { ...applied, result: noteUnknownFields(result, fields.unknown) };
}

function applyUpdateEntry(book: CharacterBook, action: ParsedAction): UpdateEntryResult {
  const id = parseEntryId(action.headers.id);
  if (id == null) {
    return updateEntryError(book, 'error: id must be a non-negative integer');
  }

  const entries = book.entries ?? [];
  const existing = findEntryById(entries, id);
  if (!existing) {
    return updateEntryError(book, `error: no entry #${id}`);
  }

  const hasContent = action.body.trim().length > 0;
  const hasName = Object.prototype.hasOwnProperty.call(action.headers, 'name');
  const hasKeys = Object.prototype.hasOwnProperty.call(action.headers, 'keys');
  const hasConstant = Object.prototype.hasOwnProperty.call(action.headers, 'constant');
  const hasFlags = hasAnyFlagHeader(action.headers);
  if (!hasContent && !hasName && !hasKeys && !hasConstant && !hasFlags) {
    return updateEntryError(book, 'error: nothing to update');
  }

  const flags = parseEntryFlags(action.headers);
  if ('error' in flags) {
    return updateEntryError(book, flags.error);
  }
  const constantFlag = parseConstant(action.headers, Boolean(existing.constant));
  if (!constantFlag.ok) {
    return updateEntryError(book, constantFlag.message);
  }

  const content = hasContent ? action.body.trim() : existing.content;
  const comment = hasName ? (action.headers.name ?? '').trim() : existing.comment;
  // With no title, the notes were standing in as the name, so a rename replaces them.
  const name = hasName && !existing.comment?.trim() ? '' : existing.name;
  const keys = hasKeys ? parseCommaList(action.headers.keys) : existing.keys;
  const constant = constantFlag.value;

  if (!content) {
    return updateEntryError(book, 'error: content is empty');
  }
  if (!constant && keys.length === 0) {
    return updateEntryError(book, 'error: non-constant entries need at least one key');
  }

  const displayName = entryName({ name, comment, keys });
  const renamed = displayName !== entryName(existing);
  const collision = renamed ? findEntryByName(entries, displayName) : undefined;
  if (collision && collision.id !== existing.id) {
    return updateEntryError(
      book,
      `exists: #${collision.id} ${entryName(collision) || displayName} — pick a different name`,
    );
  }

  let nextEntry: LorebookEntry = {
    ...existing,
    comment,
    name,
    keys,
    content,
  };
  if (constant) nextEntry.constant = true;
  else if (hasConstant) delete nextEntry.constant;
  nextEntry = applyEntryFlagPatch(nextEntry, flags.patch);

  const sameList = (a: string[] | undefined, b: string[] | undefined): boolean => {
    const left = a ?? [];
    const right = b ?? [];
    return left.length === right.length && left.every((item, index) => item === right[index]);
  };

  const unchanged =
    nextEntry.content === existing.content &&
    nextEntry.comment === existing.comment &&
    nextEntry.name === existing.name &&
    sameList(nextEntry.keys, existing.keys) &&
    Boolean(nextEntry.constant) === Boolean(existing.constant) &&
    nextEntry.enabled === existing.enabled &&
    nextEntry.position === existing.position &&
    nextEntry.depth === existing.depth &&
    nextEntry.insertion_order === existing.insertion_order &&
    nextEntry.probability === existing.probability &&
    Boolean(nextEntry.selective) === Boolean(existing.selective) &&
    sameList(nextEntry.secondary_keys, existing.secondary_keys) &&
    Boolean(nextEntry.useProbability) === Boolean(existing.useProbability) &&
    Boolean(nextEntry.excludeRecursion) === Boolean(existing.excludeRecursion) &&
    Boolean(nextEntry.preventRecursion) === Boolean(existing.preventRecursion) &&
    Boolean(nextEntry.delayUntilRecursion) === Boolean(existing.delayUntilRecursion) &&
    TIMING_KEYS.every((key) => getEntryTiming(nextEntry, key) === getEntryTiming(existing, key));
  if (unchanged) {
    return {
      book,
      result: {
        ok: true,
        toolName: 'update_entry',
        message: `ok #${existing.id} ${entryName(existing) || '(unnamed)'}`,
      },
      changed: false,
      entry: existing,
    };
  }

  return {
    book: {
      ...book,
      entries: entries.map((entry) => (entry.id === existing.id ? nextEntry : entry)),
    },
    result: {
      ok: true,
      toolName: 'update_entry',
      message: `ok #${existing.id} ${displayName || '(unnamed)'}`,
    },
    changed: true,
    entry: nextEntry,
  };
}

export function replaceInEntry(book: CharacterBook, action: ParsedAction): UpdateEntryResult {
  const id = parseEntryId(action.headers.id);
  if (id == null) {
    return updateEntryError(book, 'error: id must be a non-negative integer', 'replace_in_entry');
  }

  const entries = book.entries ?? [];
  const existing = findEntryById(entries, id);
  if (!existing) {
    return updateEntryError(book, `error: no entry #${id}`, 'replace_in_entry');
  }

  const applied = replaceText(
    existing.content ?? '',
    searchText(action),
    replacementText(action),
    parseReplaceAll(action.headers.replace_all),
  );
  if (!applied.ok) {
    return updateEntryError(book, applied.message, 'replace_in_entry');
  }

  const displayName = entryName(existing) || '(unnamed)';
  if (applied.text === (existing.content ?? '')) {
    return {
      book,
      result: {
        ok: true,
        toolName: 'replace_in_entry',
        message: `ok #${existing.id} ${displayName} — replaced ${applied.count}`,
      },
      changed: false,
      entry: existing,
    };
  }

  const nextEntry: LorebookEntry = { ...existing, content: applied.text };
  return {
    book: {
      ...book,
      entries: entries.map((entry) => (entry.id === existing.id ? nextEntry : entry)),
    },
    result: {
      ok: true,
      toolName: 'replace_in_entry',
      message: `ok #${existing.id} ${displayName} — replaced ${applied.count}`,
    },
    changed: true,
    entry: nextEntry,
  };
}

export interface AddEntryResult {
  book: CharacterBook;
  result: ActionResult;
  created: boolean;
  changed: boolean;
  entryId?: number;
}

function addEntryError(book: CharacterBook, message: string): AddEntryResult {
  return {
    book,
    result: { ok: false, toolName: 'add_entry', message },
    created: false,
    changed: false,
  };
}

/** `reservedIds` are never given to a new entry (the run's starting ids, so a delete then add is not one "update"). */
export function addEntry(
  book: CharacterBook,
  action: ParsedAction,
  revisableIds: ReadonlySet<number> = new Set(),
  reservedIds: ReadonlySet<number> = new Set(),
): AddEntryResult {
  const fields = readToolFields(action.headers, ADD_ENTRY_FIELDS);
  const applied = applyAddEntry(book, { ...action, headers: fields.headers }, revisableIds, reservedIds);
  const entry = applied.entryId != null ? findEntryById(applied.book.entries ?? [], applied.entryId) : undefined;
  const scanning = recursiveScanningLabel(book) === 'on';
  const result = noteEntryState(applied.result, entry, fields.headers, applied.changed, scanning);
  return { ...applied, result: noteUnknownFields(result, fields.unknown) };
}

function applyAddEntry(
  book: CharacterBook,
  action: ParsedAction,
  revisableIds: ReadonlySet<number>,
  reservedIds: ReadonlySet<number>,
): AddEntryResult {
  const content = action.body.trim();
  const keys = parseCommaList(action.headers.keys);
  const name = entryDisplayName(action);
  const flags = parseEntryFlags(action.headers);
  if ('error' in flags) {
    return addEntryError(book, flags.error);
  }
  const constantFlag = parseConstant(action.headers, false);
  if (!constantFlag.ok) {
    return addEntryError(book, constantFlag.message);
  }
  const constant = constantFlag.value;

  if (!content) {
    return addEntryError(book, 'error: content is empty');
  }
  if (!constant && keys.length === 0) {
    return addEntryError(book, 'error: non-constant entries need at least one key');
  }

  const entries = book.entries ?? [];
  const existing = findEntryByName(entries, name);

  if (existing) {
    if (!revisableIds.has(existing.id)) {
      return addEntryError(
        book,
        `exists: #${existing.id} ${entryName(existing) || name} — will not update existing entries`,
      );
    }

    const okResult = {
      ok: true,
      toolName: 'add_entry' as const,
      message: `ok #${existing.id} ${entryName(existing) || name || '(unnamed)'}`,
    };

    if (content.length <= existing.content.trim().length) {
      const patched = applyEntryFlagPatch(existing, flags.patch);
      if (patched === existing) {
        return {
          book,
          result: okResult,
          created: false,
          changed: false,
          entryId: existing.id,
        };
      }
      return {
        book: {
          ...book,
          entries: entries.map((entry) => (entry.id === existing.id ? patched : entry)),
        },
        result: okResult,
        created: false,
        changed: true,
        entryId: existing.id,
      };
    }

    let nextEntry: LorebookEntry = {
      ...existing,
      comment: name || existing.comment,
      keys: keys.length > 0 ? keys : existing.keys,
      content,
    };
    if (constant) nextEntry.constant = true;
    nextEntry = applyEntryFlagPatch(nextEntry, flags.patch);

    return {
      book: {
        ...book,
        entries: entries.map((entry) => (entry.id === existing.id ? nextEntry : entry)),
      },
      result: okResult,
      created: false,
      changed: true,
      entryId: existing.id,
    };
  }

  const entry = applyEntryFlagPatch(createBlankLorebookEntry(nextAvailableEntryId(entries, reservedIds)), flags.patch);
  entry.comment = name;
  entry.keys = keys;
  entry.content = content;
  if (constant) entry.constant = true;

  return {
    book: {
      ...book,
      entries: [...entries, entry],
    },
    result: {
      ok: true,
      toolName: 'add_entry',
      message: `ok #${entry.id} ${name || '(unnamed)'}`,
    },
    created: true,
    changed: true,
    entryId: entry.id,
  };
}

export interface DeleteEntryResult {
  book: CharacterBook;
  result: ActionResult;
  changed: boolean;
  entryId?: number;
}

export function deleteEntry(book: CharacterBook, action: ParsedAction): DeleteEntryResult {
  const id = parseEntryId(action.headers.id);
  if (id == null) {
    return {
      book,
      result: { ok: false, toolName: 'delete_entry', message: 'error: id must be a non-negative integer' },
      changed: false,
    };
  }

  const entries = book.entries ?? [];
  const existing = findEntryById(entries, id);
  if (!existing) {
    return {
      book,
      result: { ok: false, toolName: 'delete_entry', message: `error: no entry #${id}` },
      changed: false,
    };
  }

  const label = entryName(existing) || '(unnamed)';
  return {
    book: {
      ...book,
      entries: entries.filter((entry) => entry.id !== id),
    },
    result: {
      ok: true,
      toolName: 'delete_entry',
      message: `ok #${id} ${label}`,
    },
    changed: true,
    entryId: id,
  };
}

export function searchBook(book: CharacterBook, action: ParsedAction): ActionResult {
  return searchTargets(collectBookTargets(book), action);
}

export function replaceAcrossBook(
  book: CharacterBook,
  action: ParsedAction,
): { book: CharacterBook; result: ActionResult; changed: boolean } {
  const applied = replaceAcrossTargets(collectBookTargets(book), action);
  if (!applied.ok) {
    return {
      book,
      changed: false,
      result: { ok: false, toolName: 'replace_across', message: applied.message },
    };
  }
  return {
    book: applyBookReplacements(book, applied.replacements),
    changed: true,
    result: { ok: true, toolName: 'replace_across', message: formatReplaceAcross(applied) },
  };
}

export function auditBook(book: CharacterBook): ActionResult {
  return { ok: true, toolName: 'audit_book', message: formatBookAudit(book) };
}

export function readRecursion(book: CharacterBook, action: ParsedAction): ActionResult {
  const raw = action.headers.id;
  if (raw != null && raw.trim() !== '') {
    const id = parseEntryId(raw);
    if (id == null) {
      return { ok: false, toolName: 'read_recursion', message: 'error: id must be a non-negative integer' };
    }
    const entry = findEntryById(book.entries ?? [], id);
    if (!entry) {
      return { ok: false, toolName: 'read_recursion', message: `error: no entry #${id}` };
    }
    return { ok: true, toolName: 'read_recursion', message: formatRecursionMap(book, id) };
  }
  return { ok: true, toolName: 'read_recursion', message: formatRecursionMap(book) };
}

export function testKeys(book: CharacterBook, action: ParsedAction): ActionResult {
  const text = (action.headers.text ?? '').trim() || action.body.trim();
  if (!text) {
    return { ok: false, toolName: 'test_keys', message: 'error: text is empty' };
  }
  return { ok: true, toolName: 'test_keys', message: formatKeyTest(book, text) };
}

export function updateBookSettings(
  book: CharacterBook,
  action: ParsedAction,
): { book: CharacterBook; result: ActionResult; changed: boolean } {
  const fields = readToolFields(action.headers, BOOK_SETTING_FIELDS);
  const parsed = parseBookSettings(fields.headers, action.body);
  if ('error' in parsed) {
    return {
      book,
      changed: false,
      result: noteUnknownFields(
        { ok: false, toolName: 'update_book_settings', message: parsed.error },
        fields.unknown,
      ),
    };
  }
  const next: CharacterBook = { ...book, ...parsed.patch };
  const unchanged =
    next.name === book.name &&
    next.description === book.description &&
    next.scan_depth === book.scan_depth &&
    next.token_budget === book.token_budget &&
    recursiveScanningLabel(next) === recursiveScanningLabel(book);
  return {
    book: next,
    changed: !unchanged,
    result: noteUnknownFields(
      {
        ok: true,
        toolName: 'update_book_settings',
        message: `ok ${formatBookSettings(next)}${unchanged ? ' — no change' : ''}${noteStrandedEntries(next, fields.headers)}`,
      },
      fields.unknown,
    ),
  };
}
