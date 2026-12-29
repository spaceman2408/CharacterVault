import { beforeEach, describe, expect, it, vi } from 'vitest';
import { recallEditorSection, rememberEditorSection, visitEditorSection } from '../../src/utils/editorSection';

describe('editorSection', () => {
  const store = new Map<string, string>();
  beforeEach(() => {
    store.clear();
    vi.stubGlobal('sessionStorage', {
      getItem: (key: string) => store.get(key) ?? null,
      setItem: (key: string, value: string) => void store.set(key, value),
      removeItem: (key: string) => void store.delete(key),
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

  it('returns to the remembered section after a visit elsewhere', () => {
    rememberEditorSection('a', 'alternate_greetings');
    visitEditorSection('a', 'lorebook');
    expect(recallEditorSection('a')).toBe('lorebook');
    rememberEditorSection('a', 'lorebook');
    visitEditorSection('a');
    expect(recallEditorSection('a')).toBe('alternate_greetings');
  });

  it('remembers where the user moved to during a visit', () => {
    rememberEditorSection('a', 'alternate_greetings');
    visitEditorSection('a', 'lorebook');
    rememberEditorSection('a', 'lorebook');
    rememberEditorSection('a', 'description');
    expect(recallEditorSection('a')).toBe('description');
    rememberEditorSection('a', 'lorebook');
    visitEditorSection('a');
    expect(recallEditorSection('a')).toBe('lorebook');
  });
});
