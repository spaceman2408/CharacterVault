/**
 * @fileoverview Sampler group of the AI section (quick presets, temperature, top-p, max tokens, context).
 * @module components/settings/tabs/SamplerGroup
 */

import React from 'react';
import type { SamplerSettings } from '../../../db/characterTypes';
import { DEFAULT_SETTINGS, MAX_TOKENS_LIMIT } from '../../../db/characterTypes';
import { ContextLengthRows } from '../components/ContextLengthControl';
import { SettingsGroup } from '../components/SettingsGroup';
import { SettingsRow } from '../components/SettingsRow';
import { SliderControl } from '../components/SliderControl';
import type { SettingsTabProps } from '../types';

function applyNamedPreset(
  settings: SamplerSettings,
  presetName: 'creative' | 'balanced' | 'factual'
): SamplerSettings {
  const preset = DEFAULT_SETTINGS.samplerPresets.find((p) =>
    p.id.endsWith(presetName) || p.name.toLowerCase() === presetName
  );
  if (!preset) return settings;
  // Apply sampling knobs only — keep the user's context window.
  const { temperature, topP, maxTokens } = preset.settings;
  return {
    ...settings,
    temperature,
    topP,
    maxTokens,
  };
}

export const SamplerGroup: React.FC<SettingsTabProps> = ({ draft, setDraft }) => {
  const settings = draft.sampler;

  const onChange = (next: SamplerSettings) => {
    setDraft((prev) => ({ ...prev, sampler: next }));
  };

  const handlePreset = (preset: 'creative' | 'balanced' | 'factual') => {
    onChange(applyNamedPreset(settings, preset));
  };

  const updateSetting = <K extends keyof SamplerSettings>(key: K, value: SamplerSettings[K]) => {
    onChange({ ...settings, [key]: value });
  };

  return (
    <SettingsGroup id="ai-sampler" title="Sampler" scope="All presets">
      <SettingsRow id="sampler-quick" label="Quick preset" description="Sets temperature, top P and max tokens.">
        <div className="inline-flex overflow-hidden rounded-lg border border-border-strong">
          {(['creative', 'balanced', 'factual'] as const).map((preset) => (
            <button
              key={preset}
              type="button"
              onClick={() => handlePreset(preset)}
              className="min-h-11 px-3 text-sm font-medium capitalize text-fg-muted transition-colors hover:bg-accent-soft hover:text-accent outline-none! focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-accent/50 md:min-h-9 [&+&]:border-l [&+&]:border-border-strong"
            >
              {preset}
            </button>
          ))}
        </div>
      </SettingsRow>
      <SettingsRow id="sampler-temperature" label="Temperature" htmlFor="temperature" wide>
        <SliderControl
          id="temperature"
          hideLabel
          label="Temperature"
          value={settings.temperature}
          min={0}
          max={2}
          step={0.01}
          onChange={(v) => updateSetting('temperature', v)}
          formatValue={(v) => v.toFixed(2)}
        />
      </SettingsRow>
      <SettingsRow id="sampler-top-p" label="Top P" htmlFor="topP" wide>
        <SliderControl
          id="topP"
          hideLabel
          label="Top P"
          value={settings.topP}
          min={0}
          max={1}
          step={0.01}
          onChange={(v) => updateSetting('topP', v)}
          formatValue={(v) => v.toFixed(2)}
        />
      </SettingsRow>
      <SettingsRow id="sampler-max-tokens" label="Max tokens" htmlFor="maxTokens" wide>
        <SliderControl
          id="maxTokens"
          hideLabel
          label="Max tokens"
          value={settings.maxTokens}
          min={100}
          max={MAX_TOKENS_LIMIT}
          step={100}
          onChange={(v) => updateSetting('maxTokens', Math.round(v))}
          formatValue={(v) => Math.round(v).toString()}
          showWarning={settings.maxTokens >= settings.contextLength}
          warningMessage="Exceeds the context length, leaving no room for the prompt."
        />
      </SettingsRow>
      <ContextLengthRows
        rowId="sampler-context"
        inputId="context-length"
        value={settings.contextLength}
        onChange={(v) => updateSetting('contextLength', v)}
      />
    </SettingsGroup>
  );
};
