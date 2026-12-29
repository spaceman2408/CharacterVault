import { describe, expect, it } from 'vitest';
import { sameTavernProfile } from '../../src/utils/tavernProfile';

describe('sameTavernProfile', () => {
  it.each(['http://127.0.0.1:8000/default-user', 'http://[::1]:8000/default-user', 'http://localhost:8000/default-user'])(
    'matches localhost with %s', (profile) => {
      expect(sameTavernProfile('http://localhost:8000/default-user', profile)).toBe(true);
    });

  it.each([
    'http://127.0.0.1:8001/default-user',
    'https://127.0.0.1:8000/default-user',
    'http://127.0.0.1:8000/other-user',
    'http://127.0.0.1.example.com:8000/default-user',
    'http://192.168.1.5:8000/default-user',
    undefined,
  ])('keeps localhost apart from %s', (profile) => {
    expect(sameTavernProfile('http://localhost:8000/default-user', profile)).toBe(false);
  });

  it('does not match two missing profiles', () => {
    expect(sameTavernProfile(undefined, undefined)).toBe(false);
  });
});
