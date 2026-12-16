import { describe, expect, it } from 'vitest';
import {
  createBlankLorebookEntry,
  getEntryTiming,
  hasNonDefaultOptions,
  withEntryTiming,
} from '../../../src/components/editor/lorebook/utils';

describe('hasNonDefaultOptions', () => {
  it('is false for a blank entry', () => {
    expect(hasNonDefaultOptions(createBlankLorebookEntry(0))).toBe(false);
  });

  it('is true when activation, matching, or placement differ from defaults', () => {
    const base = createBlankLorebookEntry(1);
    expect(hasNonDefaultOptions({ ...base, excludeRecursion: true })).toBe(true);
    expect(hasNonDefaultOptions({ ...base, selective: true })).toBe(true);
    expect(hasNonDefaultOptions({ ...base, position: 'at_depth' })).toBe(true);
    expect(hasNonDefaultOptions({ ...base, priority: 10 })).toBe(true);
    expect(hasNonDefaultOptions({ ...base, case_sensitive: true })).toBe(true);
    expect(hasNonDefaultOptions({ ...base, name: 'memo' })).toBe(true);
    expect(hasNonDefaultOptions({ ...base, extensions: { cooldown: 3 } })).toBe(true);
    expect(hasNonDefaultOptions({ ...base, extensions: { sticky: 0, delay: null } })).toBe(false);
  });
});

describe('entry timing', () => {
  it('reads positive whole numbers from extensions and treats anything else as off', () => {
    const base = createBlankLorebookEntry(0);
    expect(getEntryTiming({ ...base, extensions: { cooldown: 3 } }, 'cooldown')).toBe(3);
    expect(getEntryTiming({ ...base, extensions: { sticky: null } }, 'sticky')).toBe(0);
    expect(getEntryTiming({ ...base, extensions: { delay: '2' } }, 'delay')).toBe(0);
    expect(getEntryTiming(base, 'cooldown')).toBe(0);
  });

  it('sets a count and removes the key at zero without touching other extensions', () => {
    const base = { ...createBlankLorebookEntry(0), extensions: { context_enabled: false, sticky: 2 } };
    const set = withEntryTiming(base, 'cooldown', 4);
    expect(set.extensions).toEqual({ context_enabled: false, sticky: 2, cooldown: 4 });
    expect(base.extensions).toEqual({ context_enabled: false, sticky: 2 });
    expect(withEntryTiming(set, 'sticky', 0).extensions).toEqual({ context_enabled: false, cooldown: 4 });
  });
});
