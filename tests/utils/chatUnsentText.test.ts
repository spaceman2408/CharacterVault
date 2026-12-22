// @vitest-environment jsdom
import { beforeEach, describe, expect, it } from 'vitest';
import { clearUnsentText, loadUnsavedEdit, loadUnsentText, saveUnsavedEdit, saveUnsentText } from '../../src/utils/chatUnsentText';

describe('unsent chat text', () => {
  beforeEach(() => localStorage.clear());

  it('keeps text per chat and drops it when emptied or the chat goes', () => {
    saveUnsentText('a', 'half a thought');
    saveUnsentText('b', 'other');
    expect(loadUnsentText('a')).toBe('half a thought');
    saveUnsentText('a', '');
    expect(loadUnsentText('a')).toBe('');
    clearUnsentText(['b']);
    expect(localStorage.length).toBe(0);
  });

  it('keeps an unfinished edit until it is dropped, its message changes or the chat goes', () => {
    saveUnsavedEdit('a', 'm', 'Hello', 'Hello there');
    expect(loadUnsavedEdit('a', 'm', 'Hello')).toBe('Hello there');
    expect(loadUnsavedEdit('a', 'm', 'Rewritten')).toBeNull();
    saveUnsavedEdit('a', 'm', 'Hello', 'Hello');
    expect(localStorage.length).toBe(0);
    saveUnsavedEdit('a', 'm', 'Hello', 'Hi');
    saveUnsavedEdit('ab', 'm', 'Hello', 'Hey');
    clearUnsentText(['a']);
    expect(loadUnsavedEdit('a', 'm', 'Hello')).toBeNull();
    expect(loadUnsavedEdit('ab', 'm', 'Hello')).toBe('Hey');
  });
});
