import React from 'react';
import { PanelLeft } from 'lucide-react';
import { useCharactersToggle } from './useCharactersToggle';

export function CharactersButton({ className = '' }: { className?: string }): React.ReactElement {
  const { open, toggle } = useCharactersToggle();
  return (
    <button
      type="button"
      onClick={toggle}
      aria-expanded={open}
      title="Characters"
      aria-label="Characters"
      className={`shrink-0 rounded-lg p-2 transition-colors hover:bg-accent-soft hover:text-accent ${
        open ? 'bg-accent-soft text-accent' : 'text-fg-muted'
      } ${className}`}
    >
      <PanelLeft className="size-4" />
    </button>
  );
}
