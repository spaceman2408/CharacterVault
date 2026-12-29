// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import type { Character } from '../../src/db/characterTypes';
import { sendingNotice } from '../../src/services/companion/characters';
import type { Connection } from '../../src/services/companion/connection';

const connect = (fast: boolean) => ({ vaultFast: fast, tavernFast: fast }) as Connection;
const card = (...tags: string[]) => ({ data: { spec: { tags } } }) as unknown as Character;

describe('sendingNotice', () => {
  it('mentions the tag prompt only for a card with tags', () => {
    expect(sendingNotice(connect(false), card('fantasy'))).toBe('Approve the import in SillyTavern. It may also ask about tags.');
    expect(sendingNotice(connect(false), card(' '))).toBe('Approve the import in SillyTavern.');
  });

  it('still mentions the tag prompt when fast transfers skip the approval', () => {
    expect(sendingNotice(connect(true), card('fantasy'))).toBe('SillyTavern may ask about tags.');
    expect(sendingNotice(connect(true), card())).toBeUndefined();
  });
});
