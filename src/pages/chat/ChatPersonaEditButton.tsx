import React from 'react';
import { ContactRound } from 'lucide-react';
import { usePersonaVault } from '../../hooks/usePersonaVault';

interface ChatPersonaEditButtonProps {
  personaId?: string;
  name: string;
  className: string;
}

/** Edits the chat's persona in a dialog, so the chat stays open behind it. */
export function ChatPersonaEditButton({ personaId, name, className }: ChatPersonaEditButtonProps): React.ReactElement {
  const vault = usePersonaVault(false);
  return (
    <>
      <button
        type="button"
        onClick={() => personaId && vault.edit(personaId)}
        disabled={!personaId || vault.loading}
        className={className}
        title={`Edit persona: ${name}`}
        aria-label={`Edit persona: ${name}`}
      >
        <ContactRound className="size-3.5" />
      </button>
      {vault.dialogs}
    </>
  );
}
