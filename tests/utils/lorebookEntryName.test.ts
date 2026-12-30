import { describe, expect, it } from 'vitest';
import { entryName } from '../../src/utils/lorebookEntryName';

describe('entryName', () => {
  it('uses the title, then the notes, then the first key', () => {
    const entry = { comment: ' Harbor ', name: 'Notes', keys: ['dock', 'port'] };
    expect(entryName(entry)).toBe('Harbor');
    expect(entryName({ ...entry, comment: ' ' })).toBe('Notes');
    expect(entryName({ ...entry, comment: '', name: '' })).toBe('dock');
    expect(entryName({ keys: [] })).toBe('');
  });
});
