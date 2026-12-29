// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { DEFAULT_CHARACTER_VAULT_SETTINGS, type CharacterVaultSettings } from '../../src/db/characterTypes';
import { buildSettingsBackup, parseSettingsBackup, withoutPersonas } from '../../src/services/SettingsBackupService';
import { onBrowserSettingsRestored, restoreBrowserSettings } from '../../src/utils/browserSettings';

const saved: CharacterVaultSettings = { ...DEFAULT_CHARACTER_VAULT_SETTINGS, id: 'app-settings' };
const backup = () => JSON.parse(JSON.stringify(withoutPersonas(buildSettingsBackup(saved, false))));
const restore = (file: unknown) => restoreBrowserSettings(parseSettingsBackup(file).settings.browser);

beforeEach(() => localStorage.clear());

describe('browser settings in backups', () => {
  it('brings back every choice and resets the ones that were never made', () => {
    localStorage.setItem('theme', 'light');
    localStorage.setItem('theme-light', 'paper');
    localStorage.setItem('characterVaultSort', 'recent');
    localStorage.setItem('cv.fastTransfers:http://a/user', 'true');
    const file = backup();

    localStorage.clear();
    localStorage.setItem('theme', 'dark');
    localStorage.setItem('cv.mascotHidden', '1');
    localStorage.setItem('cv.fastTransfers:http://b/user', 'true');
    localStorage.setItem('unrelated', 'kept');
    const listener = vi.fn();
    const stop = onBrowserSettingsRestored(listener);
    restore(file);
    stop();

    expect({ ...localStorage }).toEqual({
      theme: 'light',
      'theme-light': 'paper',
      characterVaultSort: 'recent',
      'cv.fastTransfers:http://a/user': 'true',
      unrelated: 'kept',
    });
    expect(listener).toHaveBeenCalledOnce();
  });

  it('leaves out the Companion pairing and ignores keys that are not settings', () => {
    localStorage.setItem('cv.companion.pair', 'secret');
    const file = backup();
    expect(JSON.stringify(file)).not.toContain('secret');
    file.settings.browser['cv.companion.pair'] = 'planted';
    file.settings.browser.theme = { not: 'a string' };
    localStorage.setItem('theme', 'light');
    restore(file);
    expect(localStorage.getItem('cv.companion.pair')).toBe('secret');
    expect(localStorage.getItem('theme')).toBe('light');
  });

  it('keeps the current choices when the backup is older', () => {
    localStorage.setItem('theme-dark', 'ember');
    const file = backup();
    delete file.settings.browser;
    restore(file);
    expect(localStorage.getItem('theme-dark')).toBe('ember');
  });
});
