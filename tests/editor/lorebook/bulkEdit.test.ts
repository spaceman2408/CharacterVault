import { describe, expect, it } from 'vitest';
import {
  applyBulkPatch,
  describeBulkPatch,
  EMPTY_BULK_PATCH,
  readBulkFlag,
  type BulkPatch,
} from '../../../src/components/editor/lorebook/bulkEdit';
import { createBlankLorebookEntry } from '../../../src/components/editor/lorebook/utils';
import type { LorebookEntry } from '../../../src/db/characterTypes';

function entry(id: number, extra: Partial<LorebookEntry> = {}): LorebookEntry {
  return { ...createBlankLorebookEntry(id), ...extra };
}

function patch(extra: Partial<BulkPatch>): BulkPatch {
  return { ...EMPTY_BULK_PATCH, flags: {}, timing: {}, ...extra };
}

describe('applyBulkPatch', () => {
  it('changes only the chosen entries and only the staged fields', () => {
    const entries = [entry(0, { constant: true }), entry(1), entry(2, { comment: 'Keep me' })];
    const result = applyBulkPatch(entries, [1, 2], patch({ flags: { excludeRecursion: true, enabled: false } }));

    expect(result[0]).toBe(entries[0]);
    expect(result[1]).toMatchObject({ excludeRecursion: true, enabled: false });
    expect(result[2]).toMatchObject({ excludeRecursion: true, enabled: false, comment: 'Keep me' });
    expect(result[2].constant).toBeUndefined();
  });

  it('returns the same array when nothing is staged or nothing is selected', () => {
    const entries = [entry(0)];
    expect(applyBulkPatch(entries, [0], EMPTY_BULK_PATCH)).toBe(entries);
    expect(applyBulkPatch(entries, [], patch({ flags: { constant: true } }))).toBe(entries);
  });

  it('stores AI context in extensions', () => {
    const [result] = applyBulkPatch([entry(0, { extensions: { sticky: 2 } })], [0], patch({ flags: { context: false } }));
    expect(result.extensions).toEqual({ sticky: 2, context_enabled: false });
    expect(readBulkFlag(result, 'context')).toBe(false);
  });

  it('maps selective Off and logic choices', () => {
    const entries = [entry(0, { selective: true, selectiveLogic: 2 })];
    expect(applyBulkPatch(entries, [0], patch({ selective: 'off' }))[0]).toMatchObject({
      selective: false,
      selectiveLogic: 2,
    });
    expect(applyBulkPatch([entry(1)], [1], patch({ selective: 3 }))[0]).toMatchObject({
      selective: true,
      selectiveLogic: 3,
    });
  });

  it('drops the stored SillyTavern slot only when the position changes', () => {
    const stayed = entry(0, { position: 'before_char', extensions: { _st_position: 2 } });
    const moved = entry(1, { position: 'after_char', extensions: { _st_position: 3 } });
    const [a, b] = applyBulkPatch([stayed, moved], [0, 1], patch({ position: 'before_char' }));
    expect(a.extensions._st_position).toBe(2);
    expect(b.position).toBe('before_char');
    expect(b.extensions._st_position).toBeUndefined();
  });

  it('gives entries moved to depth the default depth and role, and edits depth only at depth', () => {
    const [moved] = applyBulkPatch([entry(0)], [0], patch({ position: 'at_depth' }));
    expect(moved).toMatchObject({ position: 'at_depth', depth: 4, role: 0 });

    const atDepth = entry(1, { position: 'at_depth', depth: 2, role: 1 });
    const before = entry(2, { position: 'before_char' });
    const [a, b] = applyBulkPatch([atDepth, before], [1, 2], patch({ depth: 6, role: 2 }));
    expect(a).toMatchObject({ depth: 6, role: 2 });
    expect(b.depth).toBeUndefined();
    expect(b.role).toBeUndefined();
  });

  it('sets and clears timed effects', () => {
    const entries = [entry(0, { extensions: { cooldown: 5, sticky: 1 } }), entry(1)];
    const result = applyBulkPatch(entries, [0, 1], patch({ timing: { cooldown: 3, sticky: 0 } }));
    expect(result[0].extensions).toEqual({ cooldown: 3 });
    expect(result[1].extensions).toEqual({ cooldown: 3 });
  });

  it('turns on probability when a value under 100 is set, unless Use % is staged too', () => {
    const [on] = applyBulkPatch([entry(0)], [0], patch({ probability: 40 }));
    expect(on).toMatchObject({ probability: 40, useProbability: true });

    const [off] = applyBulkPatch(
      [entry(1)],
      [1],
      patch({ probability: 40, flags: { useProbability: false } }),
    );
    expect(off).toMatchObject({ probability: 40, useProbability: false });
  });
});

describe('describeBulkPatch', () => {
  it('lists each staged change once with its card', () => {
    const changes = describeBulkPatch(
      patch({
        flags: { preventRecursion: true },
        selective: 'off',
        position: 'at_depth',
        timing: { cooldown: 3 },
        probability: 50,
      }),
    );
    expect(changes).toEqual([
      { group: 'recursion', text: 'Prevent further recursion → On' },
      { group: 'triggers', text: 'Selective → Off' },
      { group: 'placement', text: 'Position → At Depth' },
      { group: 'timing', text: 'Cooldown → 3' },
      { group: 'chance', text: 'Probability → 50%' },
    ]);
    expect(describeBulkPatch(EMPTY_BULK_PATCH)).toEqual([]);
  });
});
