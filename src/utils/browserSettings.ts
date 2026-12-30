/**
 * Settings kept in localStorage instead of the database. Backups carry these keys,
 * so a new remembered choice has to be added here. History, dismissed notices,
 * unsent text and the Companion pairing are not settings and stay out.
 */
const KEYS = [
  'theme',
  'theme-light',
  'theme-dark',
  'cv.mascotHidden',
  'cv.agentDockSpot',
  'characterVaultSort',
  'characterVaultLorebookSort',
  'characterVaultPersonaSort',
  'characterVaultPersonaView',
  'creatorNotesPreviewPrefs',
  'charactervault.ui.contextPanelOpen',
  'charactervault.ui.aiChatPanelOpen',
  'charactervault.ui.aiChatPanelWidth',
  'lorebookChatPanelWidth',
  'cv-chat-branches-view',
  'cv-chat-characters-open',
  'cv.chat.inspectorDetail',
  'cv.companion.introHidden',
];

/** One key per SillyTavern profile. */
const FAST_TRANSFERS = 'cv.fastTransfers:';

const isBrowserSetting = (key: string) => KEYS.includes(key) || key.startsWith(FAST_TRANSFERS);

/** Null means the choice was never made, so restoring it goes back to the default. */
export type BrowserSettings = Record<string, string | null>;

const listeners = new Set<() => void>();

/** Runs when a restored backup replaced these settings, so what is on screen can read them again. */
export function onBrowserSettingsRestored(listener: () => void): () => void {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}

/** Undefined when the browser blocks storage. */
export function readBrowserSettings(): BrowserSettings | undefined {
  try {
    const keys = [...KEYS, ...Object.keys(localStorage).filter((key) => key.startsWith(FAST_TRANSFERS))];
    return Object.fromEntries(keys.map((key) => [key, localStorage.getItem(key)]));
  } catch {
    return undefined;
  }
}

/** Every reader checks its own value, so only the shape is checked here. */
export function normalizeBrowserSettings(value: unknown): BrowserSettings | undefined {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return undefined;
  return Object.fromEntries(
    Object.entries(value).filter(([key, item]) => isBrowserSetting(key) && (item === null || typeof item === 'string')),
  );
}

/** Keys missing from an older backup keep their current value. */
export function restoreBrowserSettings(settings: BrowserSettings | undefined): void {
  if (!settings) return;
  try {
    const dropped = Object.keys(localStorage).filter((key) => key.startsWith(FAST_TRANSFERS) && !(key in settings));
    dropped.forEach((key) => localStorage.removeItem(key));
    for (const [key, value] of Object.entries(settings)) {
      if (value === null) localStorage.removeItem(key);
      else localStorage.setItem(key, value);
    }
  } catch { /* Storage may be disabled. */ }
  listeners.forEach((listener) => listener());
}
