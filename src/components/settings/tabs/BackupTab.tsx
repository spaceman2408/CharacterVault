import React, { useRef, useState } from 'react';
import { AlertCircle, Check, Download, Loader2, Upload } from 'lucide-react';
import { characterSettingsService } from '../../../services/CharacterSettingsService';
import {
  applyBackupToDraft,
  buildBackupFilename,
  buildSettingsBackup,
  downloadSettingsBackup,
  parseSettingsBackup,
  withoutPersonas,
} from '../../../services/SettingsBackupService';
import { getFavoriteTags } from '../../../pages/ai-creation-studio/tags/tagData';
import { restoreBrowserSettings } from '../../../utils/browserSettings';
import { SettingsGroup } from '../components/SettingsGroup';
import { SettingsRow } from '../components/SettingsRow';
import { SettingsToggle } from '../components/SettingsToggle';
import { ConfirmDialog } from '../../ui/ConfirmDialog';
import type { SettingsTabProps } from '../types';

type SettingsBackup = ReturnType<typeof parseSettingsBackup>;

function describeBackupDate(backup: SettingsBackup): string {
  return Number.isNaN(Date.parse(backup.exportedAt))
    ? 'unknown date'
    : new Date(backup.exportedAt).toLocaleString();
}

export const BackupTab: React.FC<SettingsTabProps> = ({ setDraft, addToast }) => {
  const [includeKeys, setIncludeKeys] = useState(false);
  const [isExporting, setIsExporting] = useState(false);
  const [isImporting, setIsImporting] = useState(false);
  const [pendingBackup, setPendingBackup] = useState<SettingsBackup | null>(null);
  const [appliedNotice, setAppliedNotice] = useState<string | null>(null);
  const [importError, setImportError] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  const handleExport = async () => {
    setIsExporting(true);
    try {
      const saved = await characterSettingsService.getSettings();
      const file = withoutPersonas(buildSettingsBackup(saved, includeKeys, getFavoriteTags()));
      downloadSettingsBackup(file, buildBackupFilename());
      addToast?.(
        'success',
        includeKeys
          ? 'Settings exported with API keys. Store the file somewhere private.'
          : 'Settings exported without API keys.'
      );
    } catch {
      addToast?.('error', 'Failed to export settings');
    } finally {
      setIsExporting(false);
    }
  };

  const handleFile = async (file: File) => {
    setIsImporting(true);
    setImportError(null);
    setAppliedNotice(null);
    try {
      setPendingBackup(parseSettingsBackup(JSON.parse(await file.text())));
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Could not read that backup file.';
      setImportError(message);
      addToast?.('error', message);
    } finally {
      setIsImporting(false);
      if (fileRef.current) fileRef.current.value = '';
    }
  };

  const applyPendingBackup = () => {
    if (!pendingBackup) return;
    const backup = pendingBackup;
    setPendingBackup(null);
    setDraft((prev) => applyBackupToDraft(prev, backup));
    restoreBrowserSettings(backup.settings.browser);
    setAppliedNotice(`Restored settings from the backup of ${describeBackupDate(backup)}.`);
  };

  return (
    <div className="space-y-6">
      <SettingsGroup id="backup-export" title="Export settings">
        <SettingsToggle
          trailing
          id="backup-include-keys"
          checked={includeKeys}
          onChange={setIncludeKeys}
          label="Include API keys"
          description="Only to move your own setup between browsers."
        />
        {includeKeys && (
          <div
            role="alert"
            className="flex gap-2 border-t-0! px-4 pb-3 pl-9 text-xs leading-relaxed text-warning-soft-fg"
          >
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
            <p>
              <span className="font-semibold">This file will contain live API keys.</span>{' '}
              Anyone with it can spend your AI quota.
            </p>
          </div>
        )}
        <SettingsRow
          id="backup-export-file"
          label="Settings file"
          description="All your settings, as JSON. Personas are in vault backups."
        >
          <button
            type="button"
            onClick={() => void handleExport()}
            disabled={isExporting}
            className="inline-flex min-h-11 items-center gap-2 rounded-lg bg-accent px-4 text-sm font-medium text-accent-fg transition-opacity hover:opacity-90 outline-none! focus-visible:ring-2 focus-visible:ring-accent/50 disabled:cursor-not-allowed disabled:opacity-50 md:min-h-9"
          >
            {isExporting ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Download className="h-4 w-4" />
            )}
            {includeKeys ? 'Export with API keys' : 'Export'}
          </button>
        </SettingsRow>
      </SettingsGroup>

      <SettingsGroup id="backup-import" title="Import settings">
        <SettingsRow
          id="backup-import-file"
          label="Backup file"
          description="Replaces your settings after you confirm. A backup without keys keeps your keys."
        >
          <input
            ref={fileRef}
            type="file"
            accept=".json,application/json"
            className="hidden"
            aria-label="Choose a settings backup file"
            onChange={(e) => {
              const file = e.target.files?.[0];
              if (file) void handleFile(file);
            }}
          />
          <button
            type="button"
            onClick={() => fileRef.current?.click()}
            disabled={isImporting}
            className="inline-flex min-h-11 items-center gap-2 rounded-lg border border-border-strong bg-surface px-4 text-sm font-medium text-fg transition-colors hover:bg-hover outline-none! focus-visible:ring-2 focus-visible:ring-accent/50 disabled:cursor-not-allowed disabled:opacity-50 md:min-h-9"
          >
            {isImporting ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Upload className="h-4 w-4" />
            )}
            Choose backup file
          </button>
        </SettingsRow>
        {appliedNotice && (
          <p className="flex items-start gap-2 px-4 py-3 text-xs leading-relaxed text-success">
            <Check className="h-4 w-4 shrink-0" />
            {appliedNotice}
          </p>
        )}
        {importError && (
          <p className="flex items-start gap-2 px-4 py-3 text-xs leading-relaxed text-danger">
            <AlertCircle className="h-4 w-4 shrink-0" />
            {importError}
          </p>
        )}
      </SettingsGroup>
      <ConfirmDialog
        open={pendingBackup !== null}
        title="Restore settings from backup?"
        message={
          pendingBackup
            ? `Your current settings will be replaced with the backup from ${describeBackupDate(pendingBackup)}${
                pendingBackup.includeKeys ? ', including its API keys' : ''
              }. This cannot be undone.`
            : ''
        }
        confirmLabel="Restore"
        variant="danger"
        onConfirm={applyPendingBackup}
        onCancel={() => setPendingBackup(null)}
      />
    </div>
  );
};
