import JSZip from 'jszip';
import { characterImportService } from './CharacterImportService';
import { characterSettingsService } from './CharacterSettingsService';
import {
  FULL_BACKUP_KIND,
  FULL_BACKUP_VERSION,
  type BackupCustomContext,
  type FullBackupLink,
  type FullBackupManifest,
} from './CharacterExportService';
import { lorebookAttachmentService } from './LorebookAttachmentService';
import { customContextService, type CustomContextOwner } from './CustomContextService';
import { lorebookService, nameFromLorebookFile } from './LorebookService';
import {
  normalizeBackupData,
  parseSettingsBackup,
  type SettingsBackupFile,
} from './SettingsBackupService';
import { restoreBrowserSettings } from '../utils/browserSettings';
import { normalizeMacroHighlight, normalizeRoleplayHighlight } from '../db/characterTypes';
import { normalizeChatSettings } from './chat/chatPresets';
import { restorePersonas, withPersonaLibrary } from './chat/personaLibrary';
import { isDefaultAgentSkills } from './agentSkills';
import { characterDb } from '../db/CharacterDatabase';
import type { CharacterBook, VaultChat, VaultChatNode, VaultLorebook } from '../db/characterTypes';
import { notifyFavoritesChanged, setFavoriteTags } from '../pages/ai-creation-studio/tags/tagData';
import { VAULT_LABEL_MAX } from '../utils/vaultLabel';

export interface RestorePreview {
  mode: 'full' | 'legacy';
  manifest: FullBackupManifest | null;
  settings: SettingsBackupFile | null;
  settingsError: string | null;
  characterPaths: string[];
  lorebookPaths: string[];
  skippedCount: number;
  exportedAt: string | null;
  includeKeys: boolean;
}

export interface LoadedRestore {
  zip: JSZip;
  preview: RestorePreview;
}

export interface RestoreResult {
  charactersImported: number;
  charactersFailed: number;
  lorebooksImported: number;
  lorebooksFailed: number;
  chatsImported?: number;
  chatsSkipped?: number;
  settingsApplied: boolean;
  errors: { path: string; error: string }[];
}

export type RestoreProgress = (done: number, total: number) => void;

function cleanZipPath(raw: string): string {
  return raw.replace(/^\.\//, '').replace(/^\/+/, '');
}

function isSkippable(path: string): boolean {
  return path.split('/').some((segment) => segment === '__MACOSX' || segment.startsWith('.'));
}

function basename(path: string): string {
  return path.slice(path.lastIndexOf('/') + 1);
}

function mimeForCharacter(path: string): string {
  return path.toLowerCase().endsWith('.png') ? 'image/png' : 'application/json';
}

function storedLorebookName(data: unknown): string {
  if (typeof data !== 'object' || data === null) return '';
  const raw = data as { name?: unknown; originalData?: { name?: unknown } };
  const name = raw.originalData?.name ?? raw.name;
  return typeof name === 'string' ? name.trim() : '';
}

function parseLinks(input: unknown): FullBackupLink[] {
  if (!Array.isArray(input)) return [];
  return input.flatMap((link) => {
    if (typeof link !== 'object' || link === null) return [];
    const { character, lorebook } = link as Record<string, unknown>;
    if (typeof character !== 'string' || typeof lorebook !== 'string') return [];
    return [{ character: cleanZipPath(character), lorebook: cleanZipPath(lorebook) }];
  });
}

function parseLorebookTags(input: unknown): Record<string, string[]> {
  if (typeof input !== 'object' || input === null || Array.isArray(input)) return {};
  const tagsByPath: Record<string, string[]> = {};
  for (const [path, tags] of Object.entries(input)) {
    if (!Array.isArray(tags)) continue;
    const clean = tags.filter((tag): tag is string => typeof tag === 'string');
    if (clean.length > 0) tagsByPath[cleanZipPath(path)] = clean;
  }
  return tagsByPath;
}

function parseVaultLabels(input: unknown): Record<string, string> {
  if (typeof input !== 'object' || input === null || Array.isArray(input)) return {};
  const labelByPath: Record<string, string> = {};
  for (const [path, label] of Object.entries(input)) {
    if (typeof label === 'string' && label.trim()) labelByPath[cleanZipPath(path)] = label.trim().slice(0, VAULT_LABEL_MAX);
  }
  return labelByPath;
}

function parseCustomContext(input: unknown): Record<string, BackupCustomContext> {
  if (typeof input !== 'object' || input === null || Array.isArray(input)) return {};
  const contextByPath: Record<string, BackupCustomContext> = {};
  for (const [path, value] of Object.entries(input)) {
    if (typeof value !== 'object' || value === null) continue;
    const { content, enabled } = value as Record<string, unknown>;
    if (typeof content !== 'string' || content.length === 0) continue;
    contextByPath[cleanZipPath(path)] = { content, enabled: enabled !== false };
  }
  return contextByPath;
}

function parseManifest(input: unknown): FullBackupManifest {
  if (typeof input !== 'object' || input === null || Array.isArray(input)) {
    throw new Error('Backup manifest is not valid.');
  }
  const raw = input as Record<string, unknown>;
  if (raw.kind !== FULL_BACKUP_KIND) {
    throw new Error('That file is not a CharacterVault full backup.');
  }
  if (raw.version !== FULL_BACKUP_VERSION) {
    throw new Error(`Unsupported backup version (${String(raw.version)}). Expected version 1.`);
  }
  const counts = (raw.counts ?? {}) as Record<string, unknown>;
  return {
    kind: FULL_BACKUP_KIND,
    version: FULL_BACKUP_VERSION,
    exportedAt: typeof raw.exportedAt === 'string' ? raw.exportedAt : new Date().toISOString(),
    includeKeys: raw.includeKeys === true,
    counts: {
      characters: typeof counts.characters === 'number' ? counts.characters : 0,
      ...(typeof counts.chats === 'number' && { chats: counts.chats }),
      lorebooks: typeof counts.lorebooks === 'number' ? counts.lorebooks : 0,
    },
    ...(Array.isArray(raw.favorites)
      ? { favorites: raw.favorites.filter((path): path is string => typeof path === 'string').map(cleanZipPath) }
      : {}),
    ...(raw.vaultLabels !== undefined ? { vaultLabels: parseVaultLabels(raw.vaultLabels) } : {}),
    ...(Array.isArray(raw.links) ? { links: parseLinks(raw.links) } : {}),
    ...(raw.lorebookTags !== undefined ? { lorebookTags: parseLorebookTags(raw.lorebookTags) } : {}),
    ...(raw.customContext !== undefined ? { customContext: parseCustomContext(raw.customContext) } : {}),
  };
}

function validBranchTree(chat: VaultChat, nodes: VaultChatNode[]) {
  const parents = new Map(nodes.map((n) => [n.id, n.parentId]));
  if (parents.size !== nodes.length || (chat.activeLeafId !== null && !parents.has(chat.activeLeafId))) return false;
  const verified = new Set<string>();
  for (const node of nodes) {
    if (!node.id || typeof node.id !== 'string' || typeof node.createdAt !== 'string' ||
        !['user', 'character'].includes(node.role) || !Array.isArray(node.swipes) ||
        !node.swipes.every((text) => typeof text === 'string') ||
        !Number.isInteger(node.activeSwipe) || node.swipes[node.activeSwipe] === undefined) return false;
    let id: string | null = node.id;
    const path = new Set<string>();
    while (id !== null && !verified.has(id)) {
      if (!parents.has(id) || path.has(id)) return false;
      path.add(id);
      id = parents.get(id)!;
    }
    for (const key of path) verified.add(key);
  }
  return true;
}

async function restoreChats(
  data: { chats: VaultChat[]; chatNodes: VaultChatNode[]; characterPaths: Record<string, string> },
  restored: Map<string, string>,
) {
  if (!Array.isArray(data?.chats) || !Array.isArray(data.chatNodes)) throw new Error('Invalid chat data.');
  const grouped = new Map<string, VaultChatNode[]>();
  for (const node of data.chatNodes) {
    const nodes = grouped.get(node.chatId) ?? [];
    nodes.push(node);
    grouped.set(node.chatId, nodes);
  }
  const { characters, chats, chatNodes } = characterDb;
  return characterDb.transaction('rw', [characters, chats, chatNodes], async () => {
    let chatsImported = 0;
    for (const chat of data.chats) {
      if (!chat?.id || typeof chat.id !== 'string' || typeof chat.characterId !== 'string' ||
          typeof chat.title !== 'string' || typeof chat.updatedAt !== 'string') continue;
      const characterId = restored.get(data.characterPaths?.[chat.characterId]) ?? chat.characterId;
      const nodes = grouped.get(chat.id) ?? [];
      if (!validBranchTree(chat, nodes) || !(await characters.get(characterId)) || await chats.get(chat.id)) continue;
      const conflicts = await chatNodes.bulkGet(nodes.map((node) => node.id));
      if (conflicts.some(Boolean)) continue;
      await chats.add({ ...chat, characterId });
      await chatNodes.bulkAdd(nodes);
      chatsImported++;
    }
    return { chatsImported, chatsSkipped: data.chats.length - chatsImported };
  });
}

/** Same entry texts and keys. Everything else can differ between a card file and a lorebook file. */
function sameEntryTexts(left: CharacterBook, right: CharacterBook): boolean {
  const texts = (book: CharacterBook) =>
    JSON.stringify(
      book.entries
        .map(({ keys, content }) => JSON.stringify([keys.map((key) => key.trim()).filter(Boolean), content.trim()]))
        .sort(),
    );
  return texts(left) === texts(right);
}

export class VaultRestoreService {
  async loadPreview(file: File): Promise<LoadedRestore> {
    let zip: JSZip;
    try {
      zip = await JSZip.loadAsync(await file.arrayBuffer());
    } catch {
      throw new Error('That file is not a readable ZIP archive.');
    }

    const characterPaths: string[] = [];
    const lorebookPaths: string[] = [];
    let skippedCount = 0;
    let manifest: FullBackupManifest | null = null;
    let settings: SettingsBackupFile | null = null;
    let settingsError: string | null = null;

    const manifestEntry = zip.file('manifest.json');
    if (manifestEntry) {
      try {
        manifest = parseManifest(JSON.parse(await manifestEntry.async('string')));
      } catch (err) {
        throw err instanceof Error ? err : new Error('Backup manifest is not valid.');
      }
    }

    const settingsEntry = zip.file('settings.json');
    if (settingsEntry) {
      try {
        settings = parseSettingsBackup(JSON.parse(await settingsEntry.async('string')));
      } catch (err) {
        settingsError = err instanceof Error ? err.message : 'Settings entry is not valid.';
      }
    }

    const paths = Object.keys(zip.files).sort();
    for (const rawPath of paths) {
      const entry = zip.files[rawPath];
      const path = cleanZipPath(rawPath);
      if (!entry || entry.dir || isSkippable(path)) continue;
      const lower = path.toLowerCase();
      if (manifest?.counts.chats !== undefined && lower === 'chats.json') continue;
      if (lower === 'manifest.json' || lower === 'settings.json') continue;
      if (lower.startsWith('lorebooks/') && lower.endsWith('.json')) {
        lorebookPaths.push(path);
      } else if (lower.startsWith('characters/') && (lower.endsWith('.png') || lower.endsWith('.json'))) {
        characterPaths.push(path);
      } else if (!lower.includes('/') && (lower.endsWith('.png') || lower.endsWith('.json'))) {
        characterPaths.push(path);
      } else {
        skippedCount += 1;
      }
    }

    return {
      zip,
      preview: {
        mode: manifest ? 'full' : 'legacy',
        manifest,
        settings,
        settingsError,
        characterPaths,
        lorebookPaths,
        skippedCount,
        exportedAt: manifest?.exportedAt ?? settings?.exportedAt ?? null,
        includeKeys: settings?.includeKeys ?? false,
      },
    };
  }

  async restore(loaded: LoadedRestore, onProgress?: RestoreProgress): Promise<RestoreResult> {
    const { zip, preview } = loaded;
    const errors: { path: string; error: string }[] = [];
    let charactersImported = 0;
    let charactersFailed = 0;
    let lorebooksImported = 0;
    let lorebooksFailed = 0;

    const favorites = new Set(preview.manifest?.favorites ?? []);
    const restoredCharacterIds = new Map<string, string>();
    const restoredLorebooks = new Map<string, VaultLorebook>();
    const total = preview.characterPaths.length + preview.lorebookPaths.length;
    let done = 0;
    const tick = () => {
      done += 1;
      onProgress?.(done, total);
    };

    for (const path of preview.characterPaths) {
      try {
        const entry = zip.file(path);
        if (!entry) throw new Error('Entry is missing from the archive.');
        const bytes = await entry.async('arraybuffer');
        const file = new File([bytes], basename(path), { type: mimeForCharacter(path) });
        const result = await characterImportService.importFromFile(file);
        if (result.success) {
          charactersImported += 1;
          if (result.character) restoredCharacterIds.set(path, result.character.id);
          if (result.character && favorites.has(path)) {
            await characterDb.setFavorite(result.character.id, true).catch(() => undefined);
          }
          const vaultLabel = preview.manifest?.vaultLabels?.[path];
          if (result.character && vaultLabel) {
            await characterDb.updateCharacter(result.character.id, { vaultLabel }).catch(() => undefined);
          }
        } else {
          charactersFailed += 1;
          errors.push({ path, error: result.error || 'Import failed.' });
        }
      } catch (err) {
        charactersFailed += 1;
        errors.push({ path, error: err instanceof Error ? err.message : 'Import failed.' });
      }
      tick();
    }

    for (const path of preview.lorebookPaths) {
      try {
        const entry = zip.file(path);
        if (!entry) throw new Error('Entry is missing from the archive.');
        const data = JSON.parse(await entry.async('string'));
        const lorebook = await lorebookService.importFromData(
          data,
          storedLorebookName(data) || nameFromLorebookFile(basename(path)),
          preview.manifest?.lorebookTags?.[path],
        );
        restoredLorebooks.set(path, lorebook);
        lorebooksImported += 1;
        if (favorites.has(path)) {
          await characterDb.setLorebookFavorite(lorebook.id, true).catch(() => undefined);
        }
      } catch (err) {
        lorebooksFailed += 1;
        errors.push({ path, error: err instanceof Error ? err.message : 'Import failed.' });
      }
      tick();
    }

    await this.restoreLinks(preview.manifest?.links ?? [], restoredCharacterIds, restoredLorebooks);

    const customContext = preview.manifest?.customContext ?? {};
    const contextOwners: [Map<string, string>, CustomContextOwner][] = [
      [restoredCharacterIds, 'character'],
      [new Map([...restoredLorebooks].map(([path, lorebook]) => [path, lorebook.id])), 'lorebook'],
    ];
    for (const [idsByPath, owner] of contextOwners) {
      for (const [path, ownerId] of idsByPath) {
        const context = customContext[path];
        if (!context) continue;
        await customContextService.save(ownerId, context, owner).catch(() => undefined);
      }
    }

    let chatResult;
    if (preview.manifest?.counts.chats !== undefined) {
      try {
        const entry = zip.file('chats.json');
        if (!entry) throw new Error('Missing chat data.');
        chatResult = await restoreChats(JSON.parse(await entry.async('string')), restoredCharacterIds);
      } catch (err) {
        errors.push({ path: 'chats.json', error: err instanceof Error ? err.message : 'Chat restore failed.' });
      }
    }

    let settingsApplied = false;
    if (preview.settings && !preview.settingsError) {
      await this.applySettingsBackup(preview.settings);
      settingsApplied = true;
    }

    return {
      charactersImported,
      charactersFailed,
      lorebooksImported,
      lorebooksFailed,
      ...chatResult,
      settingsApplied,
      errors,
    };
  }

  /**
   * The card file and the lorebook file come back with small format
   * differences, and linked sync stops while the two copies differ. The card's
   * copy is the more complete one, so it is written to the vault book.
   * A card can also be linked while keeping its own entries; then both stay.
   */
  private async restoreLinks(
    links: FullBackupLink[],
    characterIds: Map<string, string>,
    lorebooks: Map<string, VaultLorebook>,
  ): Promise<void> {
    const linkedByBook = new Map<VaultLorebook, string[]>();
    for (const link of links) {
      const characterId = characterIds.get(link.character);
      const lorebook = lorebooks.get(link.lorebook);
      if (!characterId || !lorebook) continue;
      try {
        await lorebookAttachmentService.attach(characterId, lorebook.id);
        linkedByBook.set(lorebook, [...(linkedByBook.get(lorebook) ?? []), characterId]);
      } catch {
        continue;
      }
    }

    for (const [lorebook, linkedIds] of linkedByBook) {
      for (const characterId of linkedIds) {
        try {
          const embedded = (await characterDb.getCharacter(characterId))?.data.characterBook;
          if (!embedded || !sameEntryTexts(embedded, lorebook.book)) continue;
          await lorebookAttachmentService.writeEmbeddedToVault(lorebook.id, embedded, lorebook.name, characterId);
          break;
        } catch {
          continue;
        }
      }
    }
  }

  async applySettingsBackup(backup: SettingsBackupFile): Promise<void> {
    const data = normalizeBackupData(backup.settings);

    if (backup.includeKeys) {
      await characterSettingsService.saveAllAISettings(
        data.ai,
        data.sampler,
        data.prompts,
        data.promptModels,
        data.agentModel,
        data.toolbar,
      );
    } else {
      const current = await characterSettingsService.getAISettings();
      await characterSettingsService.saveAllAISettings(
        {
          ...data.ai,
          apiKey: current.apiKey,
          apiKeysByBaseUrl: current.apiKeysByBaseUrl,
        },
        data.sampler,
        data.prompts,
        data.promptModels,
        data.agentModel,
        data.toolbar,
      );
    }

    const currentSettings = await characterSettingsService.getSettings({ includePortraits: true });
    const chat = data.chat && withPersonaLibrary(
      data.chat,
      restorePersonas(normalizeChatSettings(currentSettings.chat).personaLibrary, data.chat.personaLibrary),
    );
    const spellcheck = data.ui.spellcheck ?? { enabled: true, language: 'en', ignoredWords: [], customWords: [] };
    await characterSettingsService.saveSettings({
      ...currentSettings,
      ui: {
        ...currentSettings.ui,
        editorFontSize: data.ui.editorFontSize,
        showLuckyVortex: data.ui.showLuckyVortex ?? true,
        markdownImageOpenLinks: data.ui.markdownImageOpenLinks ?? true,
        defaultChatPanel: data.ui.defaultChatPanel ?? 'orion',
        requireAgentReview: data.ui.requireAgentReview ?? false,
        personaAgent: data.ui.personaAgent,
        agentKeepEdits: data.ui.agentKeepEdits ?? false,
        agentSkillsEnabled: data.ui.agentSkillsEnabled ?? true,
        creatorNotesRemoteWarning: data.ui.creatorNotesRemoteWarning ?? true,
        exportChecklist: data.ui.exportChecklist ?? true,
        roleplayHighlight: normalizeRoleplayHighlight(data.ui.roleplayHighlight),
        macroHighlight: normalizeMacroHighlight(data.ui.macroHighlight),
        macroAutoConvert: data.ui.macroAutoConvert ?? true,
      },
      sectionOrder: data.sectionOrder,
      hiddenSections: data.hiddenSections,
      contextSectionIds: data.contextSectionIds,
      studio: data.studio,
      ...(chat ? { chat } : {}),
      ...(data.agentSkills
        ? { agentSkills: isDefaultAgentSkills(data.agentSkills) ? undefined : data.agentSkills }
        : {}),
    }, chat ? 'replace' : undefined);

    const storedSpell = await characterSettingsService.getSpellcheckSettings();
    await characterSettingsService.saveSpellcheckSettings({
      enabled: spellcheck.enabled,
      language: spellcheck.language,
      ignoredWords: [...new Set([...storedSpell.ignoredWords, ...spellcheck.ignoredWords])],
      customWords: [...new Set([...storedSpell.customWords, ...spellcheck.customWords])],
    });

    setFavoriteTags(data.studioFavorites);
    notifyFavoritesChanged();
    restoreBrowserSettings(data.browser);
  }
}

export const vaultRestoreService = new VaultRestoreService();
