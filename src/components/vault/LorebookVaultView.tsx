import React, { useState } from 'react';
import { Book, Download, Plus } from 'lucide-react';
import type { CharacterListItem, LorebookListItem } from '../../db/characterTypes';
import { useTavernLorebooks } from '../../hooks/useTavernLorebooks';
import { lorebookService } from '../../services/LorebookService';
import { showEphemeralToast } from '../../utils/ephemeralToast';
import type { VaultLibrary } from './useVaultLibrary';
import { VaultLibraryView, type VaultItemActions } from './VaultLibraryView';
import { LorebookCard, LorebookCardSkeleton } from './LorebookCard';

export interface LorebookVaultViewProps {
  items: LorebookListItem[];
  library: VaultLibrary<LorebookListItem>;
  isLoading: boolean;
  actions: VaultItemActions;
  linkedByBook: Map<string, CharacterListItem[]>;
  onOpenCharacter: (characterId: string) => void;
  onExport: (id: string) => Promise<void>;
  onRequestCreate: () => void;
}

export function LorebookVaultView({
  items,
  library,
  isLoading,
  actions,
  linkedByBook,
  onOpenCharacter,
  onExport,
  onRequestCreate,
}: LorebookVaultViewProps): React.ReactElement {
  const tavern = useTavernLorebooks();
  const [exportingId, setExportingId] = useState<string | null>(null);

  const handleExport = async (id: string) => {
    if (exportingId) return;
    setExportingId(id);
    try {
      await onExport(id);
    } catch (error) {
      console.error('Failed to export lorebook:', error);
      showEphemeralToast({ type: 'error', title: 'Export failed', message: 'Please try again.' });
    } finally {
      setExportingId(null);
    }
  };

  return (
    <>
    <VaultLibraryView
      noun={['lorebook', 'lorebooks']}
      items={items}
      library={library}
      isLoading={isLoading}
      beforeToolbar={tavern.connected && (
        <div className="mb-4 flex justify-end">
          <button
            type="button"
            onClick={tavern.openImport}
            className="inline-flex items-center gap-2 rounded-xl bg-accent px-4 py-2.5 text-sm font-medium text-accent-fg shadow-sm hover:opacity-90"
          >
            <Download className="size-4" />
            Import from SillyTavern
          </button>
        </div>
      )}
      actions={actions}
      deleteMessage="Snapshots and chats are deleted too, and linked characters lose it."
      gridClassName="grid grid-cols-1 gap-3 sm:grid-cols-2 sm:gap-5 lg:grid-cols-3 md:gap-6"
      renderSkeleton={(i) => <LorebookCardSkeleton key={i} />}
      emptyIcon={<Book className="w-10 h-10 text-fg-subtle" />}
      emptyMessage="Create a standalone world info book or import a SillyTavern lorebook JSON. Books are not tied to a character unless you attach them later."
      emptyAction={
        <button
          type="button"
          onClick={onRequestCreate}
          className="inline-flex items-center gap-2 px-6 py-2.5 border border-border-strong rounded-xl hover:bg-accent-soft hover:text-accent transition-colors font-medium"
        >
          <Plus className="h-4 w-4" />
          New Lorebook
        </button>
      }
      renderAvatar={() => (
        <div className="flex items-center justify-center w-full h-full text-accent">
          <Book className="w-4 h-4" />
        </div>
      )}
      renderCard={(item, context) => (
        <LorebookCard
          key={item.id}
          lorebook={item}
          linkedCharacters={linkedByBook.get(item.id) ?? []}
          context={context}
          onOpen={actions.open}
          onOpenCharacter={onOpenCharacter}
          onExport={(id) => void handleExport(id)}
          isExporting={exportingId === item.id}
          onSend={tavern.connected ? (id) => tavern.send(id, () => lorebookService.get(id)) : undefined}
          isSending={tavern.sendingId === item.id}
        />
      )}
    />
    {tavern.dialogs}
    </>
  );
}
