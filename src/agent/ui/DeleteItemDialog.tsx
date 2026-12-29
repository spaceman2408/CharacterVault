import { useRef, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { ConfirmDialog } from '../../components/ui/ConfirmDialog';
import { characterDb } from '../../db/CharacterDatabase';
import { personaDeleteMessage, useDeleteVaultItem } from '../../hooks/useDeleteVaultItem';
import { readPersonaVault } from '../../services/chat/personaVault';
import { showEphemeralToast } from '../../utils/ephemeralToast';
import type { VaultItemTarget } from './types';
import { useAgentDeleteNote } from './useAgentWorking';

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

/** The item as it is now, never as the agent described it. */
async function describe({ itemType, id }: VaultItemTarget): Promise<{ name: string; message: string } | null> {
  if (itemType === 'persona') {
    const library = await readPersonaVault(false);
    const persona = library.items.find((item) => item.id === id);
    return persona ? { name: persona.name || 'User', message: personaDeleteMessage(library, persona) } : null;
  }
  if (itemType === 'character') {
    const [item, chats] = await Promise.all([
      characterDb.characterListIndex.get(id),
      characterDb.chats.where('characterId').equals(id).count(),
    ]);
    const lost = chats > 0 ? `Its snapshots and ${plural(chats, 'chat', 'chats')} are deleted too.` : 'Its snapshots are deleted too.';
    return item ? { name: item.name, message: lost } : null;
  }
  const [item, links] = await Promise.all([
    characterDb.lorebookListIndex.get(id),
    characterDb.characterLorebookAttachments.filter((row) => row.lorebookIds.includes(id)).count(),
  ]);
  const lost = links > 0 ? `, and ${plural(links, 'linked character loses', 'linked characters lose')} it` : '';
  return item ? { name: item.name, message: `Its snapshots are deleted too${lost}.` } : null;
}

export function DeleteItemDialog({ target, onClose }: { target: VaultItemTarget; onClose: () => void }) {
  const { itemType, id } = target;
  const item = useLiveQuery(() => describe(target), [itemType, id]);
  const note = useAgentDeleteNote(itemType, [id]);
  const remove = useDeleteVaultItem();
  const [busy, setBusy] = useState(false);
  const busyRef = useRef(false);

  const confirm = async () => {
    if (busyRef.current) return;
    busyRef.current = true;
    setBusy(true);
    try {
      await remove(itemType, id);
    } catch (error) {
      console.error('Failed to delete an item:', error);
      showEphemeralToast({
        type: 'error',
        title: `Couldn't delete “${item?.name ?? ''}”`,
        message: error instanceof Error ? error.message : 'Please try again.',
      });
    }
    onClose();
  };

  return (
    <ConfirmDialog
      open={!!item}
      title={`Delete ${itemType} “${item?.name ?? ''}”?`}
      message={`${item?.message ?? ''} This can't be undone.`}
      warning={note.warning}
      confirmLabel={busy ? 'Deleting…' : note.working ? 'Stop and delete' : 'Delete'}
      variant="danger"
      onConfirm={() => void confirm()}
      onCancel={() => { if (!busyRef.current) onClose(); }}
    />
  );
}
