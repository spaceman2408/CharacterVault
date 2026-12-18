import React from 'react';

interface SettingsRowProps {
  label: React.ReactNode;
  description?: React.ReactNode;
  /** Control rendered on the right; wraps below the label when space is short. */
  children?: React.ReactNode;
  /** Ties the label to a single control. */
  htmlFor?: string;
  /** Depends on the row above: indented, no divider. */
  indent?: boolean;
  id?: string;
}

export const SettingsRow: React.FC<SettingsRowProps> = ({
  label,
  description,
  children,
  htmlFor,
  indent = false,
  id,
}) => {
  const Label = htmlFor ? 'label' : 'div';
  return (
    <div
      id={id}
      className={`flex min-h-12 scroll-mt-4 flex-wrap items-center gap-x-4 gap-y-2 py-2.5 pr-4 ${
        indent ? 'border-t-0! pl-9' : 'pl-4'
      }`}
    >
      <div className="min-w-0 flex-1 basis-48">
        <Label htmlFor={htmlFor} className={`block text-sm ${indent ? 'text-fg-muted' : 'text-fg'}`}>
          {label}
        </Label>
        {description != null && (
          <p className="mt-0.5 text-xs leading-relaxed text-fg-muted">{description}</p>
        )}
      </div>
      {children != null && <div className="flex shrink-0 flex-wrap items-center gap-2">{children}</div>}
    </div>
  );
};
