import { describe, expect, it } from 'vitest';
import {
  applyTagEdits,
  collectLibraryTags,
  countTags,
  filterByTags,
  filterVaultItems,
  matchesNameOrTags,
  mostRecentlyOpened,
  sameTags,
  sortVaultItems,
  type VaultLibraryItem,
} from '../../../src/components/vault/vaultLibrary';

function item(id: string, extra: Partial<VaultLibraryItem> = {}): VaultLibraryItem {
  return { id, name: id, updatedAt: '2026-01-01T00:00:00.000Z', ...extra };
}

describe('filterVaultItems', () => {
  const items = [
    item('Aria', { tags: ['Fantasy'] }),
    item('Bram', { tags: ['scifi'] }),
    item('Cora'),
  ];

  it('returns the same list for a blank query', () => {
    expect(filterVaultItems(items, '   ', matchesNameOrTags)).toBe(items);
  });

  it('matches name or tag, case-insensitive and trimmed', () => {
    expect(filterVaultItems(items, ' fant ', matchesNameOrTags).map((i) => i.id)).toEqual(['Aria']);
    expect(filterVaultItems(items, 'BR', matchesNameOrTags).map((i) => i.id)).toEqual(['Bram']);
  });

  it('finds same-named items by their vault label', () => {
    const fayes = [item('1', { name: 'Faye', vaultLabel: 'Main' }), item('2', { name: 'Faye', vaultLabel: 'Shy version' })];
    expect(filterVaultItems(fayes, 'shy', matchesNameOrTags).map((i) => i.id)).toEqual(['2']);
    expect(filterVaultItems(fayes, 'faye', matchesNameOrTags)).toHaveLength(2);
  });

  it('passes the lowered query to a custom matcher', () => {
    const seen: string[] = [];
    filterVaultItems(items, 'XyZ', (_i, q) => {
      seen.push(q);
      return false;
    });
    expect(seen).toEqual(['xyz', 'xyz', 'xyz']);
  });
});

describe('sortVaultItems', () => {
  it('sorts by name naturally with favorites first', () => {
    const sorted = sortVaultItems(
      [item('b10'), item('b2'), item('a', { favorite: true }), item('B1')],
      'name',
    );
    expect(sorted.map((i) => i.id)).toEqual(['a', 'B1', 'b2', 'b10']);
  });

  it('sorts recent by last opened, then by last edit', () => {
    const sorted = sortVaultItems(
      [
        item('never-old', { updatedAt: '2026-01-01T00:00:00.000Z' }),
        item('opened', { lastOpenedAt: '2026-03-01T00:00:00.000Z' }),
        item('never-new', { updatedAt: '2026-02-01T00:00:00.000Z' }),
      ],
      'recent',
    );
    expect(sorted.map((i) => i.id)).toEqual(['opened', 'never-new', 'never-old']);
  });

  it('sorts created newest first and puts missing dates last', () => {
    const sorted = sortVaultItems(
      [
        item('none'),
        item('old', { createdAt: '2025-01-01T00:00:00.000Z' }),
        item('new', { createdAt: '2026-01-01T00:00:00.000Z' }),
      ],
      'created',
    );
    expect(sorted.map((i) => i.id)).toEqual(['new', 'old', 'none']);
  });

  it('does not mutate the input', () => {
    const input = [item('b'), item('a')];
    sortVaultItems(input, 'name');
    expect(input.map((i) => i.id)).toEqual(['b', 'a']);
  });
});

describe('mostRecentlyOpened', () => {
  it('picks the latest opened item', () => {
    expect(
      mostRecentlyOpened([
        item('a', { lastOpenedAt: '2026-01-01T00:00:00.000Z' }),
        item('b', { lastOpenedAt: '2026-02-01T00:00:00.000Z' }),
      ])?.id,
    ).toBe('b');
  });

  it('is undefined for an empty list', () => {
    expect(mostRecentlyOpened([])).toBeUndefined();
  });
});

describe('applyTagEdits', () => {
  it('removes exact tags and appends new ones in order', () => {
    expect(applyTagEdits(['a', 'b', 'c'], ['d', 'e'], ['b'])).toEqual(['a', 'c', 'd', 'e']);
  });

  it('skips tags already present in another case', () => {
    expect(applyTagEdits(['Fantasy'], ['fantasy', 'Dark', 'dark'], [])).toEqual(['Fantasy', 'Dark']);
  });

  it('can replace a tag with a different casing', () => {
    expect(applyTagEdits(['fantasy'], ['Fantasy'], ['fantasy'])).toEqual(['Fantasy']);
  });

  it('does not mutate the input', () => {
    const current = ['a'];
    applyTagEdits(current, ['b'], ['a']);
    expect(current).toEqual(['a']);
  });
});

describe('sameTags', () => {
  it('compares order and content', () => {
    expect(sameTags(['a', 'b'], ['a', 'b'])).toBe(true);
    expect(sameTags(['a', 'b'], ['b', 'a'])).toBe(false);
    expect(sameTags(['a'], ['a', 'b'])).toBe(false);
  });
});

describe('collectLibraryTags', () => {
  it('dedupes case-insensitively, keeps the first spelling, sorts', () => {
    expect(
      collectLibraryTags([item('x', { tags: ['beta', 'Alpha'] }), item('y', { tags: ['alpha', 'Gamma'] })]),
    ).toEqual(['Alpha', 'beta', 'Gamma']);
  });
});

describe('filterByTags', () => {
  const items = [
    item('a', { tags: ['Fantasy', 'Dark'] }),
    item('b', { tags: ['fantasy'] }),
    item('c'),
  ];

  it('returns the same list when no tags are selected', () => {
    expect(filterByTags(items, [])).toBe(items);
  });

  it('matches case-insensitively', () => {
    expect(filterByTags(items, ['FANTASY']).map((i) => i.id)).toEqual(['a', 'b']);
  });

  it('requires every selected tag', () => {
    expect(filterByTags(items, ['fantasy', 'dark']).map((i) => i.id)).toEqual(['a']);
    expect(filterByTags(items, ['fantasy', 'missing'])).toEqual([]);
  });
});

describe('countTags', () => {
  it('counts each item once per tag, merges casing, most used first', () => {
    expect(
      countTags([
        item('a', { tags: ['Fantasy', 'fantasy', 'Dark'] }),
        item('b', { tags: ['fantasy', 'alpha'] }),
        item('c'),
      ]),
    ).toEqual([
      { tag: 'Fantasy', count: 2 },
      { tag: 'alpha', count: 1 },
      { tag: 'Dark', count: 1 },
    ]);
  });
});
