// @vitest-environment jsdom
import { beforeEach, describe, expect, it } from 'vitest';
import { clearUnsentText, loadUnsentText, saveUnsentText } from '../../src/utils/chatUnsentText';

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
});
