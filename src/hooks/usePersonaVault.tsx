import { useEffect, useState } from 'react';
import { findPersonaDraft, onPersonaRequest, useAgentDeleteNote } from '../agent';
import { useLiveQuery } from 'dexie-react-hooks';
import { DEFAULT_CHAT_SETTINGS, type PersonaEntry } from '../db/characterTypes';
import { PersonaEditor } from '../components/personas/PersonaEditor';
import { PersonaTransfers } from '../components/companion/PersonaTransfers';
import { ConfirmDialog } from '../components/ui/ConfirmDialog';
import { commitPersonas, copyPersona, markPersonaOpened, readPersonaEntry, readPersonaVault, savePersona } from '../services/chat/personaVault';
import { useCompanion } from '../services/companion/connection';
import { previewPersonas, sendPersona, type PersonaPreview } from '../services/companion/personas';
import { showEphemeralToast } from '../utils/ephemeralToast';
import { sameTavernProfile } from '../utils/tavernProfile';
import { personaDeleteMessage, removePersona } from './useDeleteVaultItem';
import { usePersonaThumbnails } from './usePersonaThumbnails';

type Action =
  | { type: 'edit'; initial: PersonaEntry; isNew: boolean; kept?: { makeActive: boolean }; showAgent?: boolean }
  | { type: 'delete'; initial: PersonaEntry }
  | { type: 'transfer'; initial?: PersonaEntry; incoming?: Promise<PersonaPreview> };

const fail = (error: unknown) => showEphemeralToast({
  type: 'error', title: 'Could not save persona', message: error instanceof Error ? error.message : 'Try again.',
});

export function usePersonaVault(visible: boolean, answersRequests = false) {
  const [action, setAction] = useState<Action | null>(null);
  const connection = useCompanion();
  const snapshot = useLiveQuery(async () => ({ library: await readPersonaVault(false), visible }), [visible]);
  const library = snapshot?.library ?? DEFAULT_CHAT_SETTINGS.personaLibrary;
  const loading = !snapshot || snapshot.visible !== visible;
  const thumbnails = usePersonaThumbnails(library.items.map(item => item.id), (visible || action?.type === 'edit') && !loading);
  const find = (id: string) => !loading && library.items.find(item => item.id === id);
  const close = () => setAction(null);
  const start = (initial: PersonaEntry, isNew = true) => setAction({ type: 'edit', initial, isNew });
  const deleting = action?.type === 'delete' ? [action.initial.id] : [];
  const agentNote = useAgentDeleteNote('persona', deleting);

  useEffect(() => {
    if (!answersRequests || loading) return;
    return onPersonaRequest((id, chatFirst) => {
      const showAgent = chatFirst || window.innerWidth >= 1024;
      void (async () => {
        const entry = await readPersonaEntry(id);
        if (entry) {
          setAction({ type: 'edit', initial: entry, isNew: false, showAgent });
          return;
        }
        const draft = await findPersonaDraft(id);
        if (draft) setAction({ type: 'edit', initial: draft.entry, isNew: true, kept: { makeActive: draft.makeActive }, showAgent });
      })().catch(fail);
    });
  }, [answersRequests, loading]);

  // Lists hold thumbnails only; actions that change or send a persona load its full portrait first.
  const withEntry = (id: string, then: (entry: PersonaEntry) => void) => {
    if (find(id)) void readPersonaEntry(id).then(entry => entry && then(entry)).catch(fail);
  };

  async function persist(draft: PersonaEntry, makeActive: boolean, original?: PersonaEntry) {
    const entry = { ...draft, lastOpenedAt: new Date().toISOString() };
    await commitPersonas(current => savePersona(current, entry, makeActive, original));
    const saved = await readPersonaEntry(entry.id) ?? entry;
    start(saved, false);
    return saved;
  }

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
        library={{ ...library, items: library.items.map(item => ({ ...item, avatar: thumbnails.get(item.id) ?? item.avatar })) }}
        loadPortrait={async id => (await readPersonaEntry(id))?.avatar}
        initial={action.initial} isNew={action.isNew} kept={action.kept} showAgent={action.showAgent} onClose={close}
        onSave={(entry, makeActive) => persist(entry, makeActive, action.isNew ? undefined : action.initial)}
        onSaveToTavern={connection && !connection.reconnecting && sameTavernProfile(action.initial.link?.profile, connection.profile) ? async (entry, makeActive) => {
          const saved = await sendPersona(connection, entry, true);
          try {
            return await persist({ ...entry, link: saved.link }, makeActive, action.initial);
          } catch {
            throw new Error('Updated in SillyTavern, but Vault could not save. Reopen the persona and save again.');
          }
        } : undefined}
      />
    );
  } else if (action?.type === 'delete') {
    const { initial } = action;
    dialogs = (
      <ConfirmDialog
        open title="Delete persona?" variant="danger" confirmLabel={agentNote.working ? 'Stop and delete' : 'Delete'} onCancel={close}
        warning={agentNote.warning}
        message={`Remove “${initial.name || 'User'}” from this Vault? ${personaDeleteMessage(library, initial)}`}
        onConfirm={() => {
          close();
          void removePersona(initial).catch(fail);
        }}
      />
    );
  } else if (action?.type === 'transfer') {
    dialogs = (
      <PersonaTransfers library={library} persona={action.initial} incoming={action.incoming} onClose={close} onFile={entry => start(entry)} />
    );
  }

  return {
    library, thumbnails, loading, connected: !!connection && !connection.reconnecting, dialogs,
    create: () => start(copyPersona()),
    edit: (id: string) => withEntry(id, entry => {
      start(entry, false);
      void markPersonaOpened(id).catch(() => undefined);
    }),
    duplicate: (id: string) => withEntry(id, entry => start(copyPersona(entry))),
    remove: (id: string) => { if (library.items.length > 1) withEntry(id, initial => setAction({ type: 'delete', initial })); },
    activate,
    transfer: (id: string) => withEntry(id, initial => setAction({ type: 'transfer', initial })),
    openImport: (fromTavern = false) => setAction({
      type: 'transfer', incoming: fromTavern && connection ? previewPersonas(connection) : undefined,
    }),
  };
}
