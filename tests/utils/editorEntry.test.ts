import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  recallEditorEntry,
  recallEditorGreeting,
  rememberEditorEntry,
  rememberEditorGreeting,
} from '../../src/utils/editorEntry';

describe('editorEntry', () => {
  const store = new Map<string, string>();
  beforeEach(() => {
    store.clear();
    vi.stubGlobal('sessionStorage', {
      getItem: (key: string) => store.get(key) ?? null,
      setItem: (key: string, value: string) => void store.set(key, value),
    });
  });

  it('remembers an entry per character', () => {
    rememberEditorEntry('a', { id: 0, open: true });
    expect(recallEditorEntry('a')).toEqual({ id: 0, open: true });
    expect(recallEditorEntry('b')).toBeUndefined();
  });

  it('keeps greetings apart from lorebook entries', () => {
    rememberEditorEntry('a', { id: 7, open: false });
    rememberEditorGreeting('a', { id: 2, open: true });
    expect(recallEditorGreeting('a')).toEqual({ id: 2, open: true });
    expect(recallEditorEntry('a')).toEqual({ id: 7, open: false });
  });

  it('ignores a value it cannot read', () => {
    store.set('cv.editor.entry.a', 'gone');
    expect(recallEditorEntry('a')).toBeUndefined();
  });
});
