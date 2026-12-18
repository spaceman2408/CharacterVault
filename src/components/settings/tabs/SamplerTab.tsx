/**
 * @fileoverview Sampler settings tab (temperature, top-p, presets, etc.).
 * @module components/settings/tabs/SamplerTab
 */

import React from 'react';
import {
  Hash,
  Percent,
  Sliders,
  Target,
  Thermometer,
  Wand2,
} from 'lucide-react';
import type { SamplerSettings } from '../../../db/characterTypes';
import { DEFAULT_SETTINGS } from '../../../db/characterTypes';
import { ContextLengthControl } from '../components/ContextLengthControl';
import { SettingsCard } from '../components/SettingsCard';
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

export const SamplerTab: React.FC<SettingsTabProps> = ({ draft, setDraft }) => {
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
    <div className="space-y-6">
      <SettingsCard>
        <div className="mb-3 flex items-center gap-2">
          <Wand2 className="h-4 w-4 text-fg-muted" />
          <span className="text-sm font-semibold text-fg">
            Quick Presets
          </span>
        </div>
        <div className="flex gap-2">
          {(['creative', 'balanced', 'factual'] as const).map((preset) => (
            <button
              key={preset}
              onClick={() => handlePreset(preset)}
              className="flex-1 rounded-lg border border-border bg-bg px-3 py-2 text-sm font-medium text-fg-muted transition-colors hover:border-accent/40 hover:bg-accent-soft hover:text-accent focus:outline-none focus-visible:ring-2 focus-visible:ring-accent/50"
            >
              <span className="capitalize">{preset}</span>
            </button>
          ))}
        </div>
      </SettingsCard>

      <SettingsCard>
        <div className="flex items-center gap-2 mb-4">
          <Sliders className="w-4 h-4 text-fg-muted" />
          <span className="text-sm font-semibold text-fg-muted">
            Primary Samplers
          </span>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
          <SliderControl
            id="temperature"
            label="Temperature"
            icon={<Thermometer className="w-4 h-4" />}
            value={settings.temperature}
            min={0}
            max={2}
            step={0.1}
            onChange={(v) => updateSetting('temperature', v)}
            formatValue={(v) => v.toFixed(1)}
          />
          <SliderControl
            id="topP"
            label="Top P"
            icon={<Percent className="w-4 h-4" />}
            value={settings.topP}
            min={0}
            max={1}
            step={0.05}
            onChange={(v) => updateSetting('topP', v)}
            formatValue={(v) => v.toFixed(2)}
          />
        </div>
      </SettingsCard>

      <SettingsCard>
        <div className="flex items-center gap-2 mb-4">
          <Target className="w-4 h-4 text-fg-muted" />
          <span className="text-sm font-semibold text-fg-muted">
            Output &amp; Context
          </span>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
          <SliderControl
            id="maxTokens"
            label="Max Tokens"
            icon={<Hash className="w-4 h-4" />}
            value={settings.maxTokens}
            min={100}
            max={8100}
            step={100}
            onChange={(v) => updateSetting('maxTokens', Math.round(v))}
            formatValue={(v) => Math.round(v).toString()}
          />
          <div className="sm:col-span-2">
            <ContextLengthControl
              value={settings.contextLength}
              onChange={(v) => updateSetting('contextLength', v)}
              hint="Maximum context window for AI requests"
            />
          </div>
        </div>
      </SettingsCard>
    </div>
  );
};
