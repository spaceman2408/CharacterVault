import React, { useState } from 'react';
import { BookOpen } from 'lucide-react';
import {
  CONTEXT_LENGTH_CUSTOM_MIN,
  CONTEXT_LENGTH_MAX,
  CONTEXT_LENGTH_PRESETS,
  clampContextLength,
} from '../../../db/characterTypes';

const PRESET_CONTEXT_VALUES = new Set<number>(CONTEXT_LENGTH_PRESETS.map((p) => p.value));

interface ContextLengthControlProps {
  value: number;
  onChange: (value: number) => void;
  hint: string;
}

export function ContextLengthControl({ value, onChange, hint }: ContextLengthControlProps): React.ReactElement {
  // Sticky custom mode so choosing "Custom…" while on a preset value still shows the number input
  const [customMode, setCustomMode] = useState(() => !PRESET_CONTEXT_VALUES.has(value));
  const isCustomContext = customMode || !PRESET_CONTEXT_VALUES.has(value);
  // Raw text while typing so the field can be emptied and retyped; null shows the saved value.
  const [contextText, setContextText] = useState<string | null>(null);

  const handleSelect = (raw: string) => {
    if (raw === 'custom') {
      setCustomMode(true);
      // Keep current value if already ≥ custom min; otherwise lift 2K → 4K
      const next = Math.max(CONTEXT_LENGTH_CUSTOM_MIN, value);
      if (next !== value) onChange(clampContextLength(next));
      return;
    }
    setCustomMode(false);
    onChange(parseInt(raw, 10));
  };

  const handleCustomChange = (raw: string) => {
    setContextText(raw);
    const parsed = parseInt(raw, 10);
    if (!Number.isFinite(parsed)) return;
    setCustomMode(true);
    onChange(parsed);
  };

  const handleCustomBlur = () => {
    setContextText(null);
    const clamped = clampContextLength(Math.max(CONTEXT_LENGTH_CUSTOM_MIN, value));
    if (clamped !== value) onChange(clamped);
  };

  return (
    <div>
      <label className="flex items-center gap-2 text-sm font-medium text-fg-muted mb-2">
        <span className="p-1.5 rounded-md bg-muted text-fg-muted">
          <BookOpen className="w-4 h-4" />
        </span>
        Context Length
      </label>
      <select
        value={isCustomContext ? 'custom' : value}
        onChange={(e) => handleSelect(e.target.value)}
        className="w-full px-3 py-2.5 border border-border-strong rounded-lg bg-surface text-fg text-sm font-medium focus:outline-none focus:ring-2 focus:ring-accent/50 transition-all duration-200"
      >
        {CONTEXT_LENGTH_PRESETS.map((preset) => (
          <option key={preset.value} value={preset.value}>
            {preset.label}
          </option>
        ))}
        <option value="custom">Custom…</option>
      </select>
      {isCustomContext && (
        <input
          type="number"
          min={CONTEXT_LENGTH_CUSTOM_MIN}
          max={CONTEXT_LENGTH_MAX}
          step={1}
          value={contextText ?? value}
          onChange={(e) => handleCustomChange(e.target.value)}
          onBlur={handleCustomBlur}
          className="mt-2 w-full px-3 py-2.5 border border-border-strong rounded-lg bg-surface text-fg text-sm font-medium focus:outline-none focus:ring-2 focus:ring-accent/50 transition-all duration-200"
          aria-label="Custom context length in tokens"
        />
      )}
      <p className="mt-2 text-xs text-fg-muted">
        {hint}
        {isCustomContext
          ? ` (custom: ${CONTEXT_LENGTH_CUSTOM_MIN.toLocaleString()}–${CONTEXT_LENGTH_MAX.toLocaleString()} tokens)`
          : ' (presets up to 1M, or Custom…)'}
      </p>
    </div>
  );
}
