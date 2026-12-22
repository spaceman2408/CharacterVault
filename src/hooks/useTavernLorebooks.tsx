import { useState } from 'react';
import { LorebookImport } from '../components/companion/LorebookImport';
import { ConfirmDialog } from '../components/ui/ConfirmDialog';
import type { VaultLorebook } from '../db/characterTypes';
import { fastTransfers, useCompanion } from '../services/companion/connection';
import { listTavernLorebooks, sendLorebook, type NameClash } from '../services/companion/lorebooks';
import { showEphemeralToast } from '../utils/ephemeralToast';

export function useTavernLorebooks() {
  const connection = useCompanion();
  const connected = !!connection && !connection.reconnecting;
  const [names, setNames] = useState<Promise<string[]> | null>(null);
  const [sendingId, setSendingId] = useState<string | null>(null);
  const [taken, setTaken] = useState<{ lorebook: VaultLorebook; name: string } | null>(null);

  async function send(load: () => Promise<VaultLorebook | null | undefined>, id: string, clash?: NameClash) {
    if (!connection || sendingId) return;
    setSendingId(id);
    const dismiss = fastTransfers(connection) ? undefined
      : showEphemeralToast({ type: 'info', title: 'Approve the import in SillyTavern', durationMs: 120000 });
    try {
      const lorebook = await load();
      if (!lorebook) throw new Error('Lorebook not found.');
      const result = await sendLorebook(connection, lorebook, clash);
      if (result.exists !== undefined) setTaken({ lorebook, name: result.exists });
      else showEphemeralToast({ title: `Saved in SillyTavern as ${result.name}` });
    } catch (error) {
      showEphemeralToast({ type: 'error', title: 'Export to SillyTavern failed', message: error instanceof Error ? error.message : undefined, durationMs: 7000 });
    } finally {
      dismiss?.();
      setSendingId(null);
    }
  }

  function resolve(clash: NameClash) {
    if (!taken) return;
    const { lorebook } = taken;
    setTaken(null);
    void send(async () => lorebook, lorebook.id, clash);
  }

  return {
    connected,
    sendingId,
    send: (id: string, load: () => Promise<VaultLorebook | null | undefined>) => void send(load, id),
    openImport: () => { if (connection) setNames(listTavernLorebooks(connection)); },
    dialogs: (
      <>
        {names && <LorebookImport request={names} onClose={() => setNames(null)} />}
        <ConfirmDialog
          open={!!taken}
          title={`Replace “${taken?.name ?? ''}” in SillyTavern?`}
          message="SillyTavern already has a lorebook with this name. Replacing overwrites its entries."
          confirmLabel="Replace"
          variant="danger"
          secondaryLabel="Keep both"
          onSecondary={() => resolve('copy')}
          onConfirm={() => resolve('replace')}
          onCancel={() => setTaken(null)}
        />
      </>
    ),
  };
}
