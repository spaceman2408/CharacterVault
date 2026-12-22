import React, { useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import { Book, Coffee, ContactRound, Link2, Upload, User, X } from 'lucide-react';
import { useLocation, useNavigate } from 'react-router-dom';
import { usePersonaVault } from '../../hooks/usePersonaVault';
import { useCompanion } from '../../services/companion/connection';
import { useCharacterContext, useLorebookContext } from '../../context';
import { useCompanionNotice } from '../../hooks/useCompanionNotice';
import { CompanionCard } from './CompanionCard';
import { showEphemeralToast } from '../../utils/ephemeralToast';
import { DEFAULT_EXPORT_CHECKLIST } from '../../db/characterTypes';
import { VAULT_LOREBOOK_SORT_STORAGE_KEY, VAULT_SORT_STORAGE_KEY, VAULT_TAB_KEY, type VaultTab } from './types';
import { useVaultLibrary } from './useVaultLibrary';
import { useVaultIO } from './useVaultIO';
import { useLorebookLinks } from './useLorebookLinks';
import { VaultHeader } from './VaultHeader';
import { VaultModals } from './VaultModals';
import { CharacterVaultView } from './CharacterVaultView';
import { LorebookVaultView } from './LorebookVaultView';
import { PersonaVaultView } from './PersonaVaultView';
import { ThumbnailNote } from './ThumbnailNote';
import { CharacterSettingsPanel } from '../settings/CharacterSettingsPanel';
import type { SettingsTabId } from '../settings/types';
import { WelcomeTour } from '../tour/WelcomeTour';
import type { TourAction } from '../tour/TourScenes';
import { isTourCompleted, markTourCompleted } from '../tour/tourStorage';
import { ExportChecklistDialog } from '../ui/ExportChecklistDialog';


export function CharacterSelectionView(): React.ReactElement {
  const {
    characterListItems,
    isLoading,
    createCharacter,
    openCharacter,
    deleteCharacter,
    duplicateCharacter,
    setCharacterFavorite,
    updateSpecField,
    refreshCharacters,
    settings,
  } = useCharacterContext();
  const {
    lorebookListItems,
    isLoading: isLorebooksLoading,
    createLorebook,
    openLorebook,
    deleteLorebook,
    duplicateLorebook,
    updateLorebook,
    exportLorebook,
    setLorebookFavorite,
    importLorebookFile,
    refreshLorebooks,
  } = useLorebookContext();

  const handleOpenCharacter = async (id: string) => {
    // openCharacter drops any open lorebook payload (exclusive workspace)
    await openCharacter(id);
  };

  const navigate = useNavigate();
  const { pathname } = useLocation();
  const [libraryTab, setLibraryTab] = useState<VaultTab>(() => {
    try {
      const stored = localStorage.getItem(VAULT_TAB_KEY);
      return stored === 'lorebooks' ? 'lorebooks' : 'characters';
    } catch {
      return 'characters';
    }
  });
  const isPersonasTab = pathname === '/personas';
  const vaultTab = isPersonasTab ? 'personas' : libraryTab;
  const personas = usePersonaVault(isPersonasTab);
  const companion = useCompanion();
  const [personaSearch, setPersonaSearch] = useState('');

  const [isCreating, setIsCreating] = useState(false);
  const [newItemName, setNewItemName] = useState('');
  const [isSettingsOpen, setIsSettingsOpen] = useState(false);
  const [settingsTab, setSettingsTab] = useState<SettingsTabId>();
  const [tourCompleted, setTourCompleted] = useState(isTourCompleted);
  const [isReplayingTour, setIsReplayingTour] = useState(false);
  const isTourOpen = isReplayingTour || (!tourCompleted && !isPersonasTab);
  const tourOpenerRef = useRef<Element | null>(null);

  const selectTab = (tab: VaultTab | 'personas') => {
    if (tab === vaultTab) return;
    setIsCreating(false);
    setNewItemName('');
    if (tab === 'personas') {
      void navigate('/personas');
      return;
    }
    setLibraryTab(tab);
    try {
      localStorage.setItem(VAULT_TAB_KEY, tab);
    } catch {
      // ignore
    }
    if (isPersonasTab) void navigate('/');
  };

  const { notice, dismiss: dismissNotice } = useCompanionNotice();

  const [isDark, setIsDark] = useState(() => {
    if (typeof document === 'undefined') return true;
    return document.documentElement.classList.contains('dark');
  });

  const { linkedByBook, matchesLorebook } = useLorebookLinks(lorebookListItems, characterListItems);
  const characterLibrary = useVaultLibrary(characterListItems, { sortStorageKey: VAULT_SORT_STORAGE_KEY });
  const lorebookLibrary = useVaultLibrary(lorebookListItems, {
    sortStorageKey: VAULT_LOREBOOK_SORT_STORAGE_KEY,
    matches: matchesLorebook,
  });
  const io = useVaultIO({
    characterCount: characterListItems.length,
    lorebookCount: lorebookListItems.length,
    vaultTab: libraryTab,
    refreshCharacters,
    refreshLorebooks,
    importLorebookFile,
    checkBeforeExport: settings?.ui.exportChecklist ?? DEFAULT_EXPORT_CHECKLIST,
  });

  const toggleTheme = () => {
    const newDark = !isDark;
    setIsDark(newDark);
    document.documentElement.classList.toggle('dark', newDark);
    localStorage.setItem('theme', newDark ? 'dark' : 'light');
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    const name = newItemName.trim();
    if (!name) return;
    try {
      if (vaultTab === 'lorebooks') {
        await createLorebook({ name });
        setNewItemName('');
        setIsCreating(false);
        return;
      }
      await createCharacter({ name });
      setNewItemName('');
      setIsCreating(false);
    } catch {
      showEphemeralToast({
        type: 'error',
        title: vaultTab === 'lorebooks' ? 'Failed to create lorebook' : 'Failed to create character',
        message: 'Please try again.',
      });
    }
  };

  const openSettings = (tab?: SettingsTabId) => {
    setSettingsTab(tab);
    setIsSettingsOpen(true);
  };

  const replayTour = () => {
    tourOpenerRef.current = document.activeElement;
    setIsReplayingTour(true);
  };

  const closeTour = (action?: TourAction) => {
    markTourCompleted();
    // The file picker needs the click that got us here, and must accept card files, so settle the tab first.
    flushSync(() => {
      setTourCompleted(true);
      setIsReplayingTour(false);
      if (action === 'import' || action === 'create') selectTab('characters');
    });
    if (action === 'import') io.openFilePicker();
    else if (action === 'create') setIsCreating(true);
    else if (action === 'companion') void navigate('/companion');
    else if (action === 'ai') openSettings('ai');
    else if (tourOpenerRef.current instanceof HTMLElement) tourOpenerRef.current.focus();
  };

  const isLorebooksTab = vaultTab === 'lorebooks';
  const activeLibrary = isLorebooksTab ? lorebookLibrary : characterLibrary;

  return (
    <div
      className="h-dvh overflow-y-auto bg-bg text-fg transition-colors duration-500 animate-fade-in-slow relative"
      onDragEnter={isPersonasTab ? undefined : io.handleDragEnter}
      onDragLeave={isPersonasTab ? undefined : io.handleDragLeave}
      onDragOver={isPersonasTab ? undefined : io.handleDragOver}
      onDrop={isPersonasTab ? undefined : io.handleDrop}
    >
      {io.isDragOver && (
        <div className="pointer-events-none fixed inset-0 z-50 flex items-center justify-center bg-overlay backdrop-blur-sm">
          <div className="rounded-2xl border-2 border-dashed border-accent/50 bg-surface/90 px-10 py-8 text-center shadow-2xl">
            <Upload className="mx-auto mb-3 h-10 w-10 text-accent opacity-90" />
            <p className="text-lg font-semibold text-fg">
              {isLorebooksTab ? 'Drop lorebooks to import' : 'Drop character cards to import'}
            </p>
            <p className="mt-1 text-sm text-fg-muted">
              {isLorebooksTab ? 'JSON — multiple files supported' : 'PNG or JSON — multiple files supported'}
            </p>
          </div>
        </div>
      )}

      {io.statusMessage && (
        <div className="fixed bottom-4 right-4 z-50 max-w-sm animate-in slide-in-from-bottom-2 rounded-xl border border-border bg-surface/95 px-4 py-3 text-sm shadow-xl">
          <div className="flex items-start gap-2">
            <p className="flex-1 text-fg">{io.statusMessage}</p>
            <button
              type="button"
              onClick={() => io.setStatusMessage(null)}
              className="rounded p-0.5 text-fg-subtle hover:bg-accent-soft hover:text-fg"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      )}

      <VaultHeader
        searchQuery={isPersonasTab ? personaSearch : activeLibrary.searchQuery}
        onSearchChange={isPersonasTab ? setPersonaSearch : activeLibrary.setSearchQuery}
        isDark={isDark}
        onToggleTheme={toggleTheme}
        onReplayTour={replayTour}
        onOpenSettings={() => openSettings()}
        onImportClick={isPersonasTab ? () => personas.openImport() : io.openFilePicker}
        onBackupClick={io.handleBackupClick}
        onCreateClick={isPersonasTab ? personas.create : () => setIsCreating(true)}
        isImporting={isPersonasTab ? personas.loading : io.isImporting}
        isExportingVault={io.isExportingVault}
        canBackup={io.canBackup}
        fileInputRef={io.fileInputRef}
        onImportChange={io.handleImport}
        searchPlaceholder={isPersonasTab ? 'Search personas...' : isLorebooksTab ? 'Search lorebooks...' : 'Search name or tags...'}
        importAccept={
          isLorebooksTab
            ? '.json,.zip,application/json,application/zip'
            : '.png,.json,.zip,image/png,application/json,application/zip'
        }
        importTitle={isPersonasTab ? 'Import personas' : isLorebooksTab ? 'Import lorebook JSON or backup ZIP' : 'Import character cards or backup ZIP'}
        createLabel={isPersonasTab ? 'New Persona' : isLorebooksTab ? 'New Lorebook' : 'Create'}
      />

      <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        <div className="mb-6 flex flex-wrap items-center gap-2">
          <div className="inline-flex max-w-full rounded-xl border border-border bg-surface p-1" role="group" aria-label="Vault libraries">
            {([
              ['characters', 'Characters', User, characterListItems.length],
              ['lorebooks', 'Lorebooks', Book, lorebookListItems.length],
              ['personas', 'Personas', ContactRound, personas.loading ? null : personas.library.items.length],
            ] as const).map(([id, label, Icon, count]) => (
              <button
                key={id}
                type="button"
                onClick={() => selectTab(id)}
                aria-pressed={vaultTab === id}
                className="inline-flex items-center gap-1 rounded-lg px-2 py-2 text-xs font-medium text-fg-muted transition-colors hover:text-fg aria-pressed:bg-accent-soft aria-pressed:text-accent sm:gap-2 sm:px-3 sm:py-1.5 sm:text-sm"
              >
                <Icon className="hidden size-4 sm:block" />
                {label}
                <span className="hidden text-xs opacity-70 min-[380px]:inline">{count}</span>
              </button>
            ))}
          </div>
          <div className="inline-flex rounded-xl border border-border bg-surface p-1">
            <a
              href="#/companion"
              title={companion ? (companion.reconnecting ? 'Waiting for SillyTavern' : 'Connected to SillyTavern') : 'Connect SillyTavern'}
              className="inline-flex items-center gap-1 rounded-lg px-2 py-2 text-xs font-medium text-fg-muted transition-colors hover:text-fg sm:gap-2 sm:px-3 sm:py-1.5 sm:text-sm"
            >
              <Link2 className="hidden size-4 sm:block" />
              Companion
              {companion && (
                <span className={`size-2 rounded-full ${companion.reconnecting ? 'bg-fg-muted' : 'bg-success'}`} aria-hidden="true" />
              )}
            </a>
          </div>
          {vaultTab === 'characters' && <ThumbnailNote />}
        </div>

        <VaultModals
          isCreating={isCreating}
          newCharacterName={newItemName}
          onNewCharacterNameChange={setNewItemName}
          onCreateSubmit={handleCreate}
          onCreateCancel={() => {
            setIsCreating(false);
            setNewItemName('');
          }}
          createPlaceholder={isLorebooksTab ? 'Lorebook name...' : 'Character name...'}
          backupConfirmOpen={io.backupConfirmOpen}
          isExportingVault={io.isExportingVault}
          onBackupConfirm={() => void io.handleExportVault()}
          onBackupCancel={io.handleBackupCancel}
          includeBackupChats={io.includeBackupChats}
          onIncludeBackupChatsChange={io.setIncludeBackupChats}
          includeBackupKeys={io.includeBackupKeys}
          onIncludeBackupKeysChange={io.setIncludeBackupKeys}
          restorePreview={io.restoreLoaded?.preview ?? null}
          isRestoring={io.isRestoring}
          restoreProgress={io.restoreProgress}
          restoreResult={io.restoreResult}
          onRestoreConfirm={() => void io.confirmRestore()}
          onRestoreCancel={io.cancelRestore}
          onRestoreDismiss={io.dismissRestoreResult}
        />

        {io.cardExportCheck && (
          <ExportChecklistDialog
            characterName={io.cardExportCheck.name}
            findings={io.cardExportCheck.findings}
            onCancel={io.cancelCardExport}
            onExport={io.confirmCardExport}
            onOpenCard={() => {
              const { id } = io.cardExportCheck!;
              io.cancelCardExport();
              void handleOpenCharacter(id);
            }}
          />
        )}

        {isPersonasTab ? (
          <PersonaVaultView vault={personas} searchQuery={personaSearch} />
        ) : vaultTab === 'characters' ? (
          <CharacterVaultView
            items={characterListItems}
            library={characterLibrary}
            isLoading={isLoading}
            actions={{
              open: (id) => void handleOpenCharacter(id),
              setFavorite: setCharacterFavorite,
              updateTags: (id, tags) => updateSpecField(id, 'tags', tags),
              deleteItem: deleteCharacter,
              duplicateItem: duplicateCharacter,
              bulkExport: (ids) => void io.handleBulkExport(ids, 'characters'),
              isBulkExporting: io.isBulkExporting,
            }}
            onExport={(id, format) => io.handleCardExport(id, format)}
            exportingCardId={io.exportingCardId}
            onImportClick={io.openFilePicker}
            leadingCard={notice && <CompanionCard update={notice === 'update'} onDismiss={dismissNotice} />}
          />
        ) : (
          <LorebookVaultView
            items={lorebookListItems}
            library={lorebookLibrary}
            isLoading={isLorebooksLoading}
            actions={{
              open: (id) => void openLorebook(id),
              setFavorite: setLorebookFavorite,
              updateTags: (id, tags) => updateLorebook(id, { tags }),
              deleteItem: deleteLorebook,
              duplicateItem: duplicateLorebook,
              bulkExport: (ids) => void io.handleBulkExport(ids, 'lorebooks'),
              isBulkExporting: io.isBulkExporting,
            }}
            linkedByBook={linkedByBook}
            onOpenCharacter={(id) => void handleOpenCharacter(id)}
            onExport={exportLorebook}
            onRequestCreate={() => setIsCreating(true)}
          />
        )}
      </main>
      {personas.dialogs}

      <footer className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pb-8 pt-2">
        <nav
          aria-label="Site"
          className="flex flex-wrap items-center justify-center gap-x-4 gap-y-2 text-xs text-fg-subtle"
        >
          <a
            href={`${import.meta.env.BASE_URL}docs/privacy`}
            target="_blank"
            rel="noopener noreferrer"
            className="hover:text-accent transition-colors"
          >
            Privacy
          </a>
          <span className="text-border" aria-hidden="true">
            ·
          </span>
          <a
            href={`${import.meta.env.BASE_URL}docs/`}
            target="_blank"
            rel="noopener noreferrer"
            className="hover:text-accent transition-colors"
          >
            Docs
          </a>
          <span className="text-border" aria-hidden="true">
            ·
          </span>
          <a
            href="https://github.com/spaceman2408/CharacterVault"
            target="_blank"
            rel="noopener noreferrer"
            className="hover:text-accent transition-colors"
          >
            GitHub
          </a>
          <span className="text-border" aria-hidden="true">
            ·
          </span>
          <a
            href="https://github.com/spaceman2408/CharacterVault/blob/main/LICENSE"
            target="_blank"
            rel="noopener noreferrer"
            className="hover:text-accent transition-colors"
          >
            GPL-3.0
          </a>
          <span className="text-border" aria-hidden="true">
            ·
          </span>
          <a
            href="https://ko-fi.com/spaceman2408"
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1 hover:text-accent transition-colors"
          >
            <Coffee className="w-3.5 h-3.5 text-[#FF5E5B]" aria-hidden="true" />
            Support on Ko-fi
          </a>
        </nav>
      </footer>

      <CharacterSettingsPanel
        key={settingsTab ?? 'default'}
        initialTab={settingsTab}
        isOpen={isSettingsOpen}
        onClose={() => setIsSettingsOpen(false)}
      />
      {isTourOpen && <WelcomeTour onClose={closeTour} />}
    </div>
  );
}
