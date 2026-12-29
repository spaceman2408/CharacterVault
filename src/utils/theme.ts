import { useSyncExternalStore } from 'react';
import { onBrowserSettingsRestored } from './browserSettings';

export type ThemeMode = 'light' | 'dark';

export interface AppTheme {
  id: string;
  label: string;
  mode: ThemeMode;
}

/** Each theme's colors live in `src/themes/<id>.css`, keyed by `data-theme`. */
export const THEMES: AppTheme[] = [
  { id: 'light', label: 'Light', mode: 'light' },
  { id: 'paper', label: 'Paper', mode: 'light' },
  { id: 'pastel', label: 'Pastel', mode: 'light' },
  { id: 'sky', label: 'Sky', mode: 'light' },
  { id: 'dark', label: 'Dark', mode: 'dark' },
  { id: 'black', label: 'Black', mode: 'dark' },
  { id: 'violet', label: 'Violet', mode: 'dark' },
  { id: 'forest', label: 'Forest', mode: 'dark' },
  { id: 'ember', label: 'Ember', mode: 'dark' },
  { id: 'contrast', label: 'High contrast', mode: 'dark' },
];

export interface ThemeState {
  mode: ThemeMode;
  /** The theme used in each mode; the sun/moon button switches between them. */
  light: string;
  dark: string;
}

/** index.html reads these same keys before first paint. */
const MODE_KEY = 'theme';
const THEME_KEYS: Record<ThemeMode, string> = { light: 'theme-light', dark: 'theme-dark' };

function themeFor(mode: ThemeMode, id: string | null): string {
  return THEMES.some((theme) => theme.mode === mode && theme.id === id) ? (id as string) : mode;
}

export function readThemeState(storage: Pick<Storage, 'getItem'>): ThemeState {
  return {
    mode: storage.getItem(MODE_KEY) === 'light' ? 'light' : 'dark',
    light: themeFor('light', storage.getItem(THEME_KEYS.light)),
    dark: themeFor('dark', storage.getItem(THEME_KEYS.dark)),
  };
}

export function withTheme(state: ThemeState, id: string): ThemeState {
  const theme = THEMES.find((entry) => entry.id === id);
  return theme ? { ...state, mode: theme.mode, [theme.mode]: theme.id } : state;
}

function loadState(): ThemeState {
  try {
    return readThemeState(localStorage);
  } catch {
    return { mode: 'dark', light: 'light', dark: 'dark' };
  }
}

let state = loadState();
const listeners = new Set<() => void>();

function show(next: ThemeState): void {
  state = next;
  const root = document.documentElement;
  root.classList.add('theme-switching');
  root.dataset.theme = next[next.mode];
  root.classList.toggle('dark', next.mode === 'dark');
  listeners.forEach((listener) => listener());
  requestAnimationFrame(() => requestAnimationFrame(() => root.classList.remove('theme-switching')));
}

onBrowserSettingsRestored(() => show(loadState()));

function change(next: ThemeState): void {
  show(next);
  try {
    localStorage.setItem(MODE_KEY, next.mode);
    localStorage.setItem(THEME_KEYS.light, next.light);
    localStorage.setItem(THEME_KEYS.dark, next.dark);
  } catch { /* Storage may be disabled. */ }
}

export function setTheme(id: string): void {
  change(withTheme(state, id));
}

export function toggleThemeMode(): void {
  change({ ...state, mode: state.mode === 'dark' ? 'light' : 'dark' });
}

function handleStorage(event: StorageEvent): void {
  if (event.key === null || event.key.startsWith(MODE_KEY)) show(loadState());
}

function subscribe(listener: () => void): () => void {
  if (listeners.size === 0) window.addEventListener('storage', handleStorage);
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
    if (listeners.size === 0) window.removeEventListener('storage', handleStorage);
  };
}

export function useTheme(): ThemeState {
  return useSyncExternalStore(subscribe, () => state);
}
