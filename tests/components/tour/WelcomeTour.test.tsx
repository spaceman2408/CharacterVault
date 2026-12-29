// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter, useLocation } from 'react-router-dom';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { CharacterSelectionView } from '../../../src/components/vault';

const COMPLETED_KEY = 'charactervault-tour-completed';
const TAB_KEY = 'characterVaultActiveTab';
const { openFilePicker } = vi.hoisted(() => ({ openFilePicker: vi.fn() }));

vi.mock('../../../src/context', () => ({
  useCharacterContext: () => ({ characterListItems: [], isLoading: false, settings: null }),
  useLorebookContext: () => ({ lorebookListItems: [], isLoading: false }),
}));
vi.mock('../../../src/hooks/usePersonaVault', () => ({
  usePersonaVault: () => ({ library: { items: [] }, loading: true, dialogs: null }),
}));
vi.mock('../../../src/hooks/useCompanionNotice', () => ({ useCompanionNotice: () => ({ notice: null }) }));
vi.mock('../../../src/components/vault/useLorebookLinks', () => ({ useLorebookLinks: () => ({}) }));
vi.mock('../../../src/components/vault/useVaultLibrary', () => ({ useVaultLibrary: () => ({ searchQuery: '' }) }));
vi.mock('../../../src/components/vault/useVaultIO', () => ({
  useVaultIO: () => ({
    // Records which library an import would land in at the moment the picker opens.
    openFilePicker: () => openFilePicker(screen.getByRole('button', { name: /^Characters/ }).getAttribute('aria-pressed')),
  }),
}));
vi.mock('../../../src/components/vault/CharacterVaultView', () => ({ CharacterVaultView: () => null }));
vi.mock('../../../src/components/vault/LorebookVaultView', () => ({ LorebookVaultView: () => null }));
vi.mock('../../../src/components/vault/PersonaVaultView', () => ({ PersonaVaultView: () => null }));
vi.mock('../../../src/components/settings/CharacterSettingsPanel', () => ({
  CharacterSettingsPanel: ({ isOpen, initialTab }: { isOpen: boolean; initialTab?: string }) =>
    isOpen ? <p>Settings: {initialTab ?? 'list'}</p> : null,
}));

function Path() {
  return <p>Path: {useLocation().pathname}</p>;
}

function renderVault(path = '/') {
  return render(<MemoryRouter initialEntries={[path]}><CharacterSelectionView /><Path /></MemoryRouter>);
}

const tour = () => screen.queryByRole('dialog');
const click = (name: string | RegExp) => fireEvent.click(screen.getByRole('button', { name }));
const goToEnd = () => click(/^Page 6/);

beforeEach(() => localStorage.clear());
afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

it('opens on a first visit and stays closed once finished', () => {
  const { unmount } = renderVault();
  for (let page = 0; page < 5; page++) click('Next');
  expect(screen.getByRole('heading', { name: 'Where do you want to start?' })).toBe(document.activeElement);
  click('Look around');
  expect(tour()).toBeNull();
  expect(localStorage.getItem(COMPLETED_KEY)).toBe('true');

  unmount();
  renderVault();
  expect(tour()).toBeNull();
});

it('opens once for people who finished the old tutorial', () => {
  localStorage.setItem('charactervault-tutorial-completed', 'true');
  const { unmount } = renderVault();
  expect(tour()).toBeTruthy();
  click('Skip');
  unmount();
  renderVault();
  expect(tour()).toBeNull();
});

it.each([
  ['the skip button', () => click('Skip')],
  ['Escape', () => fireEvent.keyDown(document.body, { key: 'Escape' })],
])('can be skipped with %s', (_name, skip) => {
  renderVault();
  skip();
  expect(tour()).toBeNull();
  expect(localStorage.getItem(COMPLETED_KEY)).toBe('true');
});

it('waits for the main library when the first visit is to personas', () => {
  renderVault('/personas');
  expect(tour()).toBeNull();
});

it('replays from the help icon, starts at page one and hands focus back', () => {
  localStorage.setItem(COMPLETED_KEY, 'true');
  renderVault();
  const help = screen.getByRole('button', { name: 'Replay tour' });
  help.focus();
  fireEvent.click(help);
  expect(screen.getByRole('heading', { name: 'Welcome to your vault' })).toBeTruthy();
  click('Skip');
  expect(document.activeElement).toBe(help);
});

it('moves with the arrow keys and keeps Tab inside', () => {
  renderVault();
  fireEvent.keyDown(document.body, { key: 'ArrowLeft' });
  expect(screen.getByRole('heading', { name: 'Welcome to your vault' })).toBeTruthy();
  fireEvent.keyDown(document.body, { key: 'ArrowRight' });
  expect(screen.getByRole('heading', { name: 'Write it yourself, or start from an idea' })).toBeTruthy();
  screen.getByRole('button', { name: 'Next' }).focus();
  fireEvent.keyDown(document.activeElement!, { key: 'Tab' });
  expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Skip' }));
  fireEvent.keyDown(document.activeElement!, { key: 'Tab', shiftKey: true });
  expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Next' }));
});

it('keeps keyboard focus on the demo when its buttons change', () => {
  renderVault();
  click('Next');
  const enhance = screen.getByRole('button', { name: /Enhance/ });
  enhance.focus();
  fireEvent.click(enhance);
  const reject = screen.getByRole('button', { name: 'Reject' });
  reject.focus();
  fireEvent.click(reject);
  expect(document.activeElement).toBe(screen.getByRole('button', { name: /Enhance/ }));
});

it('has Vega explain what is clicked, until the page changes', () => {
  renderVault();
  expect(screen.getByText(/Hi, I'm Vega!/)).toBeTruthy();
  click(/^Saltmere/);
  expect(screen.getByText(/^A lorebook holds facts/)).toBeTruthy();
  expect(screen.queryByText(/Hi, I'm Vega!/)).toBeNull();
  click('Next');
  click('Back');
  expect(screen.getByText(/Hi, I'm Vega!/)).toBeTruthy();
});

it('shows a snapshot rolling back an accepted rewrite', () => {
  renderVault();
  click('Next');
  click(/Enhance/);
  click('Accept');
  expect(screen.getByText(/counts every ship/)).toBeTruthy();
  click('Snapshots');
  expect(screen.queryByText(/counts every ship/)).toBeNull();
  expect(screen.getByText(/^Rolled back!/)).toBeTruthy();
});

it.each([
  ['Skip', () => click('Skip')],
  ['Create one', () => { goToEnd(); click(/^Create one/); }],
])('sends Vega to his corner on %s, once the tour is gone', (_name, leave) => {
  const onLanding = vi.fn(() => expect(tour()).toBeNull());
  window.addEventListener('vega-landing', onLanding);
  renderVault();
  leave();
  window.removeEventListener('vega-landing', onLanding);
  expect(onLanding).toHaveBeenCalledOnce();
});

it('imports cards into the character library, even from the lorebook tab', () => {
  localStorage.setItem(TAB_KEY, 'lorebooks');
  renderVault();
  goToEnd();
  click(/^Import a card/);
  expect(openFilePicker).toHaveBeenCalledExactlyOnceWith('true');
  expect(tour()).toBeNull();
  expect(localStorage.getItem(COMPLETED_KEY)).toBe('true');
});

it('starts a new character, even from the lorebook tab', () => {
  localStorage.setItem(TAB_KEY, 'lorebooks');
  renderVault();
  goToEnd();
  click(/^Create one/);
  expect(tour()).toBeNull();
  expect(screen.getByPlaceholderText('Character name...')).toBeTruthy();
});

it('opens the Companion page', () => {
  renderVault();
  goToEnd();
  click(/^Connect SillyTavern/);
  expect(screen.getByText('Path: /companion')).toBeTruthy();
});

it('opens the AI settings, while the gear still opens the full list', () => {
  renderVault();
  goToEnd();
  click('Set up AI');
  expect(tour()).toBeNull();
  expect(screen.getByText('Settings: ai')).toBeTruthy();
  click('Settings');
  expect(screen.getByText('Settings: list')).toBeTruthy();
});
