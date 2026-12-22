import { beforeEach, describe, expect, it, vi } from 'vitest';
import { recallEditorSection, rememberEditorSection } from '../../src/utils/editorSection';

describe('editorSection', () => {
  const store = new Map<string, string>();
  beforeEach(() => {
    store.clear();
    vi.stubGlobal('sessionStorage', {
      getItem: (key: string) => store.get(key) ?? null,
      setItem: (key: string, value: string) => void store.set(key, value),
    });
  });

  it('remembers a section per character', () => {
    rememberEditorSection('a', 'lorebook');
    expect(recallEditorSection('a')).toBe('lorebook');
    expect(recallEditorSection('b')).toBeUndefined();
  });

  it('ignores a section that no longer exists', () => {
    store.set('cv.editor.section.a', 'gone');
    expect(recallEditorSection('a')).toBeUndefined();
  });
});
