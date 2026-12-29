/**
 * @fileoverview Shared toggle switch used across settings tabs.
 * @module components/settings/components/SettingsToggle
 */

import React from 'react';

interface SettingsToggleProps {
  checked: boolean;
  onChange: (checked: boolean) => void;
  label: React.ReactNode;
  description?: React.ReactNode;
  /** When true, label and description stack (description under label). */
  stacked?: boolean;
  /** Row inside a SettingsGroup: label on the left, switch on the right. */
  trailing?: boolean;
  /** With `trailing`: depends on the row above, indented with no divider. */
  indent?: boolean;
  disabled?: boolean;
  /** Anchor for search jumps (trailing rows). */
  id?: string;
}

export const SettingsToggle: React.FC<SettingsToggleProps> = ({
  checked,
  onChange,
  label,
  description,
  stacked = false,
  trailing = false,
  indent = false,
  disabled = false,
  id,
}) => {
  if (trailing) {
    return (
      <label
        id={id}
        className={`flex min-h-12 scroll-mt-4 cursor-pointer items-center gap-4 py-2.5 pr-4 ${
          indent ? 'border-t-0! pl-9' : 'pl-4'
        } ${disabled ? 'cursor-not-allowed opacity-60' : ''}`}
      >
        <div className="min-w-0 flex-1">
          <span className={`block text-sm ${indent ? 'text-fg-muted' : 'text-fg'}`}>{label}</span>
          {description != null && (
            <span className="mt-0.5 block text-xs leading-relaxed text-fg-muted">
              {description}
            </span>
          )}
        </div>
        <div className="relative shrink-0">
          <input
            type="checkbox"
            checked={checked}
            disabled={disabled}
            onChange={(e) => onChange(e.target.checked)}
            className="peer sr-only"
          />
          <div className="h-6 w-10 rounded-full bg-border-strong transition-colors duration-200 peer-checked:bg-accent peer-focus-visible:ring-2 peer-focus-visible:ring-accent/50" />
          <div className="absolute left-1 top-1 h-4 w-4 rounded-full bg-surface shadow-sm transition-transform duration-200 peer-checked:translate-x-4" />
        </div>
      </label>
    );
  }

  if (stacked) {
    return (
      <label className="flex items-start gap-3 text-sm text-fg-muted cursor-pointer group">
        <div className="relative mt-0.5">
          <input
            type="checkbox"
            checked={checked}
            disabled={disabled}
            onChange={(e) => onChange(e.target.checked)}
            className="peer sr-only"
          />
          <div className="w-10 h-6 bg-muted rounded-full peer-checked:bg-accent transition-colors duration-200 peer-disabled:opacity-50" />
          <div className="absolute left-1 top-1 w-4 h-4 bg-surface rounded-full transition-transform duration-200 peer-checked:translate-x-4 shadow-sm" />
        </div>
        <div className="flex-1">
          <span className="group-hover:text-accent transition-colors font-medium">
            {label}
          </span>
          {description != null && (
            <p className="text-xs text-fg-muted mt-1 leading-relaxed">
              {description}
            </p>
          )}
        </div>
      </label>
    );
  }

  return (
    <label className="flex items-center gap-3 text-sm text-fg-muted cursor-pointer group max-md:min-h-11">
      <div className="relative">
        <input
          type="checkbox"
          checked={checked}
          disabled={disabled}
          onChange={(e) => onChange(e.target.checked)}
          className="peer sr-only"
        />
        <div className="w-10 h-6 bg-muted rounded-full peer-checked:bg-accent transition-colors duration-200 peer-disabled:opacity-50" />
        <div className="absolute left-1 top-1 w-4 h-4 bg-surface rounded-full transition-transform duration-200 peer-checked:translate-x-4 shadow-sm" />
      </div>
      <span className="group-hover:text-accent transition-colors">
        {label}
      </span>
    </label>
  );
};
