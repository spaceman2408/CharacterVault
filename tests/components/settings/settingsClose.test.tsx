// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { CharacterSettingsPanel } from '../../../src/components/settings/CharacterSettingsPanel';
import { DEFAULT_CHARACTER_VAULT_SETTINGS } from '../../../src/db/characterTypes';
import { characterSettingsService } from '../../../src/services/CharacterSettingsService';

vi.mock('../../../src/components/settings/hooks/useReloadSettings', () => ({ useReloadSettings: () => async () => {} }));
Element.prototype.scrollIntoView = vi.fn();
Element.prototype.scrollTo = vi.fn() as never;

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

async function setup() {
  vi.spyOn(characterSettingsService, 'getSettings').mockResolvedValue({
    ...DEFAULT_CHARACTER_VAULT_SETTINGS,
    id: 'app-settings',
  });
  const onClose = vi.fn();
  render(<CharacterSettingsPanel isOpen initialTab="chat" onClose={onClose} />);
  const name = await screen.findByLabelText<HTMLInputElement>('Name');
  return { onClose, name };
}

it('asks before closing drops edits that cannot be saved', async () => {
  const { onClose, name } = await setup();
  fireEvent.change(name, { target: { value: '' } });
  const prompt = screen.getByLabelText<HTMLTextAreaElement>('System prompt');
  fireEvent.change(prompt, { target: { value: 'Typed' } });

  fireEvent.click(screen.getByRole('button', { name: 'Close' }));
  const dialog = await screen.findByRole('alertdialog');
  expect(dialog.textContent).toContain('Chat presets need a name');
  expect(onClose).not.toHaveBeenCalled();

  fireEvent.click(screen.getByRole('button', { name: 'Keep editing' }));
  expect(screen.queryByRole('alertdialog')).toBeNull();
  expect(prompt.value).toBe('Typed');

  fireEvent.keyDown(document.body, { key: 'Escape' });
  await screen.findByRole('alertdialog');
  fireEvent.click(screen.getByRole('button', { name: 'Discard' }));
  expect(onClose).toHaveBeenCalledTimes(1);
});

it('closes straight away when there is nothing to lose', async () => {
  const { onClose } = await setup();
  fireEvent.click(screen.getByRole('button', { name: 'Close' }));
  await waitFor(() => expect(onClose).toHaveBeenCalledTimes(1));
  expect(screen.queryByRole('alertdialog')).toBeNull();
});
