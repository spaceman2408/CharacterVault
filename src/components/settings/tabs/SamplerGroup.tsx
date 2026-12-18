/**
 * @fileoverview Sampler group of the AI section (quick presets, temperature, top-p, max tokens, context).
 * @module components/settings/tabs/SamplerGroup
 */

import React, { useState } from 'react';
import type { SamplerSettings } from '../../../db/characterTypes';
import {
  CONTEXT_LENGTH_CUSTOM_MIN,
  CONTEXT_LENGTH_MAX,
  CONTEXT_LENGTH_PRESETS,
  DEFAULT_SETTINGS,
  clampContextLength,
} from '../../../db/characterTypes';
import { SettingsGroup } from '../components/SettingsGroup';
import { SettingsRow } from '../components/SettingsRow';
import { SliderControl } from '../components/SliderControl';
import type { SettingsTabProps } from '../types';

const PRESET_CONTEXT_VALUES = new Set<number>(CONTEXT_LENGTH_PRESETS.map((p) => p.value));

const selectClass =
  'min-h-11 rounded-lg border border-border-strong bg-surface px-3 text-sm font-medium text-fg focus:outline-none focus:ring-2 focus:ring-accent/50 md:min-h-9';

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
  // Sticky custom mode so choosing "Custom…" while on a preset value still shows the number input
  const [customMode, setCustomMode] = useState(
    () => !PRESET_CONTEXT_VALUES.has(settings.contextLength)
  );
  const isCustomContext =
    customMode || !PRESET_CONTEXT_VALUES.has(settings.contextLength);
  // Raw text while typing so the field can be emptied and retyped; null shows the saved value.
  const [contextText, setContextText] = useState<string | null>(null);

  const onChange = (next: SamplerSettings) => {
    setDraft((prev) => ({ ...prev, sampler: next }));
  };

  const handlePreset = (preset: 'creative' | 'balanced' | 'factual') => {
    setCustomMode(false);
    onChange(applyNamedPreset(settings, preset));
  };

  const updateSetting = <K extends keyof SamplerSettings>(key: K, value: SamplerSettings[K]) => {
    onChange({ ...settings, [key]: value });
  };

  const handleContextSelect = (raw: string) => {
    if (raw === 'custom') {
      setCustomMode(true);
      // Keep current value if already ≥ custom min; otherwise lift 2K → 4K
      const next = Math.max(CONTEXT_LENGTH_CUSTOM_MIN, settings.contextLength);
      if (next !== settings.contextLength) {
        updateSetting('contextLength', clampContextLength(next));
      }
      return;
    }
    setCustomMode(false);
    updateSetting('contextLength', parseInt(raw, 10));
  };

  const handleCustomContextChange = (raw: string) => {
    setContextText(raw);
    const parsed = parseInt(raw, 10);
    if (!Number.isFinite(parsed)) return;
    setCustomMode(true);
    updateSetting('contextLength', parsed);
  };

  const handleCustomContextBlur = () => {
    setContextText(null);
    const clamped = clampContextLength(
      Math.max(CONTEXT_LENGTH_CUSTOM_MIN, settings.contextLength)
    );
    if (clamped !== settings.contextLength) {
      updateSetting('contextLength', clamped);
    }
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
              className="min-h-11 px-3 text-sm font-medium capitalize text-fg-muted transition-colors hover:bg-accent-soft hover:text-accent focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-accent/50 md:min-h-9 [&+&]:border-l [&+&]:border-border-strong"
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
          step={0.1}
          onChange={(v) => updateSetting('temperature', v)}
          formatValue={(v) => v.toFixed(1)}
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
          step={0.05}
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
          max={8100}
          step={100}
          onChange={(v) => updateSetting('maxTokens', Math.round(v))}
          formatValue={(v) => Math.round(v).toString()}
        />
      </SettingsRow>
      <SettingsRow id="sampler-context" label="Context length" htmlFor="context-length">
        <select
          id="context-length"
          value={isCustomContext ? 'custom' : settings.contextLength}
          onChange={(e) => handleContextSelect(e.target.value)}
          className={selectClass}
        >
          {CONTEXT_LENGTH_PRESETS.map((preset) => (
            <option key={preset.value} value={preset.value}>
              {preset.label}
            </option>
          ))}
          <option value="custom">Custom…</option>
        </select>
      </SettingsRow>
      {isCustomContext && (
        <SettingsRow
          id="sampler-context-custom"
          indent
          label="Tokens"
          htmlFor="context-length-custom"
          description={`${CONTEXT_LENGTH_CUSTOM_MIN.toLocaleString()}–${CONTEXT_LENGTH_MAX.toLocaleString()}`}
        >
          <input
            id="context-length-custom"
            type="number"
            min={CONTEXT_LENGTH_CUSTOM_MIN}
            max={CONTEXT_LENGTH_MAX}
            step={1}
            value={contextText ?? settings.contextLength}
            onChange={(e) => handleCustomContextChange(e.target.value)}
            onBlur={handleCustomContextBlur}
            className={`${selectClass} w-36`}
            aria-label="Custom context length in tokens"
          />
        </SettingsRow>
      )}
    </SettingsGroup>
  );
};
