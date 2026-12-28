import { describe, expect, it } from 'vitest';
import {
  applyBookDecisions,
  applyCharacterReview,
  applyLorebookReview,
  applySpecDecisions,
  defaultDecisions,
  diffBookChanges,
  diffCharacterReview,
  diffLorebookReview,
  diffSpecChanges,
  formatGreetingsForEdit,
  greetingsEditSeparator,
  formatReviewOutcome,
  reviewCharacterChanges,
  reviewIsStale,
  reviewLorebookChanges,
  parseGreetingsFromEdit,
} from '../../../src/agent/review/diff';
import type {
  CharacterBook,
  CharacterSpec,
  LorebookEntry,
} from '../../../src/db/characterTypes';
import { createEmptyCharacterBook } from '../../../src/db/characterTypes';

function spec(overrides: Partial<CharacterSpec> = {}): CharacterSpec {
  return {
    name: 'Aria',
    description: 'A cartographer.',
    personality: 'Quiet.',
    scenario: 'A port.',
    first_mes: 'Hello.',
    mes_example: '',
    system_prompt: '',
    post_history_instructions: '',
    alternate_greetings: [],
    physical_description: '',
    ...overrides,
  };
}

function entry(overrides: Partial<LorebookEntry> & { id: number }): LorebookEntry {
  return {
    keys: ['harbor'],
    content: 'The harbor sleeps.',
    extensions: {},
    enabled: true,
    ...overrides,
  };
}

function book(entries: LorebookEntry[] = []): CharacterBook {
  return { ...createEmptyCharacterBook('World'), entries };
}

describe('diffSpecChanges', () => {
  it('returns no changes for identical specs', () => {
    expect(diffSpecChanges(spec(), spec())).toEqual([]);
  });

  it('diffs changed scalar fields', () => {
    const changes = diffSpecChanges(spec(), spec({ description: 'A pirate queen.' }));
    expect(changes).toHaveLength(1);
    expect(changes[0]).toMatchObject({
      id: 'field:description',
      kind: 'field',
      label: 'Description',
      before: 'A cartographer.',
      after: 'A pirate queen.',
    });
  });

  it('diffs tags as comma-joined text', () => {
    const changes = diffSpecChanges(spec(), spec({ tags: ['a', 'b'] }));
    expect(changes).toHaveLength(1);
    expect(changes[0]).toMatchObject({ id: 'field:tags', before: '', after: 'a, b' });
  });

  it('diffs per-greeting changes when lengths match', () => {
    const changes = diffSpecChanges(
      spec({ alternate_greetings: ['Hi.', 'Yo.'] }),
      spec({ alternate_greetings: ['Hi.', 'Hello there.'] }),
    );
    expect(changes).toEqual([
      { id: 'greeting:1', kind: 'greeting', index: 1, before: 'Yo.', after: 'Hello there.', added: false },
    ]);
  });

  it('emits a per-greeting add with an empty original for appended greetings', () => {
    const changes = diffSpecChanges(
      spec({ alternate_greetings: ['Hi.'] }),
      spec({ alternate_greetings: ['Hi.', 'Welcome.'] }),
    );
    expect(changes).toEqual([
      { id: 'greeting:1', kind: 'greeting', index: 1, before: '', after: 'Welcome.', added: true },
    ]);
  });

  it('emits edits plus adds when earlier greetings changed alongside an append', () => {
    const changes = diffSpecChanges(
      spec({ alternate_greetings: ['Hi.'] }),
      spec({ alternate_greetings: ['Hi edited.', 'Welcome.'] }),
    );
    expect(changes).toEqual([
      { id: 'greeting:0', kind: 'greeting', index: 0, before: 'Hi.', after: 'Hi edited.', added: false },
      { id: 'greeting:1', kind: 'greeting', index: 1, before: '', after: 'Welcome.', added: true },
    ]);
  });

  it.each([
    ['one is deleted and another added', ['Door.', 'Tea.'], ['Tea.', 'Ladder.']],
    ['one is deleted and two added', ['Door.', 'Tea.'], ['Tea.', 'Ladder.', 'Rope.']],
    ['they swap places', ['Door.', 'Tea.'], ['Tea.', 'Door.']],
  ])('keeps greetings as one change when %s, so denying loses none', (_, before, after) => {
    const original = spec({ alternate_greetings: before });
    const changes = diffSpecChanges(original, spec({ alternate_greetings: after }));
    expect(changes).toEqual([{ id: 'greetings', kind: 'greetings', before, after }]);
    const approved = applySpecDecisions(original, changes, defaultDecisions(changes));
    expect(approved?.alternate_greetings).toEqual(after);
  });

  it('falls back to a whole-list change when greetings are removed', () => {
    const changes = diffSpecChanges(
      spec({ alternate_greetings: ['Hi.', 'Bye.'] }),
      spec({ alternate_greetings: ['Hi.'] }),
    );
    expect(changes).toEqual([
      { id: 'greetings', kind: 'greetings', before: ['Hi.', 'Bye.'], after: ['Hi.'] },
    ]);
  });
});

describe('diffBookChanges', () => {
  it('detects added, updated, and deleted entries', () => {
    const before = book([entry({ id: 1 }), entry({ id: 2, content: 'Old.' })]);
    const after = book([
      entry({ id: 2, content: 'New.' }),
      entry({ id: 3, content: 'Fresh.' }),
    ]);
    const changes = diffBookChanges(before, after);
    expect(changes.map((change) => change.id).sort()).toEqual([
      'entry-added:3',
      'entry-deleted:1',
      'entry-updated:2',
    ]);
  });

  it('names each entry setting an update changed, before and after', () => {
    const before = book([entry({ id: 1, enabled: true, excludeRecursion: true })]);
    const after = book([entry({ id: 1, enabled: false, excludeRecursion: false, preventRecursion: true })]);
    const changes = diffBookChanges(before, after);
    expect(changes).toHaveLength(1);
    expect(changes[0]).toMatchObject({
      kind: 'entry-updated',
      settings: [
        { label: 'Enabled', before: 'on', after: 'off', long: false },
        { label: 'Non-recursable', before: 'on', after: 'off', long: false },
        { label: 'Prevent further recursion', before: 'off', after: 'on', long: false },
      ],
    });
  });

  it('shows a constant the Agent cleared as off, not blank', () => {
    const before = book([entry({ id: 1, constant: true })]);
    const after = book([entry({ id: 1 })]);
    expect(diffBookChanges(before, after)[0]).toMatchObject({
      kind: 'entry-updated',
      settings: [{ label: 'Constant', before: 'on', after: 'off', long: false }],
    });
  });

  it('reads an unset recursive_scanning as off in the book settings row', () => {
    const before = book();
    const on = book();
    on.recursive_scanning = true;
    expect(diffBookChanges(before, on)).toMatchObject([
      { kind: 'book-settings', summary: ['recursive_scanning: off → on'] },
    ]);
    const off = book();
    off.recursive_scanning = false;
    expect(diffBookChanges(before, off)).toEqual([]);
  });

  it('lists no settings when only the content changed', () => {
    const changes = diffBookChanges(book([entry({ id: 1, content: 'Old.' })]), book([entry({ id: 1, content: 'New.' })]));
    expect(changes[0]).toMatchObject({ kind: 'entry-updated', settings: [] });
  });

  it('summarizes book setting changes', () => {
    const before = book();
    const after = book();
    after.description = 'A world.';
    const changes = diffBookChanges(before, after);
    expect(changes).toHaveLength(1);
    expect(changes[0]).toMatchObject({ kind: 'book-settings' });
  });
});

describe('applyCharacterReview', () => {
  it('applies approved field edits and skips denied ones', () => {
    const payload = {
      originalSpec: spec(),
      proposedSpec: spec({ description: 'Pirate.', personality: 'Bold.' }),
      originalBook: book(),
      proposedBook: undefined,
    };
    const decisions = defaultDecisions(diffCharacterReview(payload));
    decisions['field:personality'] = { approved: false };
    decisions['field:description'] = { approved: true, edited: 'Pirate queen.' };
    const applied = applyCharacterReview(payload, decisions);
    expect(applied.spec?.description).toBe('Pirate queen.');
    expect(applied.spec?.personality).toBe('Quiet.');
    expect(applied.book).toBeUndefined();
  });

  it('returns no spec when everything is denied', () => {
    const payload = {
      originalSpec: spec(),
      proposedSpec: spec({ description: 'Pirate.' }),
      originalBook: book(),
      proposedBook: undefined,
    };
    const decisions = defaultDecisions(diffCharacterReview(payload));
    decisions['field:description'] = { approved: false };
    expect(applyCharacterReview(payload, decisions)).toEqual({});
  });

  it('applies entry adds with edited content and keys', () => {
    const proposed = book([entry({ id: 7, content: 'Draft.', keys: ['a'] })]);
    const payload = { originalSpec: spec(), originalBook: book(), proposedBook: proposed };
    const decisions = defaultDecisions(diffCharacterReview(payload));
    decisions['entry-added:7'] = { approved: true, edited: 'Final.', editedKeys: ['a', 'b'] };
    const applied = applyCharacterReview(payload, decisions);
    expect(applied.book?.entries).toHaveLength(1);
    expect(applied.book?.entries[0]).toMatchObject({
      id: 7,
      content: 'Final.',
      keys: ['a', 'b'],
    });
  });

  it('honors entry deletes only when approved', () => {
    const original = book([entry({ id: 1 }), entry({ id: 2 })]);
    const proposed = book([entry({ id: 2 })]);
    const payload = { originalSpec: spec(), originalBook: original, proposedBook: proposed };
    const decisions = defaultDecisions(diffCharacterReview(payload));
    decisions['entry-deleted:1'] = { approved: false };
    const applied = applyCharacterReview(payload, decisions);
    expect(applied.book).toBeUndefined();
  });
});

describe('formatReviewOutcome', () => {
  const payload = {
    originalSpec: spec(),
    proposedSpec: spec({ description: 'Pirate.', alternate_greetings: ['Ahoy.'] }),
    originalBook: book(),
    proposedBook: book([entry({ id: 4, comment: 'Harbor' })]),
  };
  const changes = diffCharacterReview(payload);

  it('says when everything was applied as proposed', () => {
    expect(formatReviewOutcome(changes, defaultDecisions(changes))).toBe(
      'The user applied every change from this run.',
    );
  });

  it('lists applied, edited, and rejected changes', () => {
    const decisions = defaultDecisions(changes);
    decisions['greeting:0'] = { approved: true, edited: 'Ahoy there.' };
    decisions['entry-added:4'] = { approved: false };
    expect(formatReviewOutcome(changes, decisions)).toBe(
      "Applied: Description. Applied with the user's own edits: greeting 1. Rejected: “Harbor” (#4).",
    );
  });

  it('says when the proposal was discarded', () => {
    expect(formatReviewOutcome(changes, null)).toBe(
      'The user discarded every change from this run.',
    );
  });
});

describe('applyLorebookReview', () => {
  it('returns null when nothing is approved', () => {
    const payload = { originalBook: book(), proposedBook: book([entry({ id: 1 })]) };
    const decisions = defaultDecisions(diffLorebookReview(payload));
    decisions['entry-added:1'] = { approved: false };
    expect(applyLorebookReview(payload, decisions)).toBeNull();
  });

  it('applies approved updates with edits', () => {
    const payload = {
      originalBook: book([entry({ id: 1, content: 'Old.' })]),
      proposedBook: book([entry({ id: 1, content: 'New.' })]),
    };
    const decisions = defaultDecisions(diffLorebookReview(payload));
    decisions['entry-updated:1'] = { approved: true, edited: 'Edited.' };
    const applied = applyLorebookReview(payload, decisions);
    expect(applied?.entries[0].content).toBe('Edited.');
  });
});

describe('live-base merging', () => {
  it('preserves concurrent live edits to untouched fields', () => {
    const original = spec();
    const proposed = spec({ description: 'Pirate.' });
    const changes = diffSpecChanges(original, proposed);
    const decisions = defaultDecisions(changes);
    const live = spec({ personality: 'Edited while reviewing.' });
    const merged = applySpecDecisions(live, changes, decisions);
    expect(merged?.description).toBe('Pirate.');
    expect(merged?.personality).toBe('Edited while reviewing.');
  });

  it('rebases added entries when the id is taken in the live book', () => {
    const original = book();
    const proposed = book([entry({ id: 0, content: 'Agent entry.' })]);
    const changes = diffBookChanges(original, proposed);
    const decisions = defaultDecisions(changes);
    const live = book([entry({ id: 0, content: 'User entry added meanwhile.' })]);
    const merged = applyBookDecisions(live, { originalBook: original, proposedBook: proposed }, changes, decisions);
    expect(merged?.entries).toHaveLength(2);
    expect(merged?.entries.map((row) => row.id).sort()).toEqual([0, 1]);
    expect(merged?.entries.find((row) => row.id === 1)?.content).toBe('Agent entry.');
    expect(merged?.entries.find((row) => row.id === 0)?.content).toBe(
      'User entry added meanwhile.',
    );
  });

  it('skips updates for entries deleted from the live book', () => {
    const original = book([entry({ id: 1, content: 'Old.' })]);
    const proposed = book([entry({ id: 1, content: 'New.' })]);
    const changes = diffBookChanges(original, proposed);
    const decisions = defaultDecisions(changes);
    const merged = applyBookDecisions(book(), { originalBook: original, proposedBook: proposed }, changes, decisions);
    expect(merged).toBeUndefined();
  });

  it('offers an entry back when you deleted what the run edited, denied until you approve', () => {
    const payload = {
      originalBook: book([entry({ id: 1, content: 'Old.' })]),
      proposedBook: book([entry({ id: 1, content: 'New.' })]),
    };
    const changes = reviewLorebookChanges(payload, book());
    expect(changes).toMatchObject([{ id: 'entry-added:1', content: 'New.', conflict: true }]);
    expect(applyLorebookReview(payload, defaultDecisions(changes), book())).toBeNull();
    const approved = applyLorebookReview(payload, { 'entry-added:1': { approved: true } }, book());
    expect(approved?.entries).toMatchObject([{ id: 1, content: 'New.' }]);
  });

  it('writes a character run onto the latest card so edits made during the run survive', () => {
    const payload = {
      originalSpec: spec(),
      proposedSpec: spec({ description: 'Pirate.' }),
      originalBook: book([entry({ id: 1, content: 'Old.' })]),
      proposedBook: book([
        entry({ id: 1, content: 'Agent rewrite.' }),
        entry({ id: 2, content: 'Agent add.' }),
      ]),
    };
    const latest = {
      spec: spec({ personality: 'Edited during the run.' }),
      book: book([entry({ id: 1, content: 'Old.' }), entry({ id: 2, content: 'User add.' })]),
    };
    const applied = applyCharacterReview(
      payload,
      defaultDecisions(diffCharacterReview(payload)),
      latest,
    );
    expect(applied.spec?.description).toBe('Pirate.');
    expect(applied.spec?.personality).toBe('Edited during the run.');
    expect(applied.book?.entries.map((row) => [row.id, row.content])).toEqual([
      [1, 'Agent rewrite.'],
      [2, 'User add.'],
      [0, 'Agent add.'],
    ]);
  });

  it('writes the agent version of a field both sides changed only when approved', () => {
    const payload = {
      originalSpec: spec(),
      proposedSpec: spec({ description: 'Agent.' }),
      originalBook: book(),
      proposedBook: undefined,
    };
    const latest = { spec: spec({ description: 'User.' }), book: book() };
    const applied = applyCharacterReview(
      payload,
      defaultDecisions(diffCharacterReview(payload)),
      latest,
    );
    expect(applied.spec?.description).toBe('Agent.');
  });

  it('writes a lorebook run onto the latest book', () => {
    const payload = {
      originalBook: book([entry({ id: 1, content: 'A.' }), entry({ id: 2, content: 'B.' })]),
      proposedBook: book([entry({ id: 1, content: 'A.' }), entry({ id: 2, content: 'Agent B.' })]),
    };
    const latest = book([entry({ id: 1, content: 'User A.' }), entry({ id: 2, content: 'B.' })]);
    const applied = applyLorebookReview(
      payload,
      defaultDecisions(diffLorebookReview(payload)),
      latest,
    );
    expect(applied?.entries.map((row) => row.content)).toEqual(['User A.', 'Agent B.']);
  });

  it('reports the new id when an added entry collides with one added in the editor', () => {
    const payload = {
      originalBook: book([entry({ id: 0, content: 'A.' })]),
      proposedBook: book([entry({ id: 0, content: 'A.' }), entry({ id: 1, comment: 'Agent', content: 'Agent.' })]),
    };
    const latest = book([entry({ id: 0, content: 'A.' }), entry({ id: 1, comment: 'User', content: 'User.' })]);
    const changes = diffLorebookReview(payload);
    const decisions = defaultDecisions(changes);
    const renumbered = new Map<number, number>();
    const applied = applyLorebookReview(payload, decisions, latest, renumbered);
    expect(applied?.entries.map((row) => [row.id, row.content])).toEqual([
      [0, 'A.'],
      [1, 'User.'],
      [2, 'Agent.'],
    ]);
    expect([...renumbered]).toEqual([[1, 2]]);
    const edited = { ...decisions, [changes[0].id]: { approved: true, edited: 'Mine.' } };
    expect(formatReviewOutcome(changes, edited, renumbered)).toContain('(#2)');
  });

  it('skips per-greeting edits when the live list shrank', () => {
    const original = spec({ alternate_greetings: ['A.', 'B.'] });
    const proposed = spec({ alternate_greetings: ['A.', 'B edited.'] });
    const changes = diffSpecChanges(original, proposed);
    const decisions = defaultDecisions(changes);
    const merged = applySpecDecisions(spec({ alternate_greetings: ['Only.'] }), changes, decisions);
    expect(merged).toBeUndefined();
  });

  it('appends new greetings instead of dropping them', () => {
    const original = spec({ alternate_greetings: ['A.'] });
    const proposed = spec({ alternate_greetings: ['A.', 'B.'] });
    const changes = diffSpecChanges(original, proposed);
    expect(changes).toHaveLength(1);
    expect(changes[0]).toMatchObject({ kind: 'greeting', index: 1, before: '', after: 'B.' });
    const decisions = defaultDecisions(changes);
    const merged = applySpecDecisions(original, changes, decisions);
    expect(merged?.alternate_greetings).toEqual(['A.', 'B.']);
  });

  it('inserts appended greetings without clobbering concurrent live adds', () => {
    const original = spec({ alternate_greetings: ['A.'] });
    const proposed = spec({ alternate_greetings: ['A.', 'B.'] });
    const changes = diffSpecChanges(original, proposed);
    const decisions = defaultDecisions(changes);
    const merged = applySpecDecisions(spec({ alternate_greetings: ['A.', 'Live.'] }), changes, decisions);
    expect(merged?.alternate_greetings).toEqual(['A.', 'B.', 'Live.']);
  });

  it('keeps multiline greetings intact through list-edit round trips', () => {
    const original = spec({ alternate_greetings: ['A.', 'B.'] });
    const proposed = spec({ alternate_greetings: ['A.'] });
    const changes = diffSpecChanges(original, proposed);
    expect(changes).toHaveLength(1);
    expect(changes[0].kind).toBe('greetings');
    const decisions = defaultDecisions(changes);
    decisions.greetings = { approved: true, edited: 'Line one\nLine two\n---\nB part one\nB part two\n---\n' };
    const merged = applySpecDecisions(original, changes, decisions);
    expect(merged?.alternate_greetings).toEqual(['Line one\nLine two', 'B part one\nB part two']);
  });

  it('fills an empty greeting slot in place instead of inserting a new one', () => {
    const original = spec({ alternate_greetings: ['A.', ''] });
    const proposed = spec({ alternate_greetings: ['A.', 'B.'] });
    const changes = diffSpecChanges(original, proposed);
    const merged = applySpecDecisions(original, changes, defaultDecisions(changes));
    expect(merged?.alternate_greetings).toEqual(['A.', 'B.']);
  });

  it('skips whitespace-only greeting edits instead of saving empty greetings', () => {
    const original = spec({ alternate_greetings: ['A.'] });
    const proposed = spec({ alternate_greetings: ['A.', 'B.'] });
    const changes = diffSpecChanges(original, proposed);
    const decisions = defaultDecisions(changes);
    decisions['greeting:1'] = { approved: true, edited: '   ' };
    expect(applySpecDecisions(original, changes, decisions)).toBeUndefined();
  });
});

describe('parseGreetingsFromEdit', () => {
  it('round-trips multiline greetings through the edit separator', () => {
    const greetings = ['Line one\n\nLine two', 'B part one\nB part two'];
    expect(parseGreetingsFromEdit(formatGreetingsForEdit(greetings))).toEqual(greetings);
  });

  it('keeps a separator-free edit as one greeting so blank lines survive', () => {
    expect(parseGreetingsFromEdit('Para one\n\nPara two')).toEqual(['Para one\n\nPara two']);
  });

  it('drops whitespace-only blocks instead of creating empty greetings', () => {
    expect(parseGreetingsFromEdit('A.\n---\n   \n---\nB.')).toEqual(['A.', 'B.']);
    expect(parseGreetingsFromEdit('   ')).toEqual([]);
  });

  it('keeps --- scene breaks inside a greeting when the list is edited and applied', () => {
    const original = spec({ alternate_greetings: ['Dawn.\n---\nDusk.', 'Rain.', 'Gone.'] });
    const proposed = spec({ alternate_greetings: ['Dawn.\n---\nDusk.', 'Rain.'] });
    const changes = diffSpecChanges(original, proposed);
    const change = changes.find((row) => row.kind === 'greetings');
    if (change?.kind !== 'greetings') throw new Error('expected a greetings change');
    const separator = greetingsEditSeparator(change.after);
    expect(separator).toBe('----');
    const edited = formatGreetingsForEdit(change.after).replace('Rain.', 'Snow.');
    const merged = applySpecDecisions(original, changes, { greetings: { approved: true, edited } });
    expect(merged?.alternate_greetings).toEqual(['Dawn.\n---\nDusk.', 'Snow.']);
  });

  it('keeps a CRLF --- scene break inside a greeting once the textarea turns it into LF', () => {
    const original = spec({ alternate_greetings: ['Dawn.\r\n---\r\nDusk.', 'Rain.', 'Gone.'] });
    const proposed = spec({ alternate_greetings: ['Dawn.\r\n---\r\nDusk.', 'Rain.'] });
    const changes = diffSpecChanges(original, proposed);
    const change = changes.find((row) => row.kind === 'greetings');
    if (change?.kind !== 'greetings') throw new Error('expected a greetings change');
    expect(greetingsEditSeparator(change.after)).toBe('----');
    const edited = formatGreetingsForEdit(change.after).replace(/\r\n/g, '\n').replace('Rain.', 'Snow.');
    const merged = applySpecDecisions(original, changes, { greetings: { approved: true, edited } });
    expect(merged?.alternate_greetings).toEqual(['Dawn.\n---\nDusk.', 'Snow.']);
  });
});

describe('edits made while the agent worked', () => {
  function lorebookRun(original: CharacterBook, proposed: CharacterBook, latest: CharacterBook) {
    const payload = { originalBook: original, proposedBook: proposed };
    const changes = reviewLorebookChanges(payload, latest);
    return { changes, saved: applyLorebookReview(payload, defaultDecisions(changes), latest) };
  }

  function greetingRun(original: string[], proposed: string[], latest: string[]) {
    const payload = {
      originalSpec: spec({ alternate_greetings: original }),
      proposedSpec: spec({ alternate_greetings: proposed }),
      originalBook: book(),
    };
    const live = { spec: spec({ alternate_greetings: latest }), book: book() };
    const changes = reviewCharacterChanges(payload, live);
    const saved = applyCharacterReview(payload, defaultDecisions(changes), live).spec?.alternate_greetings;
    return { conflict: changes.some((change) => change.conflict), saved: saved ?? latest };
  }

  it('keeps a key the user added to an entry the agent rewrote', () => {
    const { changes, saved } = lorebookRun(
      book([entry({ id: 1, extensions: { sticky: 1, cooldown: 1 } })]),
      book([entry({ id: 1, content: 'Agent.', extensions: { sticky: 5, cooldown: 1 } })]),
      book([entry({ id: 1, keys: ['harbor', 'docks'], extensions: { sticky: 1, cooldown: 9 } })]),
    );
    expect(changes[0].conflict).toBeUndefined();
    expect(saved?.entries[0]).toMatchObject({
      content: 'Agent.',
      keys: ['harbor', 'docks'],
      extensions: { sticky: 5, cooldown: 9 },
    });
  });

  it('keeps a book rename when the agent changed scan depth', () => {
    const { saved } = lorebookRun(
      { ...book(), scan_depth: 2 },
      { ...book(), scan_depth: 5 },
      { ...book(), scan_depth: 2, name: 'Renamed' },
    );
    expect(saved).toMatchObject({ name: 'Renamed', scan_depth: 5 });
  });

  it('holds entry text both sides changed, showing the user version', () => {
    const { changes, saved } = lorebookRun(
      book([entry({ id: 1 })]),
      book([entry({ id: 1, content: 'Agent.' })]),
      book([entry({ id: 1, content: 'Mine.' })]),
    );
    expect(changes).toMatchObject([{ conflict: true, beforeContent: 'Mine.', afterContent: 'Agent.' }]);
    expect(saved).toBeNull();
  });

  it('does not delete an entry the user edited without asking', () => {
    const { changes, saved } = lorebookRun(
      book([entry({ id: 1 })]), book(), book([entry({ id: 1, content: 'Mine.' })]),
    );
    expect(changes).toMatchObject([{ kind: 'entry-deleted', conflict: true, content: 'Mine.' }]);
    expect(saved).toBeNull();
  });

  it('drops changes the user already made', () => {
    const same = book([entry({ id: 1, content: 'Same.' })]);
    expect(lorebookRun(book([entry({ id: 1 })]), same, same).changes).toEqual([]);
  });

  it('holds a field both sides changed', () => {
    const payload = { originalSpec: spec(), proposedSpec: spec({ description: 'Agent.' }), originalBook: book() };
    const live = { spec: spec({ description: 'Mine.' }), book: book() };
    const changes = reviewCharacterChanges(payload, live);
    expect(changes).toMatchObject([{ id: 'field:description', conflict: true, before: 'Mine.', after: 'Agent.' }]);
    expect(applyCharacterReview(payload, defaultDecisions(changes), live)).toEqual({});
  });

  it.each([
    ['moved greeting', ['A', 'B', 'C'], ['A', 'B', 'C2'], ['C', 'A', 'B'], ['C2', 'A', 'B']],
    ['deleted greeting', ['A', 'B', 'C'], ['A', 'B2', 'C'], ['B', 'C'], ['B2', 'C']],
    ['greeting added during an agent delete', ['A', 'B'], ['B'], ['A', 'B', 'Mine'], ['B', 'Mine']],
    ['greeting added during an agent add', ['A'], ['A', 'Agent'], ['A', 'Mine'], ['A', 'Mine', 'Agent']],
    ['edit to another greeting', ['A', 'B'], ['A2', 'B'], ['A', 'Mine'], ['A2', 'Mine']],
  ])('lands on the right greeting: %s', (_name, original, proposed, latest, expected) => {
    expect(greetingRun(original, proposed, latest)).toEqual({ conflict: false, saved: expected });
  });

  it.each([
    ['same greeting edited', ['A', 'B'], ['A', 'Agent'], ['A', 'Mine']],
    ['greeting the agent edited was deleted', ['A', 'B'], ['A', 'Agent'], ['A']],
    ['greeting the agent deleted was edited', ['A', 'B'], ['A'], ['A', 'Mine']],
    ['agent reordered while one was edited', ['A', 'B', 'C'], ['B', 'C', 'New'], ['A', 'Mine', 'C']],
    ['duplicate greetings', ['A', 'A'], ['A', 'Agent'], ['Mine', 'A', 'A']],
  ])('asks before touching greetings: %s', (_name, original, proposed, latest) => {
    expect(greetingRun(original, proposed, latest)).toEqual({ conflict: true, saved: latest });
  });

  it('calls a review stale only when something approved changed underneath it', () => {
    const payload = {
      originalSpec: spec(),
      proposedSpec: spec({ description: 'Agent.', scenario: 'Agent.' }),
      originalBook: book(),
    };
    const shown = reviewCharacterChanges(payload, { spec: spec(), book: book() });
    const current = reviewCharacterChanges(payload, { spec: spec({ description: 'Mine.' }), book: book() });
    const decisions = defaultDecisions(shown);
    expect(reviewIsStale(shown, shown, decisions)).toBe(false);
    expect(reviewIsStale(shown, current, decisions)).toBe(true);
    decisions['field:description'] = { approved: false };
    expect(reviewIsStale(shown, current, decisions)).toBe(false);
  });
});

it('does not add an entry again when the review was already applied', () => {
  const payload = { originalBook: book([]), proposedBook: book([entry({ id: 1, content: 'New.' })]) };
  expect(reviewLorebookChanges(payload, payload.proposedBook)).toEqual([]);
  expect(reviewLorebookChanges(payload, book([entry({ id: 1, content: 'Mine.' })]))).toMatchObject([{ kind: 'entry-added' }]);
});
