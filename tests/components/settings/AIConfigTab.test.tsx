// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { AIConfigTab } from '../../../src/components/settings/tabs/AIConfigTab';
import { createDefaultDraft } from '../../../src/components/settings/hooks/useSettingsDraft';
import type { SettingsTabProps } from '../../../src/components/settings/types';

afterEach(cleanup);

const baseUrl = 'http://127.0.0.1:5000/v1';

function show(preset: { label: string; baseUrl: string; modelId?: string }) {
  const draft = createDefaultDraft();
  draft.ai = { ...draft.ai, baseUrl, modelId: 'llama', customBaseUrlPresets: [preset] };
  const removeCustomPreset = vi.fn();
  const helpers = { modelProviders: [], filterModelsForUrl: () => [], removeCustomPreset };
  render(<AIConfigTab {...({ draft, setDraft: vi.fn(), helpers } as unknown as SettingsTabProps)} />);
  return removeCustomPreset;
}

describe('saved presets', () => {
  it('shows an older preset without a model as picked, and can remove it', () => {
    const preset = { label: 'My box', baseUrl };
    const remove = show(preset);
    expect((screen.getByLabelText('Preset') as HTMLSelectElement).selectedOptions[0].text).toBe('My box');
    expect(screen.getByRole('button', { name: 'Save as preset' })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Remove' }));
    fireEvent.click(screen.getByRole('button', { name: 'Remove' }));
    expect(remove).toHaveBeenCalledWith(preset);
  });

  it('does not show a preset for another model as picked', () => {
    show({ label: 'Other', baseUrl, modelId: 'mistral' });
    expect((screen.getByLabelText('Preset') as HTMLSelectElement).value).toBe('');
    expect(screen.queryByRole('button', { name: 'Remove' })).toBeNull();
  });
});
