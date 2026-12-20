import { ArrowUpRight } from 'lucide-react';
import { activePersona, withPersonaLibrary } from '../../../services/chat/personaLibrary';
import { PersonaPicker } from '../../personas/PersonaPicker';
import type { SettingsTabProps } from '../types';
import { SettingsGroup } from './SettingsGroup';

export function ActivePersona({ draft, setDraft, helpers }: SettingsTabProps) {
  const library = draft.chat.personaLibrary;
  return (
    <SettingsGroup id="chat-persona" title="Active persona" scope="All chats">
      <div id="chat-personas-row" className="space-y-2 px-4 py-3">
        <PersonaPicker
          label="Switch persona"
          items={library.items}
          value={activePersona(library)}
          onChange={(item) => setDraft(prev => ({
            ...prev,
            chat: withPersonaLibrary(prev.chat, { ...prev.chat.personaLibrary, activeId: item.id }),
          }))}
        />
        <div className="flex flex-wrap items-center justify-between gap-x-3 text-sm">
          <p className="text-fg-muted">New messages use this identity across all chats.</p>
          <button id="chat-persona-vault" type="button" onClick={helpers?.openPersonaVault}
            className="inline-flex min-h-9 items-center gap-1 font-medium text-accent hover:underline">
            Open Persona Vault <ArrowUpRight aria-hidden="true" className="size-4" />
          </button>
        </div>
      </div>
    </SettingsGroup>
  );
}
