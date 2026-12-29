/**
 * @fileoverview Range slider with value display for sampler settings.
 * @module components/settings/components/SliderControl
 */

import React from 'react';
import { AlertCircle } from 'lucide-react';
import { NumberInput } from './NumberInput';

export interface SliderControlProps {
  id: string;
  label: React.ReactNode;
  icon?: React.ReactNode;
  /** The surrounding row supplies the label; `label` becomes the accessible name. */
  hideLabel?: boolean;
  hideScale?: boolean;
  value: number;
  min: number;
  max: number;
  step: number;
  onChange: (value: number) => void;
  formatValue?: (value: number) => string;
  showWarning?: boolean;
  warningMessage?: string;
}

export const SliderControl: React.FC<SliderControlProps> = ({
  id,
  label,
  icon,
  value,
  min,
  max,
  step,
  onChange,
  formatValue = (v) => v.toString(),
  showWarning = false,
  warningMessage = '',
  hideLabel = false,
  hideScale = false,
}) => {
  // A range input only lands on min + k·step, so a max off that grid is unreachable.
  // Extend the track to the next step and clamp back to max.
  const trackMax = min + Math.ceil((max - min) / step - 1e-9) * step;
  const percentage = Math.min(100, ((value - min) / (trackMax - min)) * 100);

  return (
    <div className="space-y-2">
      {!hideLabel && (
        <label
          htmlFor={id}
          className="flex items-center gap-2 text-sm font-medium text-fg-muted"
        >
          <span className="p-1.5 rounded-md bg-muted text-fg-muted">
            {icon}
          </span>
          {label}
        </label>
      )}
      <div className="relative">
        <input
          id={id}
          type="range"
          aria-label={hideLabel && typeof label === 'string' ? label : undefined}
          min={min}
          max={trackMax}
          aria-valuemax={max}
          step={step}
          value={value}
          onChange={(e) => onChange(Math.min(max, parseFloat(e.target.value)))}
          className="w-full h-2 bg-hover rounded-lg appearance-none cursor-pointer accent-accent outline-none! focus:ring-2 focus:ring-accent/50"
          style={{
            background: `linear-gradient(to right, var(--accent) 0%, var(--accent) ${percentage}%, var(--muted) ${percentage}%, var(--muted) 100%)`,
          }}
        />
        {!hideScale && <div className="flex justify-between items-center mt-1.5">
          <span className="text-xs text-fg-muted">{formatValue(min)}</span>
          <NumberInput
            id={`${id}-value`}
            ariaLabel={typeof label === 'string' ? `${label} value` : undefined}
            min={min}
            max={max}
            step={step}
            value={formatValue(value)}
            // Typed numbers snap to the precision shown, not to `step`: 2048 max tokens is valid.
            onChange={(v) => onChange(Math.min(max, Math.max(min, Number(formatValue(v)))))}
            className={`min-h-11 w-24 rounded-lg border border-border-strong bg-surface px-2 text-center text-sm font-semibold tabular-nums outline-none! focus:ring-2 focus:ring-accent/50 md:min-h-8 ${
              showWarning ? 'text-warning' : 'text-fg'
            }`}
          />
          <span className="text-xs text-fg-muted">{formatValue(max)}</span>
        </div>}
        {showWarning && warningMessage && (
          <div className="mt-2 flex items-center gap-1.5 text-xs text-warning">
            <AlertCircle className="w-3.5 h-3.5" />
            <span>{warningMessage}</span>
          </div>
        )}
      </div>
    </div>
  );
};
