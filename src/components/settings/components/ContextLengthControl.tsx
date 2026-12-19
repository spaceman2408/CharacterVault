import React, { useState } from 'react';
import {
  CONTEXT_LENGTH_CUSTOM_MIN,
  CONTEXT_LENGTH_MAX,
  CONTEXT_LENGTH_PRESETS,
  clampContextLength,
} from '../../../db/characterTypes';
import { SettingsRow } from './SettingsRow';

const PRESET_CONTEXT_VALUES = new Set<number>(CONTEXT_LENGTH_PRESETS.map((p) => p.value));

const selectClass =
  'min-h-11 rounded-lg border border-border-strong bg-surface px-3 text-sm font-medium text-fg outline-none! focus:ring-2 focus:ring-accent/50 md:min-h-9';

interface ContextLengthRowsProps {
  value: number;
  onChange: (value: number) => void;
  /** Row anchor; the custom row gets `${rowId}-custom`. */
  rowId: string;
  /** Select id; the custom input gets `${inputId}-custom`. */
  inputId: string;
  description?: string;
}

/** Context length as settings rows: a preset select, plus a custom token row when needed. */
export function ContextLengthRows({
  value,
  onChange,
  rowId,
  inputId,
  description,
}: ContextLengthRowsProps): React.ReactElement {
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
    <>
      <SettingsRow id={rowId} label="Context length" htmlFor={inputId} description={description}>
        <select
          id={inputId}
          value={isCustomContext ? 'custom' : value}
          onChange={(e) => handleSelect(e.target.value)}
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
          id={`${rowId}-custom`}
          indent
          label="Tokens"
          htmlFor={`${inputId}-custom`}
          description={`${CONTEXT_LENGTH_CUSTOM_MIN.toLocaleString()}–${CONTEXT_LENGTH_MAX.toLocaleString()}`}
        >
          <input
            id={`${inputId}-custom`}
            type="number"
            min={CONTEXT_LENGTH_CUSTOM_MIN}
            max={CONTEXT_LENGTH_MAX}
            step={1}
            value={contextText ?? value}
            onChange={(e) => handleCustomChange(e.target.value)}
            onBlur={handleCustomBlur}
            className={`${selectClass} w-36`}
            aria-label="Custom context length in tokens"
          />
        </SettingsRow>
      )}
    </>
  );
}
