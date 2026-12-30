import { diffEntrySettings, settingValueOrDefault } from '../../components/history/snapshotChanges';
import { snapshotValuesMatch } from '../../utils/snapshotCompare';
import type { CharacterBook, CharacterSpec, LorebookEntry } from '../../db/characterTypes';
import {
  fieldLabel,
  getFieldValue,
  parseCommaList,
  setFieldValue,
  type CharacterAgentFieldId,
} from '../hosts/character/fields';
import { mergeEntry, mergeKeys } from './merge';
import type {
  AgentReviewChange,
  AppliedCharacterReview,
  CharacterReviewPayload,
  LorebookReviewPayload,
  ReviewDecisions,
} from './types';
import { entryName } from '../../utils/lorebookEntryName';

export const REVIEWABLE_SPEC_FIELDS: CharacterAgentFieldId[] = [
  'name',
  'description',
  'personality',
  'scenario',
  'first_mes',
  'mes_example',
  'system_prompt',
  'post_history_instructions',
  'physical_description',
  'creator',
  'creator_notes',
  'character_version',
  'avatar',
  'tags',
];

const BOOK_SETTING_KEYS = [
  'name',
  'description',
  'scan_depth',
  'token_budget',
  'recursive_scanning',
] as const;

export function specFieldText(spec: CharacterSpec, fieldId: CharacterAgentFieldId): string {
  return getFieldValue(spec, fieldId);
}

export function parseTagsList(raw: string): string[] {
  return parseCommaList(raw);
}

export function entryTitle(entry: LorebookEntry): string {
  return entryName(entry) || `Entry #${entry.id}`;
}

function cloneBook(book: CharacterBook): CharacterBook {
  return structuredClone(book);
}

function cloneSpecShallow(spec: CharacterSpec): CharacterSpec {
  return {
    ...spec,
    alternate_greetings: [...(spec.alternate_greetings ?? [])],
    tags: spec.tags ? [...spec.tags] : spec.tags,
  };
}

export function diffSpecChanges(
  original: CharacterSpec,
  proposed: CharacterSpec,
): AgentReviewChange[] {
  const changes: AgentReviewChange[] = [];
  for (const id of REVIEWABLE_SPEC_FIELDS) {
    const before = specFieldText(original, id);
    const after = specFieldText(proposed, id);
    if (before !== after) {
      changes.push({ id: `field:${id}`, kind: 'field', fieldId: id, label: fieldLabel(id), before, after });
    }
  }

  const beforeGreetings = original.alternate_greetings ?? [];
  const afterGreetings = proposed.alternate_greetings ?? [];
  if (JSON.stringify(beforeGreetings) !== JSON.stringify(afterGreetings)) {
    // Slot by slot, a moved greeting reads as two rewrites, and denying one of them would lose a greeting.
    const moved = afterGreetings.some((after, index) =>
      index < beforeGreetings.length && after !== beforeGreetings[index] && beforeGreetings.includes(after));
    if (!moved && afterGreetings.length > beforeGreetings.length) {
      const overlap = beforeGreetings.length;
      afterGreetings.slice(0, overlap).forEach((after, index) => {
        const before = beforeGreetings[index] ?? '';
        if (before !== after) {
          changes.push({ id: `greeting:${index}`, kind: 'greeting', index, before, after, added: false });
        }
      });
      afterGreetings.slice(overlap).forEach((after, offset) => {
        const index = overlap + offset;
        changes.push({ id: `greeting:${index}`, kind: 'greeting', index, before: '', after, added: true });
      });
    } else if (!moved && beforeGreetings.length === afterGreetings.length) {
      afterGreetings.forEach((after, index) => {
        const before = beforeGreetings[index] ?? '';
        if (before !== after) {
          changes.push({ id: `greeting:${index}`, kind: 'greeting', index, before, after, added: false });
        }
      });
    } else {
      changes.push({
        id: 'greetings',
        kind: 'greetings',
        before: [...beforeGreetings],
        after: [...afterGreetings],
      });
    }
  }
  return changes;
}

export function diffBookChanges(
  original: CharacterBook,
  proposed: CharacterBook,
): AgentReviewChange[] {
  const changes: AgentReviewChange[] = [];
  const beforeById = new Map<number, LorebookEntry>();
  for (const entry of original.entries ?? []) beforeById.set(entry.id, entry);
  const afterById = new Map<number, LorebookEntry>();
  for (const entry of proposed.entries ?? []) afterById.set(entry.id, entry);

  for (const entry of proposed.entries ?? []) {
    const before = beforeById.get(entry.id);
    if (!before) {
      changes.push(entryAdded(entry));
    } else if (JSON.stringify(before) !== JSON.stringify(entry)) {
      changes.push(entryUpdate(before, entry));
    }
  }

  for (const entry of original.entries ?? []) {
    if (!afterById.has(entry.id)) {
      changes.push({
        id: `entry-deleted:${entry.id}`,
        kind: 'entry-deleted',
        entryId: entry.id,
        title: entryTitle(entry),
        content: entry.content ?? '',
      });
    }
  }

  const summary = bookSettingsSummary(original, proposed);
  if (summary.length > 0) {
    changes.push({ id: 'book-settings', kind: 'book-settings', summary });
  }
  return changes;
}

function entryAdded(entry: LorebookEntry): AgentReviewChange {
  return {
    id: `entry-added:${entry.id}`,
    kind: 'entry-added',
    entryId: entry.id,
    title: entryTitle(entry),
    keys: [...(entry.keys ?? [])],
    content: entry.content ?? '',
  };
}

function entryUpdate(before: LorebookEntry, after: LorebookEntry): AgentReviewChange {
  return {
    id: `entry-updated:${after.id}`,
    kind: 'entry-updated',
    entryId: after.id,
    title: entryTitle(after),
    beforeContent: before.content ?? '',
    afterContent: after.content ?? '',
    beforeKeys: before.keys ?? [],
    afterKeys: after.keys ?? [],
    settings: diffEntrySettings(before, after),
  };
}

function bookSettingsSummary(original: CharacterBook, proposed: CharacterBook): string[] {
  const summary: string[] = [];
  for (const key of BOOK_SETTING_KEYS) {
    const before = settingValueOrDefault(key, original[key]);
    const after = settingValueOrDefault(key, proposed[key]);
    if (JSON.stringify(before ?? null) !== JSON.stringify(after ?? null)) {
      summary.push(`${key}: ${formatSettingValue(before)} → ${formatSettingValue(after)}`);
    }
  }
  return summary;
}

function formatSettingValue(value: unknown): string {
  if (value == null || value === '') return '—';
  if (typeof value === 'boolean') return value ? 'on' : 'off';
  return String(value);
}

export function diffCharacterReview(payload: CharacterReviewPayload): AgentReviewChange[] {
  const changes: AgentReviewChange[] = [];
  if (payload.proposedSpec) {
    changes.push(...diffSpecChanges(payload.originalSpec, payload.proposedSpec));
  }
  if (payload.proposedBook) {
    changes.push(...diffBookChanges(payload.originalBook, payload.proposedBook));
  }
  return changes;
}

export function diffLorebookReview(payload: LorebookReviewPayload): AgentReviewChange[] {
  return diffBookChanges(payload.originalBook, payload.proposedBook);
}

type GreetingChange = Extract<AgentReviewChange, { kind: 'greeting' | 'greetings' }>;

function sameList(left: string[], right: string[]): boolean {
  return left.length === right.length && left.every((text, index) => text === right[index]);
}

/** Greetings have no ids, so once the user changed the list they are matched by text. */
function rebaseGreetings(
  changes: GreetingChange[],
  original: string[],
  proposed: string[],
  latest: string[],
): AgentReviewChange[] {
  if (changes.length === 0 || sameList(latest, original)) return changes;
  if (sameList(latest, proposed)) return [];

  const wholeList: AgentReviewChange[] = [
    { id: 'greetings', kind: 'greetings', before: latest, after: proposed, conflict: true },
  ];
  const editedInPlace = latest.length === original.length
    && latest.every((text, index) => text === original[index] || !original.includes(text));
  const locate = (text: string): number => {
    const index = latest.indexOf(text);
    const unique = index === latest.lastIndexOf(text) && original.indexOf(text) === original.lastIndexOf(text);
    return unique ? index : -1;
  };

  const rebased: AgentReviewChange[] = [];
  let added = 0;
  for (const change of changes) {
    if (change.kind === 'greetings') {
      const removed = original.filter((text) => !proposed.includes(text));
      const onlyRemoves = sameList(original.filter((text) => proposed.includes(text)), proposed);
      if (!onlyRemoves || removed.some((text) => locate(text) < 0)) return wholeList;
      rebased.push({ ...change, before: latest, after: latest.filter((text) => !removed.includes(text)) });
    } else if (change.added) {
      if (latest.includes(change.after)) continue;
      const index = latest.length + added;
      added += 1;
      rebased.push({ ...change, id: `greeting:${index}`, index });
    } else {
      const index = editedInPlace ? change.index : locate(change.before);
      if (index < 0) return wholeList;
      const before = latest[index];
      if (before === change.after) continue;
      rebased.push({
        ...change,
        id: `greeting:${index}`,
        index,
        before,
        ...(before !== change.before && { conflict: true }),
      });
    }
  }
  return rebased;
}

function rebaseSpecChanges(
  original: CharacterSpec,
  proposed: CharacterSpec,
  latest: CharacterSpec,
): AgentReviewChange[] {
  const fields: AgentReviewChange[] = [];
  const greetings: GreetingChange[] = [];
  for (const change of diffSpecChanges(original, proposed)) {
    if (change.kind === 'greeting' || change.kind === 'greetings') {
      greetings.push(change);
    } else if (change.kind === 'field') {
      const before = specFieldText(latest, change.fieldId);
      if (before === change.after) continue;
      fields.push({ ...change, before, ...(before !== change.before && { conflict: true }) });
    }
  }
  return [...fields, ...rebaseGreetings(
    greetings,
    original.alternate_greetings ?? [],
    proposed.alternate_greetings ?? [],
    latest.alternate_greetings ?? [],
  )];
}

function rebaseBookChanges(
  original: CharacterBook,
  proposed: CharacterBook,
  latest: CharacterBook,
): AgentReviewChange[] {
  const find = (book: CharacterBook, id: number) => (book.entries ?? []).find((entry) => entry.id === id);
  return diffBookChanges(original, proposed).flatMap((change): AgentReviewChange[] => {
    if (change.kind === 'entry-updated') {
      const before = find(original, change.entryId);
      const after = find(proposed, change.entryId);
      const current = find(latest, change.entryId);
      if (!before || !after) return [];
      // You deleted what the run was editing: it stays deleted unless you approve.
      if (!current) return [{ ...entryAdded(after), conflict: true }];
      const { merged, changed, conflict } = mergeEntry(before, after, current);
      return changed ? [{ ...entryUpdate(current, merged), ...(conflict && { conflict }) }] : [];
    }
    if (change.kind === 'entry-deleted') {
      const before = find(original, change.entryId);
      const current = find(latest, change.entryId);
      if (!before || !current) return [];
      const conflict = !snapshotValuesMatch(before, current);
      return [{ ...change, title: entryTitle(current), content: current.content ?? '', ...(conflict && { conflict }) }];
    }
    if (change.kind === 'book-settings') {
      const { merged, changed, conflict } = mergeKeys(original, proposed, latest, BOOK_SETTING_KEYS);
      return changed ? [{ ...change, summary: bookSettingsSummary(latest, merged), ...(conflict && { conflict }) }] : [];
    }
    if (change.kind === 'entry-added') {
      const current = find(latest, change.entryId);
      return current && snapshotValuesMatch(find(proposed, change.entryId), current) ? [] : [change];
    }
    return [change];
  });
}

/** The run's changes as they would land on `latest`: `before` is what it holds now, and changes already there are dropped. */
export function reviewCharacterChanges(
  payload: CharacterReviewPayload,
  latest: { spec: CharacterSpec; book: CharacterBook },
): AgentReviewChange[] {
  return [
    ...(payload.proposedSpec ? rebaseSpecChanges(payload.originalSpec, payload.proposedSpec, latest.spec) : []),
    ...(payload.proposedBook ? rebaseBookChanges(payload.originalBook, payload.proposedBook, latest.book) : []),
  ];
}

export function reviewLorebookChanges(payload: LorebookReviewPayload, latest: CharacterBook): AgentReviewChange[] {
  return rebaseBookChanges(payload.originalBook, payload.proposedBook, latest);
}

/** Whether something the user approved no longer matches what the review showed them. */
export function reviewIsStale(
  shown: AgentReviewChange[],
  current: AgentReviewChange[],
  decisions: ReviewDecisions,
): boolean {
  const approved = (changes: AgentReviewChange[]) =>
    JSON.stringify(changes.filter((change) => decisions[change.id]?.approved));
  return approved(shown) !== approved(current);
}

export function defaultDecisions(changes: AgentReviewChange[]): ReviewDecisions {
  const decisions: ReviewDecisions = {};
  for (const change of changes) decisions[change.id] = { approved: !change.conflict };
  return decisions;
}

function reviewChangeLabel(change: AgentReviewChange, renumbered?: ReadonlyMap<number, number>): string {
  switch (change.kind) {
    case 'persona':
    case 'field':
      return change.label;
    case 'greeting':
      return `greeting ${change.index + 1}`;
    case 'greetings':
      return 'the greetings list';
    case 'entry-added':
      return `“${change.title}” (#${renumbered?.get(change.entryId) ?? change.entryId})`;
    case 'entry-updated':
    case 'entry-deleted':
      return `“${change.title}” (#${change.entryId})`;
    case 'book-settings':
      return 'book settings';
  }
}

/** One line for the model on what the user kept. Null decisions mean the proposal was discarded. */
export function formatReviewOutcome(
  changes: AgentReviewChange[],
  decisions: ReviewDecisions | null,
  renumbered?: ReadonlyMap<number, number>,
): string {
  if (!decisions) return 'The user discarded every change from this run.';
  const applied: string[] = [];
  const edited: string[] = [];
  const rejected: string[] = [];
  for (const change of changes) {
    const decision = decisions[change.id];
    const label = reviewChangeLabel(change, renumbered);
    if (!decision?.approved) rejected.push(label);
    else if (decision.edited != null || decision.editedKeys != null) edited.push(label);
    else applied.push(label);
  }
  if (edited.length === 0 && rejected.length === 0) {
    return 'The user applied every change from this run.';
  }
  const parts: string[] = [];
  if (applied.length > 0) parts.push(`Applied: ${applied.join(', ')}.`);
  if (edited.length > 0) parts.push(`Applied with the user's own edits: ${edited.join(', ')}.`);
  if (rejected.length > 0) parts.push(`Rejected: ${rejected.join(', ')}.`);
  return parts.join(' ');
}

export function countApproved(decisions: ReviewDecisions): number {
  return Object.values(decisions).filter((decision) => decision.approved).length;
}

/** The shortest dash line (`---` or longer) that is no line of any greeting, so `---` scene breaks survive an edit. */
export function greetingsEditSeparator(greetings: string[]): string {
  const lines = new Set(greetings.flatMap((greeting) => greeting.split(/\r?\n/)));
  let separator = '---';
  while (lines.has(separator)) separator += '-';
  return separator;
}

export function formatGreetingsForEdit(greetings: string[]): string {
  return greetings.join(`\n${greetingsEditSeparator(greetings)}\n`);
}

export function parseGreetingsFromEdit(raw: string, separator = '---'): string[] {
  const split = `\n${separator}\n`;
  if (raw.includes(split)) {
    return raw.split(split).filter((part) => part.trim() !== '');
  }
  if (raw.trim() === '') return [];
  return [raw];
}

/**
 * Applies approved review decisions onto a base spec. The base is usually the
 * live card at apply time (not the run-start original) so concurrent editor
 * edits to untouched fields survive the apply.
 */
export function applySpecDecisions(
  base: CharacterSpec,
  changes: AgentReviewChange[],
  decisions: ReviewDecisions,
): CharacterSpec | undefined {
  let changed = false;
  let next = cloneSpecShallow(base);
  for (const change of changes) {
    const decision = decisions[change.id];
    if (!decision?.approved) continue;
    if (change.kind === 'field') {
      next = setFieldValue(next, change.fieldId, decision.edited ?? change.after);
      changed = true;
    } else if (change.kind === 'greeting') {
      const greetings = [...(next.alternate_greetings ?? [])];
      const text = decision.edited ?? change.after;
      if (text.trim() === '') continue;
      if (change.added) {
        greetings.splice(Math.max(0, Math.min(change.index, greetings.length)), 0, text);
        next.alternate_greetings = greetings;
        changed = true;
      } else {
        if (change.index < 0 || change.index >= greetings.length) continue;
        greetings[change.index] = text;
        next.alternate_greetings = greetings;
        changed = true;
      }
    } else if (change.kind === 'greetings') {
      const lines =
        decision.edited != null
          ? parseGreetingsFromEdit(decision.edited, greetingsEditSeparator(change.after))
          : [...change.after];
      next.alternate_greetings = lines;
      changed = true;
    }
  }
  if (!changed) return undefined;
  return next;
}

/**
 * Applies approved review decisions onto a base book, writing only what the
 * agent changed in each entry. Added entries are rebased to fresh ids when the
 * id is already taken in the base (the user may have added entries while the
 * review was staged). Updates targeting entries that no longer exist are
 * skipped — the newer delete wins.
 *
 * `renumbered` collects added entries whose id was taken meanwhile (proposed id → saved id).
 */
export function applyBookDecisions(
  base: CharacterBook,
  { originalBook, proposedBook }: LorebookReviewPayload,
  changes: AgentReviewChange[],
  decisions: ReviewDecisions,
  renumbered?: Map<number, number>,
): CharacterBook | undefined {
  let changed = false;
  let next = cloneBook(base);
  const usedIds = new Set<number>();
  for (const entry of next.entries ?? []) usedIds.add(entry.id);
  const find = (book: CharacterBook, id: number) => (book.entries ?? []).find((entry) => entry.id === id);

  for (const change of changes) {
    const decision = decisions[change.id];
    if (!decision?.approved) continue;
    if (change.kind === 'entry-added') {
      const proposedEntry = find(proposedBook, change.entryId);
      if (!proposedEntry) continue;
      const entry = structuredClone(proposedEntry);
      if (usedIds.has(entry.id)) {
        let freshId = 0;
        while (usedIds.has(freshId)) freshId += 1;
        renumbered?.set(entry.id, freshId);
        entry.id = freshId;
      }
      if (decision.edited != null) entry.content = decision.edited;
      if (decision.editedKeys != null) entry.keys = [...decision.editedKeys];
      next.entries = [...(next.entries ?? []), entry];
      usedIds.add(entry.id);
      changed = true;
    } else if (change.kind === 'entry-updated') {
      const original = find(originalBook, change.entryId);
      const proposed = find(proposedBook, change.entryId);
      const current = find(next, change.entryId);
      if (!original || !proposed || !current) continue;
      const { merged } = mergeEntry(original, proposed, current);
      if (decision.edited != null) merged.content = decision.edited;
      if (decision.editedKeys != null) merged.keys = [...decision.editedKeys];
      next.entries = next.entries.map((entry) => (entry.id === change.entryId ? merged : entry));
      changed = true;
    } else if (change.kind === 'entry-deleted') {
      next.entries = (next.entries ?? []).filter((entry) => entry.id !== change.entryId);
      changed = true;
    } else if (change.kind === 'book-settings') {
      next = mergeKeys(originalBook, proposedBook, next, BOOK_SETTING_KEYS).merged;
      changed = true;
    }
  }
  return changed ? next : undefined;
}

/**
 * Pass the latest saved card as `base` when writing, so editor edits made
 * while the agent ran survive. Decisions are keyed by `reviewCharacterChanges`
 * for that same base.
 */
export function applyCharacterReview(
  payload: CharacterReviewPayload,
  decisions: ReviewDecisions,
  base: { spec: CharacterSpec; book: CharacterBook } = {
    spec: payload.originalSpec,
    book: payload.originalBook,
  },
  renumbered?: Map<number, number>,
): AppliedCharacterReview {
  const result: AppliedCharacterReview = {};
  const { originalSpec, proposedSpec, originalBook, proposedBook } = payload;
  if (proposedSpec) {
    const spec = applySpecDecisions(base.spec, rebaseSpecChanges(originalSpec, proposedSpec, base.spec), decisions);
    if (spec) result.spec = spec;
  }
  if (proposedBook) {
    const book = applyLorebookReview({ originalBook, proposedBook }, decisions, base.book, renumbered);
    if (book) result.book = book;
  }
  return result;
}

export function applyLorebookReview(
  payload: LorebookReviewPayload,
  decisions: ReviewDecisions,
  base: CharacterBook = payload.originalBook,
  renumbered?: Map<number, number>,
): CharacterBook | null {
  return applyBookDecisions(base, payload, reviewLorebookChanges(payload, base), decisions, renumbered) ?? null;
}
