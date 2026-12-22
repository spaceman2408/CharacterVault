import React from 'react';
import { User, Users } from 'lucide-react';
import type { CharacterListItem } from '../../db';
import type { CardExportFormat } from './types';
import type { VaultLibrary } from './useVaultLibrary';
import { VaultLibraryView, type VaultItemActions } from './VaultLibraryView';
import { CharacterCard } from './CharacterCard';
import { ImportCard } from './ImportCard';
import { CharacterCardSkeleton } from './CharacterCardSkeleton';

export interface CharacterVaultViewProps {
  items: CharacterListItem[];
  library: VaultLibrary<CharacterListItem>;
  isLoading: boolean;
  actions: VaultItemActions;
  onExport: (id: string, format: CardExportFormat) => Promise<void>;
  exportingCardId: string | null;
  onImportClick: () => void;
  beforeToolbar?: React.ReactNode;
  leadingCard?: React.ReactNode;
}

export function CharacterVaultView({
  items,
  library,
  isLoading,
  actions,
  onExport,
  exportingCardId,
  onImportClick,
  beforeToolbar,
  leadingCard,
}: CharacterVaultViewProps): React.ReactElement {
  return (
    <VaultLibraryView
      noun={['character', 'characters']}
      items={items}
      library={library}
      isLoading={isLoading}
      actions={actions}
      deleteMessage="Snapshots and chats are deleted too."
      gridClassName="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-3 sm:gap-5 md:gap-6"
      renderSkeleton={(i) => <CharacterCardSkeleton key={i} />}
      emptyIcon={<Users className="w-10 h-10 text-fg-subtle" />}
      emptyMessage="Get started by creating a new character or importing a card."
      emptyAction={
        <button
          type="button"
          onClick={onImportClick}
          className="px-6 py-2.5 border border-border-strong rounded-xl hover:bg-accent-soft hover:text-accent transition-colors font-medium"
        >
          Import Card
        </button>
      }
      beforeToolbar={beforeToolbar}
      leadingCard={leadingCard}
      emptyCard={<ImportCard onImport={onImportClick} />}
      renderAvatar={(item) =>
        item.thumbnailData ? (
          <img src={item.thumbnailData} alt="" className="w-full h-full object-cover" />
        ) : (
          <div className="flex items-center justify-center w-full h-full text-fg-subtle">
            <User className="w-4 h-4" />
          </div>
        )
      }
      renderCard={(item, context) => (
        <CharacterCard
          key={item.id}
          character={item}
          onOpen={actions.open}
          onDuplicate={context.onRequestDuplicate}
          onDelete={context.onRequestDelete}
          onExport={onExport}
          onTagClick={context.onTagClick}
          onToggleFavorite={context.onToggleFavorite}
          isExporting={exportingCardId === item.id}
          isSelecting={context.isSelecting}
          isSelected={context.isSelected}
          onToggleSelect={context.onToggleSelect}
        />
      )}
    />
  );
}
