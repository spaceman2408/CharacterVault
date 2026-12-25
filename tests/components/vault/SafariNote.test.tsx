// @vitest-environment jsdom
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { SafariNote } from '../../../src/components/vault/SafariNote';

const IPHONE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_7 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko)';
const SAFARI = `${IPHONE} Version/26.0 Mobile/15E148 Safari/604.1`;

const browser = (userAgent: string, vendor: string, standalone = false) => {
  vi.spyOn(navigator, 'userAgent', 'get').mockReturnValue(userAgent);
  vi.spyOn(navigator, 'vendor', 'get').mockReturnValue(vendor);
  window.matchMedia = vi.fn().mockReturnValue({ matches: standalone });
};
const shown = () => {
  render(<SafariNote onBackup={vi.fn()} />);
  return screen.queryByText(/Safari can delete your vault/) !== null;
};

beforeEach(() => localStorage.clear());
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

it('warns in Safari and stays away once dismissed', () => {
  browser(SAFARI, 'Apple Computer, Inc.');
  expect(shown()).toBe(true);
  fireEvent.click(screen.getByRole('button', { name: 'Dismiss Safari note' }));
  expect(screen.queryByText(/Safari can delete/)).toBeNull();
  cleanup();
  expect(shown()).toBe(false);
});

it.each([
  ['a Home Screen app', SAFARI, 'Apple Computer, Inc.', true],
  ['Chrome on iPhone', `${IPHONE} CriOS/140.0 Mobile/15E148 Safari/604.1`, 'Apple Computer, Inc.', false],
  ['Chrome', 'Mozilla/5.0 (Windows NT 10.0) Chrome/145.0 Safari/537.36', 'Google Inc.', false],
  ['Firefox', 'Mozilla/5.0 (Windows NT 10.0; rv:140.0) Gecko/20100101 Firefox/140.0', '', false],
])('says nothing in %s', (_name, userAgent, vendor, standalone) => {
  browser(userAgent, vendor, standalone);
  expect(shown()).toBe(false);
});
