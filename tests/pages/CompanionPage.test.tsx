// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, expect, it } from 'vitest';
import { CompanionPage } from '../../src/pages/CompanionPage';

afterEach(() => {
  cleanup();
  localStorage.clear();
});

const open = (path = '/companion') => render(
  <MemoryRouter initialEntries={[path]}><CompanionPage /></MemoryRouter>,
);
const intro = () => screen.queryByText('Pair SillyTavern with your Vault');

it('introduces the Companion before setup until it is dismissed for good, and reopens from About', () => {
  open();
  expect(intro()).toBeTruthy();
  expect(screen.queryByText('How to connect')).toBeNull();
  fireEvent.click(screen.getByRole('button', { name: 'Show me how' }));
  expect(screen.getByText('How to connect')).toBeTruthy();
  cleanup();

  open();
  fireEvent.click(screen.getByLabelText("Don't show this again"));
  fireEvent.click(screen.getByRole('button', { name: 'Show me how' }));
  cleanup();

  open();
  expect(intro()).toBeNull();
  fireEvent.click(screen.getByRole('button', { name: 'About' }));
  expect(intro()).toBeTruthy();
});

it('goes straight to the approval when opened from SillyTavern', () => {
  open(`/companion?origin=http://127.0.0.1:8000&session=${crypto.randomUUID()}`);
  expect(intro()).toBeNull();
  expect(screen.getByText('Connect to SillyTavern?')).toBeTruthy();
});

it('gives the address to paste when the Vault is not the default one', () => {
  open();
  fireEvent.click(screen.getByRole('button', { name: 'Show me how' }));
  expect(screen.getByText(location.origin + location.pathname)).toBeTruthy();
  expect(screen.getByRole('button', { name: 'Copy extension link' })).toBeTruthy();
  expect(screen.getByText(/Only self-hosted Vaults need this/)).toBeTruthy();
});
