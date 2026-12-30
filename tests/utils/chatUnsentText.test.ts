// @vitest-environment jsdom
import { beforeEach, describe, expect, it } from 'vitest';
import { addRecentGuide, clearUnsentText, loadRecentGuides, loadUnsavedEdit, loadUnsentText, saveAIText, saveUnsavedEdit, saveUnsentText } from '../../src/utils/chatUnsentText';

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

  it('keeps the last 10 guides once each, newest first, until the chat goes', () => {
    let recent: string[] = [];
    for (let i = 1; i <= 12; i += 1) recent = addRecentGuide('a', recent, `guide ${i}`);
    recent = addRecentGuide('a', recent, ' guide 5 ');
    recent = addRecentGuide('a', recent, '  ');
    expect(recent).toHaveLength(10);
    expect(recent.slice(0, 2)).toEqual(['guide 5', 'guide 12']);
    expect(loadRecentGuides('a')).toEqual(recent);
    clearUnsentText(['a']);
    expect(loadRecentGuides('a')).toEqual([]);
  });

  it('leaves out text the AI wrote, unless it was changed', () => {
    saveAIText('a', 'The AI wrote this.\n');
    expect(addRecentGuide('a', ['be brief'], 'The AI wrote this.')).toEqual(['be brief']);
    expect(addRecentGuide('b', [], 'The AI wrote this.')).toEqual(['The AI wrote this.']);
    expect(addRecentGuide('a', ['be brief'], 'I changed this.')).toEqual(['I changed this.', 'be brief']);
    clearUnsentText(['a', 'b']);
    expect(localStorage.length).toBe(0);
  });
});
