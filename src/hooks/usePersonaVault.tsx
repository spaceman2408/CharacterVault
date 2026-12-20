import { useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { DEFAULT_CHAT_SETTINGS, type PersonaEntry } from '../db/characterTypes';
import { PersonaEditor } from '../components/personas/PersonaEditor';
import { PersonaTransfers } from '../components/companion/PersonaTransfers';
import { ConfirmDialog } from '../components/ui/ConfirmDialog';
import { commitPersonas, copyPersona, deletePersona, readPersonaVault, savePersona } from '../services/chat/personaVault';
import { useCompanion } from '../services/companion/connection';
import { previewPersonas, sendPersona, type PersonaPreview } from '../services/companion/personas';
import { showEphemeralToast } from '../utils/ephemeralToast';

type Action =
  | { type: 'edit'; initial: PersonaEntry; isNew: boolean }
  | { type: 'delete'; initial: PersonaEntry }
  | { type: 'transfer'; initial?: PersonaEntry; incoming?: Promise<PersonaPreview> };

export function usePersonaVault(visible: boolean) {
  const [action, setAction] = useState<Action | null>(null);
  const connection = useCompanion();
  const snapshot = useLiveQuery(async () => ({ library: await readPersonaVault(visible), visible }), [visible]);
  const library = snapshot?.library ?? DEFAULT_CHAT_SETTINGS.personaLibrary;
  const loading = !snapshot || snapshot.visible !== visible;
  const find = (id: string) => !loading && library.items.find(item => item.id === id);
  const close = () => setAction(null);
  const fail = (error: unknown) => showEphemeralToast({
    type: 'error', title: 'Could not save persona', message: error instanceof Error ? error.message : 'Try again.',
  });
  const start = (initial: PersonaEntry, isNew = true) => setAction({ type: 'edit', initial, isNew });

  function activate(id: string) {
    const item = find(id);
    if (!item) return;
    void commitPersonas(current => {
      if (!current.items.some(entry => entry.id === id)) throw new Error('This persona no longer exists.');
      return { ...current, activeId: id };
    }).then(() => showEphemeralToast({ title: `${item.name || 'User'} is active in all chats` })).catch(fail);
  }

  let dialogs: React.ReactNode = null;
  if (action?.type === 'edit') {
    dialogs = (
      <PersonaEditor
        library={library} initial={action.initial} isNew={action.isNew} onClose={close}
        onSave={async (entry, makeActive) => {
          await commitPersonas(current => savePersona(current, entry, makeActive, action.isNew ? undefined : action.initial));
          close();
          showEphemeralToast({ title: makeActive ? 'Persona saved and active in all chats' : 'Persona saved' });
        }}
        onSaveToTavern={connection && !connection.reconnecting && action.initial.link?.profile === connection.profile ? async (entry, makeActive) => {
          const saved = await sendPersona(connection, entry, true);
          try {
            await commitPersonas(current => savePersona(current, { ...entry, link: saved.link }, makeActive, action.initial));
          } catch {
            throw new Error('Updated in SillyTavern, but Vault could not save. Reopen the persona and save again.');
          }
          close();
          showEphemeralToast({ title: 'Saved and updated in SillyTavern' });
        } : undefined}
      />
    );
  } else if (action?.type === 'delete') {
    const { initial } = action;
    const fallback = library.items.find(item => item.id !== initial.id);
    const notice = library.activeId === initial.id ? ` “${fallback?.name || 'User'}” will become active in all chats.` : '';
    dialogs = (
      <ConfirmDialog
        open title="Delete persona?" variant="danger" confirmLabel="Delete" onCancel={close}
        message={`Remove “${initial.name || 'User'}” from this Vault?${notice} Past message names and SillyTavern stay unchanged.`}
        onConfirm={() => { close(); void commitPersonas(current => deletePersona(current, initial)).catch(fail); }}
      />
    );
  } else if (action?.type === 'transfer') {
    dialogs = (
      <PersonaTransfers library={library} persona={action.initial} incoming={action.incoming} onClose={close} onFile={entry => start(entry)} />
    );
  }

  return {
    library, loading, connected: !!connection && !connection.reconnecting, reconnecting: connection?.reconnecting, dialogs,
    create: () => start(copyPersona()),
    edit: (id: string) => { const entry = find(id); if (entry) start(entry, false); },
    duplicate: (id: string) => { const entry = find(id); if (entry) start(copyPersona(entry)); },
    remove: (id: string) => { const entry = find(id); if (entry && library.items.length > 1) setAction({ type: 'delete', initial: entry }); },
    activate,
    transfer: (id: string) => { const entry = find(id); if (entry) setAction({ type: 'transfer', initial: entry }); },
    openImport: (fromTavern = false) => setAction({
      type: 'transfer', incoming: fromTavern && connection ? previewPersonas(connection) : undefined,
    }),
  };
}
