import { useCallback, useEffect, useRef, useState } from 'react';
import { characterImportService } from '../../services/CharacterImportService';
import { characterExportService } from '../../services/CharacterExportService';
import { characterSettingsService } from '../../services/CharacterSettingsService';
import { buildSettingsBackup } from '../../services/SettingsBackupService';
import { customContextService } from '../../services/CustomContextService';
import {
  vaultRestoreService,
  type LoadedRestore,
  type RestoreResult,
} from '../../services/VaultRestoreService';
import { getFavoriteTags } from '../../pages/ai-creation-studio/tags/tagData';
import { characterDb } from '../../db/CharacterDatabase';
import { checkCardForExport, type ExportCheckFinding } from '../../services/exportChecklist';
import type { CardExportFormat, VaultTab } from './types';
import { downloadBlob } from './utils';
import { exportToTavern } from '../../services/companion/characters';

interface UseVaultIOOptions {
  characterCount: number;
  lorebookCount: number;
  vaultTab: VaultTab;
  refreshCharacters: () => Promise<void>;
  refreshLorebooks: () => Promise<void>;
  importLorebookFile: (file: File) => Promise<unknown>;
  checkBeforeExport: boolean;
}

function isZipFile(file: File): boolean {
  return (
    file.type === 'application/zip' ||
    file.type === 'application/x-zip-compressed' ||
    file.name.toLowerCase().endsWith('.zip')
  );
}

function isJsonFile(file: File): boolean {
  return file.type === 'application/json' || file.name.toLowerCase().endsWith('.json');
}

function isCharacterImportFile(file: File): boolean {
  return (
    isJsonFile(file) ||
    file.type === 'image/png' ||
    file.name.toLowerCase().endsWith('.png')
  );
}

export function useVaultIO({
  characterCount,
  lorebookCount,
  vaultTab,
  refreshCharacters,
  refreshLorebooks,
  importLorebookFile,
  checkBeforeExport,
}: UseVaultIOOptions) {
  const [isImporting, setIsImporting] = useState(false);
  const [isExportingVault, setIsExportingVault] = useState(false);
  const [exportingCardId, setExportingCardId] = useState<string | null>(null);
  const [isBulkExporting, setIsBulkExporting] = useState(false);
  const [cardExportCheck, setCardExportCheck] = useState<{
    id: string;
    name: string;
    format: CardExportFormat;
    findings: ExportCheckFinding[];
  } | null>(null);
  const [isDragOver, setIsDragOver] = useState(false);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [backupConfirmOpen, setBackupConfirmOpen] = useState(false);
  const [includeBackupChats, setIncludeBackupChats] = useState(false);
  const [includeBackupKeys, setIncludeBackupKeys] = useState(false);
  const [restoreLoaded, setRestoreLoaded] = useState<LoadedRestore | null>(null);
  const [isRestoring, setIsRestoring] = useState(false);
  const [restoreProgress, setRestoreProgress] = useState<{ done: number; total: number } | null>(null);
  const [restoreResult, setRestoreResult] = useState<RestoreResult | null>(null);
  const dragDepthRef = useRef(0);
  const statusTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const vaultTabRef = useRef(vaultTab);
  vaultTabRef.current = vaultTab;

  const showStatus = useCallback((message: string, durationMs = 5000) => {
    if (statusTimeoutRef.current) clearTimeout(statusTimeoutRef.current);
    setStatusMessage(message);
    statusTimeoutRef.current = setTimeout(() => setStatusMessage(null), durationMs);
  }, []);

  useEffect(() => {
    return () => {
      if (statusTimeoutRef.current) clearTimeout(statusTimeoutRef.current);
    };
  }, []);

  const importCharacterFiles = useCallback(
    async (files: File[]) => {
      const fileArray = files.filter(isCharacterImportFile);
      if (fileArray.length === 0) {
        showStatus('No PNG or JSON character files found.');
        return;
      }

      setIsImporting(true);
      try {
        const result = await characterImportService.importFromFiles(fileArray);
        await refreshCharacters();

        if (result.successCount === 0) {
          const firstError = result.errors[0];
          showStatus(
            firstError
              ? `Import failed: ${firstError.filename} — ${firstError.error}`
              : 'Import failed.',
            7000
          );
        } else if (result.failCount > 0) {
          showStatus(
            `Imported ${result.successCount} of ${fileArray.length}. ${result.failCount} failed.`,
            7000
          );
        } else {
          showStatus(
            result.successCount === 1
              ? `Imported “${result.firstImportedName ?? 'character'}”.`
              : `Imported ${result.successCount} characters.`
          );
        }
      } catch {
        showStatus('Import failed.');
      } finally {
        setIsImporting(false);
      }
    },
    [refreshCharacters, showStatus]
  );

  const importLorebookFiles = useCallback(
    async (files: File[]) => {
      const fileArray = files.filter(isJsonFile);
      if (fileArray.length === 0) {
        showStatus('No JSON lorebook files found.');
        return;
      }

      setIsImporting(true);
      let successCount = 0;
      const errors: string[] = [];
      try {
        for (const file of fileArray) {
          try {
            await importLorebookFile(file);
            successCount += 1;
          } catch (err) {
            errors.push(
              `${file.name} — ${err instanceof Error ? err.message : 'Import failed'}`,
            );
          }
        }

        if (successCount === 0) {
          showStatus(
            errors[0] ? `Import failed: ${errors[0]}` : 'Import failed.',
            7000,
          );
        } else if (errors.length > 0) {
          showStatus(
            `Imported ${successCount} of ${fileArray.length}. ${errors.length} failed.`,
            7000,
          );
        } else {
          showStatus(
            successCount === 1
              ? `Imported “${fileArray[0].name.replace(/\.json$/i, '')}”.`
              : `Imported ${successCount} lorebooks.`,
          );
        }
      } catch {
        showStatus('Import failed.');
      } finally {
        setIsImporting(false);
      }
    },
    [importLorebookFile, showStatus]
  );

  const openRestore = useCallback(
    async (file: File) => {
      setIsImporting(true);
      try {
        const loaded = await vaultRestoreService.loadPreview(file);
        setRestoreResult(null);
        setRestoreProgress(null);
        setRestoreLoaded(loaded);
      } catch (err) {
        showStatus(err instanceof Error ? err.message : 'Could not read that backup file.', 7000);
      } finally {
        setIsImporting(false);
      }
    },
    [showStatus]
  );

  const cancelRestore = useCallback(() => {
    if (isRestoring) return;
    setRestoreLoaded(null);
    setRestoreProgress(null);
  }, [isRestoring]);

  const dismissRestoreResult = useCallback(() => {
    setRestoreResult(null);
    setRestoreLoaded(null);
    setRestoreProgress(null);
  }, []);

  const confirmRestore = useCallback(async () => {
    if (!restoreLoaded || isRestoring) return;
    setIsRestoring(true);
    setRestoreProgress({ done: 0, total: 1 });
    try {
      const result = await vaultRestoreService.restore(restoreLoaded, (done, total) =>
        setRestoreProgress({ done, total })
      );
      await refreshCharacters();
      await refreshLorebooks();
      setRestoreLoaded(null);
      setRestoreProgress(null);
      setRestoreResult(result);
    } catch {
      showStatus('Restore failed.', 7000);
      setRestoreLoaded(null);
      setRestoreProgress(null);
    } finally {
      setIsRestoring(false);
    }
  }, [restoreLoaded, isRestoring, refreshCharacters, refreshLorebooks, showStatus]);

  const importFiles = useCallback(
    async (files: FileList | File[]) => {
      const list = Array.from(files);
      const zip = list.find(isZipFile);
      if (zip) {
        if (list.length > 1) {
          showStatus(
            `Opened the backup ZIP. Skipped ${list.length - 1} other file${list.length === 2 ? '' : 's'}; import them separately.`,
            7000
          );
        }
        await openRestore(zip);
        return;
      }
      if (vaultTabRef.current === 'lorebooks') {
        await importLorebookFiles(list);
        return;
      }
      await importCharacterFiles(list);
    },
    [importCharacterFiles, importLorebookFiles, openRestore, showStatus]
  );

  const handleImport = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files?.length) return;
    await importFiles(files);
    e.target.value = '';
  };

  const canBackup = true;

  const handleBackupClick = () => {
    if (isExportingVault) return;
    setIncludeBackupChats(false);
    setBackupConfirmOpen(true);
  };

  const handleBackupCancel = () => {
    if (isExportingVault) return;
    setBackupConfirmOpen(false);
  };

  const handleExportVault = async () => {
    if (isExportingVault) return;
    setIsExportingVault(true);
    try {
      const saved = await characterSettingsService.getSettings({ includePortraits: true });
      const settings = buildSettingsBackup(saved, includeBackupKeys, getFavoriteTags());
      const history = includeBackupChats
        ? await characterDb.transaction('r', characterDb.chats, characterDb.chatNodes, async () => ({
            chats: await characterDb.chats.toArray(),
            chatNodes: await characterDb.chatNodes.toArray(),
          }))
        : undefined;
      const result = await characterExportService.exportFullVaultAsZip(
        characterDb.iterateAllCharacters(),
        characterDb.iterateAllLorebooks(),
        settings,
        {
          history,
          linkedCharacterIdsByLorebook: await characterDb.getLinkedCharacterIdsByLorebook(),
          characterCustomContext: await customContextService.listAll('character'),
          lorebookCustomContext: await customContextService.listAll('lorebook'),
        },
      );
      if (result.success && result.blob && result.filename) {
        downloadBlob(result.blob, result.filename);
        const parts: string[] = [];
        if (characterCount > 0) {
          parts.push(`${characterCount} card${characterCount === 1 ? '' : 's'}`);
        }
        if (lorebookCount > 0) {
          parts.push(`${lorebookCount} lorebook${lorebookCount === 1 ? '' : 's'}`);
        }
        if (history) parts.push(`${history.chats.length} chat${history.chats.length === 1 ? '' : 's'}`);
        parts.push('settings');
        showStatus(
          result.error
            ? `Backup downloaded. ${result.error}`
            : `Full backup downloaded (${parts.join(', ')})${includeBackupKeys ? '. It includes API keys, so store it somewhere private.' : '.'}`,
          7000
        );
        setBackupConfirmOpen(false);
      } else {
        showStatus(result.error || 'Failed to export vault backup.', 7000);
      }
    } catch {
      showStatus('Failed to export vault backup.');
    } finally {
      setIsExportingVault(false);
    }
  };

  const handleCardExport = useCallback(
    async (id: string, format: CardExportFormat, skipCheck = false) => {
      if (exportingCardId) return;
      setExportingCardId(id);
      try {
        const character = await characterDb.getCharacter(id);
        if (!character) {
          showStatus('Character not found.');
          return;
        }

        if (checkBeforeExport && !skipCheck) {
          const findings = checkCardForExport(character.data.spec, character.data.characterBook);
          if (findings.length > 0) {
            setCardExportCheck({ id, name: character.name, format, findings });
            return;
          }
        }

        if (format === 'sillytavern') {
          try {
            const filename = await exportToTavern(character, message => showStatus(message, 120000));
            showStatus(`Imported “${character.name}” into SillyTavern as ${filename}.`);
          } catch (error) {
            showStatus(error instanceof Error ? error.message : 'Export to SillyTavern failed.', 7000);
          }
          return;
        }

        const result =
          format === 'png'
            ? await characterExportService.exportAsPNG(character)
            : await characterExportService.exportAsJSON(character);

        if (result.success && result.blob && result.filename) {
          downloadBlob(result.blob, result.filename);
          showStatus(
            format === 'png'
              ? `Exported “${character.name}” as PNG.`
              : `Exported “${character.name}” as JSON.`
          );
        } else {
          showStatus(
            result.error ||
              (format === 'png'
                ? 'PNG export failed. Add an image or export as JSON.'
                : 'Export failed.'),
            7000
          );
        }
      } catch {
        showStatus('Export failed.');
      } finally {
        setExportingCardId(null);
      }
    },
    [exportingCardId, showStatus, checkBeforeExport]
  );

  const handleBulkExport = useCallback(
    async (ids: string[], kind: VaultTab = 'characters') => {
      if (isBulkExporting || ids.length === 0) return;
      setIsBulkExporting(true);
      try {
        async function* loadCharacters() {
          for (const id of ids) {
            const character = await characterDb.getCharacter(id);
            if (character) yield character;
          }
        }
        async function* loadLorebooks() {
          for (const id of ids) {
            const lorebook = await characterDb.getLorebook(id);
            if (lorebook) yield lorebook;
          }
        }
        const isLorebooks = kind === 'lorebooks';
        const result = isLorebooks
          ? await characterExportService.exportVaultAsZip([], loadLorebooks())
          : await characterExportService.exportVaultAsZip(loadCharacters());
        if (result.success && result.blob) {
          const dateStamp = new Date().toISOString().slice(0, 10);
          downloadBlob(result.blob, `character-vault-${isLorebooks ? 'lorebooks' : 'cards'}-${dateStamp}.zip`);
          showStatus(
            result.error
              ? `ZIP downloaded. ${result.error}`
              : `Exported ${ids.length} ${isLorebooks ? 'lorebook' : 'card'}${ids.length === 1 ? '' : 's'} as ZIP.`,
            result.error ? 7000 : 5000,
          );
        } else {
          showStatus(result.error || 'Export failed.', 7000);
        }
      } catch {
        showStatus('Export failed.');
      } finally {
        setIsBulkExporting(false);
      }
    },
    [isBulkExporting, showStatus],
  );

  const confirmCardExport = () => {
    if (!cardExportCheck) return;
    const { id, format } = cardExportCheck;
    setCardExportCheck(null);
    void handleCardExport(id, format, true);
  };

  const isImportableDrag = (e: React.DragEvent) => {
    if (!e.dataTransfer.types.includes('Files')) return false;
    const items = e.dataTransfer.items;
    if (!items || items.length === 0) return true;
    return Array.from(items).some((item) => {
      if (item.kind !== 'file') return false;
      if (
        item.type === 'application/zip' ||
        item.type === 'application/x-zip-compressed' ||
        item.type === ''
      ) {
        return true;
      }
      if (vaultTabRef.current === 'lorebooks') {
        return item.type === 'application/json';
      }
      return (
        item.type === 'application/json' ||
        item.type === 'image/png' ||
        item.type.startsWith('image/')
      );
    });
  };

  const handleDragEnter = (e: React.DragEvent) => {
    if (!isImportableDrag(e)) return;
    e.preventDefault();
    e.stopPropagation();
    dragDepthRef.current += 1;
    setIsDragOver(true);
  };

  const handleDragLeave = (e: React.DragEvent) => {
    if (!isImportableDrag(e) && dragDepthRef.current === 0) return;
    e.preventDefault();
    e.stopPropagation();
    dragDepthRef.current = Math.max(0, dragDepthRef.current - 1);
    if (dragDepthRef.current === 0) setIsDragOver(false);
  };

  const handleDragOver = (e: React.DragEvent) => {
    if (!isImportableDrag(e)) return;
    e.preventDefault();
    e.stopPropagation();
    e.dataTransfer.dropEffect = 'copy';
  };

  const handleDrop = async (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    dragDepthRef.current = 0;
    setIsDragOver(false);
    if (isImporting) {
      showStatus('Still importing. Drop the files again when it finishes.');
      return;
    }
    const files = e.dataTransfer.files;
    if (files?.length) {
      await importFiles(files);
    }
  };

  return {
    fileInputRef,
    isImporting,
    isExportingVault,
    exportingCardId,
    isDragOver,
    statusMessage,
    setStatusMessage,
    canBackup,
    backupConfirmOpen,
    includeBackupChats,
    setIncludeBackupChats,
    includeBackupKeys,
    setIncludeBackupKeys,
    restoreLoaded,
    isRestoring,
    restoreProgress,
    restoreResult,
    showStatus,
    handleImport,
    handleBackupClick,
    handleBackupCancel,
    handleExportVault,
    confirmRestore,
    cancelRestore,
    dismissRestoreResult,
    handleCardExport,
    handleBulkExport,
    isBulkExporting,
    cardExportCheck,
    confirmCardExport,
    cancelCardExport: () => setCardExportCheck(null),
    handleDragEnter,
    handleDragLeave,
    handleDragOver,
    handleDrop,
    openFilePicker: () => fileInputRef.current?.click(),
  };
}
