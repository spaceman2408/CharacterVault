import { useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { DEFAULT_CHAT_SETTINGS, type PersonaEntry, type PersonaLibrary } from '../db/characterTypes';
import { PersonaEditor } from '../components/personas/PersonaEditor';
import { PersonaTransfers } from '../components/companion/PersonaTransfers';
import { ConfirmDialog } from '../components/ui/ConfirmDialog';
import { commitPersonas, copyPersona, deletePersona, readPersonaEntry, readPersonaVault, savePersona } from '../services/chat/personaVault';
import { useCompanion } from '../services/companion/connection';
import { previewPersonas, sendPersona, type PersonaPreview } from '../services/companion/personas';
import { showEphemeralToast } from '../utils/ephemeralToast';
import { usePersonaThumbnails } from './usePersonaThumbnails';

type Action =
  | { type: 'edit'; initial: PersonaEntry; isNew: boolean; library: PersonaLibrary }
  | { type: 'delete'; initial: PersonaEntry }
  | { type: 'transfer'; initial?: PersonaEntry; incoming?: Promise<PersonaPreview> };

export function usePersonaVault(visible: boolean) {
  const [action, setAction] = useState<Action | null>(null);
  const connection = useCompanion();
  const snapshot = useLiveQuery(async () => ({ library: await readPersonaVault(false), visible }), [visible]);
  const library = snapshot?.library ?? DEFAULT_CHAT_SETTINGS.personaLibrary;
  const loading = !snapshot || snapshot.visible !== visible;
  const thumbnails = usePersonaThumbnails(library.items.map(item => item.id), visible && !loading);
  const find = (id: string) => !loading && library.items.find(item => item.id === id);
  const close = () => setAction(null);
  const fail = (error: unknown) => showEphemeralToast({
    type: 'error', title: 'Could not save persona', message: error instanceof Error ? error.message : 'Try again.',
  });
  // The list holds thumbnails only; editing needs every full portrait for inherit and change checks.
  const start = (pick: (full: PersonaLibrary) => PersonaEntry | undefined, isNew = true) => {
    void readPersonaVault(true).then(full => {
      const initial = pick(full);
      if (initial) setAction({ type: 'edit', initial, isNew, library: full });
    }).catch(fail);
  };
  const withEntry = (id: string, then: (entry: PersonaEntry) => void) => {
    if (find(id)) void readPersonaEntry(id).then(entry => entry && then(entry)).catch(fail);
  };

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
        library={action.library} initial={action.initial} isNew={action.isNew} onClose={close}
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
      <PersonaTransfers library={library} persona={action.initial} incoming={action.incoming} onClose={close} onFile={entry => start(() => entry)} />
    );
  }

  return {
    library, thumbnails, loading, connected: !!connection && !connection.reconnecting, reconnecting: connection?.reconnecting, dialogs,
    create: () => start(() => copyPersona()),
    edit: (id: string) => { if (find(id)) start(full => full.items.find(item => item.id === id), false); },
    duplicate: (id: string) => {
      if (find(id)) start(full => { const entry = full.items.find(item => item.id === id); return entry && copyPersona(entry); });
    },
    remove: (id: string) => { if (library.items.length > 1) withEntry(id, initial => setAction({ type: 'delete', initial })); },
    activate,
    transfer: (id: string) => withEntry(id, initial => setAction({ type: 'transfer', initial })),
    openImport: (fromTavern = false) => setAction({
      type: 'transfer', incoming: fromTavern && connection ? previewPersonas(connection) : undefined,
    }),
  };
}
