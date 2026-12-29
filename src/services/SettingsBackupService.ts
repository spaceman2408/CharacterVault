import type {
  AgentSkill,
  AIConfig,
  CharacterSection,
  CharacterVaultSettings,
  ChatSettings,
  DefaultChatPanel,
  MacroHighlightSettings,
  OpenRouterOptions,
  PromptModelBinding,
  PromptModelMap,
  PromptSettings,
  RoleplayHighlightSettings,
  SamplerSettings,
  StudioSettings,
  ToolbarConfig,
} from '../db/characterTypes';
import {
  CHARACTER_SECTIONS,
  DEFAULT_AGENT_KEEP_EDITS,
  DEFAULT_PERSONA_AGENT,
  type PersonaAgentSettings,
  DEFAULT_AGENT_SKILLS_ENABLED,
  DEFAULT_CHARACTER_VAULT_SETTINGS,
  DEFAULT_CREATOR_NOTES_REMOTE_WARNING,
  DEFAULT_EXPORT_CHECKLIST,
  DEFAULT_MACRO_AUTO_CONVERT,
  DEFAULT_SECTION_ORDER,
  DEFAULT_SETTINGS,
  DEFAULT_SPELLCHECK_SETTINGS,
  OPENROUTER_QUANT_FLOORS,
  OPENROUTER_SORTS,
  clampContextLength,
  MAX_TOKENS_LIMIT,
  normalizeDefaultChatPanel,
  normalizeMacroHighlight,
  normalizeRoleplayHighlight,
  normalizeStudioSettings,
  normalizeToolbarConfig,
} from '../db/characterTypes';
import {
  getStoredApiKey,
  normalizeBaseUrl,
  normalizeCustomBaseUrlPresets,
} from '../utils/aiBaseUrl';
import { MAX_FONT_SIZE, MIN_FONT_SIZE } from '../editor/extensions/fontSizeControl';
import { addLegacyPersonaSkill } from '../db/defaultAgentSkills';
import { normalizeAgentSkills, resolveAgentSkills } from './agentSkills';
import { normalizeChatSettings } from './chat/chatPresets';
import { persistableAIConfig } from './CharacterSettingsService';
import { normalizeModelBinding, normalizePromptModelMap } from './resolveOperationConfig';
import { prunePromptModelsForToolbar } from './toolbarConfig';
import { normalizeBrowserSettings, readBrowserSettings, type BrowserSettings } from '../utils/browserSettings';

export const SETTINGS_BACKUP_KIND = 'charactervault-settings';
export const SETTINGS_BACKUP_VERSION = 1;

export interface StudioFavoriteRef {
  category: string;
  tag: string;
}

export interface SettingsBackupData {
  ai: AIConfig;
  sampler: SamplerSettings;
  prompts: PromptSettings;
  promptModels: PromptModelMap;
  toolbar: ToolbarConfig;
  agentModel: PromptModelBinding | null;
  studio: StudioSettings;
  studioFavorites: StudioFavoriteRef[];
  ui: CharacterVaultSettings['ui'];
  sectionOrder: CharacterSection[];
  hiddenSections: CharacterSection[];
  contextSectionIds: CharacterSection[];
  /** Missing in backups made before skills existed; restoring one keeps the current skills. */
  agentSkills?: AgentSkill[];
  /** Missing in older backups; restoring one keeps the current chat settings. */
  chat?: ChatSettings;
  /** Missing in older backups; restoring one keeps the current ones. */
  browser?: BrowserSettings;
}

export interface SettingsBackupFile {
  kind: typeof SETTINGS_BACKUP_KIND;
  version: typeof SETTINGS_BACKUP_VERSION;
  exportedAt: string;
  includeKeys: boolean;
  settings: SettingsBackupData;
}

const VALID_SECTIONS = new Set<string>(CHARACTER_SECTIONS.map((s) => s.id));
const VALID_REASONING_EFFORTS = new Set(['minimal', 'low', 'medium', 'high', 'xhigh', 'max']);

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function asString(value: unknown, fallback: string): string {
  return typeof value === 'string' ? value : fallback;
}

function asBoolean(value: unknown, fallback: boolean): boolean {
  return typeof value === 'boolean' ? value : fallback;
}

function asNumber(value: unknown, fallback: number): number {
  return typeof value === 'number' && Number.isFinite(value) ? value : fallback;
}

function asStringMap(value: unknown): Record<string, string> {
  if (!isRecord(value)) return {};
  const out: Record<string, string> = {};
  for (const [k, v] of Object.entries(value)) {
    if (typeof v === 'string') out[k] = v;
  }
  return out;
}

function asWordList(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  const seen = new Set<string>();
  for (const entry of value) {
    if (typeof entry !== 'string') continue;
    const word = entry.trim().toLowerCase();
    if (word) seen.add(word);
  }
  return [...seen];
}

function normalizeSectionList(value: unknown): CharacterSection[] {
  if (!Array.isArray(value)) return [];
  const seen = new Set<string>();
  const out: CharacterSection[] = [];
  for (const entry of value) {
    if (typeof entry !== 'string' || !VALID_SECTIONS.has(entry) || seen.has(entry)) continue;
    seen.add(entry);
    out.push(entry as CharacterSection);
  }
  return out;
}

function normalizeSectionOrder(value: unknown): CharacterSection[] {
  const kept = normalizeSectionList(value);
  const missing = DEFAULT_SECTION_ORDER.filter((id) => !kept.includes(id));
  return [...kept, ...missing];
}

function normalizeFavoriteRefs(value: unknown): StudioFavoriteRef[] {
  if (!Array.isArray(value)) return [];
  const seen = new Set<string>();
  const out: StudioFavoriteRef[] = [];
  for (const entry of value) {
    if (!isRecord(entry)) continue;
    const { category, tag } = entry;
    if (typeof category !== 'string' || typeof tag !== 'string') continue;
    if (!category || !tag) continue;
    const key = `${category}:${tag}`;
    if (seen.has(key)) continue;
    seen.add(key);
    out.push({ category, tag });
  }
  return out;
}

function normalizeBackupAI(value: unknown): AIConfig {
  const raw = isRecord(value) ? value : {};
  const base: AIConfig = {
    ...DEFAULT_SETTINGS.ai,
    baseUrl: asString(raw.baseUrl, DEFAULT_SETTINGS.ai.baseUrl),
    apiKey: asString(raw.apiKey, ''),
    apiKeysByBaseUrl: asStringMap(raw.apiKeysByBaseUrl),
    modelId: asString(raw.modelId, ''),
    modelIdsByBaseUrl: asStringMap(raw.modelIdsByBaseUrl),
    availableModels: [],
    enableStreaming: asBoolean(raw.enableStreaming, DEFAULT_SETTINGS.ai.enableStreaming),
    enableReasoning: asBoolean(raw.enableReasoning, DEFAULT_SETTINGS.ai.enableReasoning),
    showReasoning: asBoolean(raw.showReasoning, DEFAULT_SETTINGS.ai.showReasoning),
    reasoningEffort:
      typeof raw.reasoningEffort === 'string' && VALID_REASONING_EFFORTS.has(raw.reasoningEffort)
        ? (raw.reasoningEffort as AIConfig['reasoningEffort'])
        : DEFAULT_SETTINGS.ai.reasoningEffort,
    lastCustomBaseUrl: asString(raw.lastCustomBaseUrl, ''),
    customBaseUrlPresets: normalizeCustomBaseUrlPresets(raw.customBaseUrlPresets),
    selectedProvider: typeof raw.selectedProvider === 'string' ? raw.selectedProvider : undefined,
    providerByModelId: asStringMap(raw.providerByModelId),
    subscriptionModelsOnly: asBoolean(
      raw.subscriptionModelsOnly,
      DEFAULT_SETTINGS.ai.subscriptionModelsOnly ?? false
    ),
    billingMode: raw.billingMode === 'paygo' ? 'paygo' : 'sub',
    enableCacheProviderRouting: asBoolean(
      raw.enableCacheProviderRouting,
      DEFAULT_SETTINGS.ai.enableCacheProviderRouting ?? false
    ),
    openRouter: normalizeBackupOpenRouter(raw.openRouter),
  };
  return persistableAIConfig(base);
}

function normalizeBackupOpenRouter(value: unknown): OpenRouterOptions {
  const raw = isRecord(value) ? value : {};
  return {
    providerByModelId: asStringMap(raw.providerByModelId),
    pinnedHostOnly: asBoolean(raw.pinnedHostOnly, false),
    sort: OPENROUTER_SORTS.find((sort) => sort === raw.sort),
    denyDataCollection: asBoolean(raw.denyDataCollection, false),
    zdrOnly: asBoolean(raw.zdrOnly, false),
    minQuantization: OPENROUTER_QUANT_FLOORS.find((floor) => floor === raw.minQuantization),
    hideUnknownQuant: asBoolean(raw.hideUnknownQuant, false),
    freeModelsOnly: asBoolean(raw.freeModelsOnly, false),
    exactoForAgent: asBoolean(raw.exactoForAgent, false),
  };
}

function normalizeBackupSampler(value: unknown): SamplerSettings {
  const raw = isRecord(value) ? value : {};
  const d = DEFAULT_SETTINGS.sampler;
  return {
    temperature: asNumber(raw.temperature, d.temperature),
    topP: asNumber(raw.topP, d.topP),
    contextLength: clampContextLength(asNumber(raw.contextLength, d.contextLength)),
    maxTokens: Math.min(asNumber(raw.maxTokens, d.maxTokens), MAX_TOKENS_LIMIT),
  };
}

function normalizeBackupPrompts(value: unknown): PromptSettings {
  const raw = isRecord(value) ? value : {};
  const d = DEFAULT_SETTINGS.prompts;
  return {
    expand: asString(raw.expand, d.expand),
    rewrite: asString(raw.rewrite, d.rewrite),
    instruct: asString(raw.instruct, d.instruct),
    shorten: asString(raw.shorten, d.shorten),
    lengthen: asString(raw.lengthen, d.lengthen),
    vivid: asString(raw.vivid, d.vivid),
    emotion: asString(raw.emotion, d.emotion),
    grammar: asString(raw.grammar, d.grammar),
  };
}

function normalizePersonaAgent(value: unknown): PersonaAgentSettings {
  const raw = isRecord(value) ? value : {};
  const { length, customTokens, skillId } = raw;
  return {
    length: length === 'balanced' || length === 'detailed' || length === 'custom' ? length : DEFAULT_PERSONA_AGENT.length,
    customTokens: typeof customTokens === 'number' && Number.isSafeInteger(customTokens) && customTokens > 0
      ? customTokens : DEFAULT_PERSONA_AGENT.customTokens,
    skillId: typeof skillId === 'string' ? skillId : DEFAULT_PERSONA_AGENT.skillId,
  };
}

function normalizeBackupUi(value: unknown): CharacterVaultSettings['ui'] {
  const raw = isRecord(value) ? value : {};
  const defaults = DEFAULT_CHARACTER_VAULT_SETTINGS.ui;
  const spellRaw = isRecord(raw.spellcheck) ? raw.spellcheck : {};
  const theme = raw.theme === 'light' || raw.theme === 'dark' || raw.theme === 'system' ? raw.theme : defaults.theme;
  return {
    theme,
    editorFontSize: Math.min(
      MAX_FONT_SIZE,
      Math.max(MIN_FONT_SIZE, asNumber(raw.editorFontSize, defaults.editorFontSize))
    ),
    sidebarWidth: asNumber(raw.sidebarWidth, defaults.sidebarWidth),
    showLuckyVortex: asBoolean(raw.showLuckyVortex, true),
    markdownImageOpenLinks: asBoolean(raw.markdownImageOpenLinks, true),
    defaultChatPanel: normalizeDefaultChatPanel(raw.defaultChatPanel),
    requireAgentReview: asBoolean(raw.requireAgentReview, false),
    personaAgent: normalizePersonaAgent(raw.personaAgent),
    agentKeepEdits: asBoolean(raw.agentKeepEdits, DEFAULT_AGENT_KEEP_EDITS),
    agentSkillsEnabled: asBoolean(raw.agentSkillsEnabled, DEFAULT_AGENT_SKILLS_ENABLED),
    creatorNotesRemoteWarning: asBoolean(
      raw.creatorNotesRemoteWarning,
      DEFAULT_CREATOR_NOTES_REMOTE_WARNING,
    ),
    exportChecklist: asBoolean(raw.exportChecklist, DEFAULT_EXPORT_CHECKLIST),
    roleplayHighlight: normalizeRoleplayHighlight(
      isRecord(raw.roleplayHighlight) ? raw.roleplayHighlight : undefined,
    ),
    macroHighlight: normalizeMacroHighlight(
      isRecord(raw.macroHighlight) ? raw.macroHighlight : undefined,
    ),
    macroAutoConvert: asBoolean(raw.macroAutoConvert, DEFAULT_MACRO_AUTO_CONVERT),
    spellcheck: {
      enabled: asBoolean(spellRaw.enabled, DEFAULT_SPELLCHECK_SETTINGS.enabled),
      language: asString(spellRaw.language, DEFAULT_SPELLCHECK_SETTINGS.language) || 'en',
      ignoredWords: asWordList(spellRaw.ignoredWords),
      customWords: asWordList(spellRaw.customWords),
    },
  };
}

export function normalizeBackupData(value: unknown): SettingsBackupData {
  const raw = isRecord(value) ? value : {};
  const toolbar = normalizeToolbarConfig(raw.toolbar);
  return {
    ai: normalizeBackupAI(raw.ai),
    sampler: normalizeBackupSampler(raw.sampler),
    prompts: normalizeBackupPrompts(raw.prompts),
    promptModels: prunePromptModelsForToolbar(
      normalizePromptModelMap(
        isRecord(raw.promptModels) ? (raw.promptModels as PromptModelMap) : undefined,
      ),
      toolbar,
    ),
    agentModel: normalizeModelBinding(
      isRecord(raw.agentModel) ? (raw.agentModel as unknown as PromptModelBinding) : undefined
    ) ?? null,
    toolbar,
    studio: normalizeStudioSettings(isRecord(raw.studio) ? raw.studio : undefined),
    studioFavorites: normalizeFavoriteRefs(raw.studioFavorites),
    ui: normalizeBackupUi(raw.ui),
    sectionOrder: normalizeSectionOrder(raw.sectionOrder),
    hiddenSections: normalizeSectionList(raw.hiddenSections),
    contextSectionIds: normalizeSectionList(raw.contextSectionIds),
    agentSkills: normalizeAgentSkills(raw.agentSkills),
    chat: isRecord(raw.chat) ? normalizeChatSettings(raw.chat) : undefined,
    browser: normalizeBrowserSettings(raw.browser),
  };
}

export function buildSettingsBackup(
  saved: CharacterVaultSettings,
  includeKeys: boolean,
  favorites: readonly StudioFavoriteRef[] = []
): SettingsBackupFile {
  const ai = persistableAIConfig(saved.ai ?? DEFAULT_SETTINGS.ai);
  const data = normalizeBackupData({
    ai: includeKeys
      ? ai
      : { ...ai, apiKey: '', apiKeysByBaseUrl: {} },
    sampler: saved.sampler,
    prompts: saved.prompts,
    promptModels: saved.promptModels,
    agentModel: saved.agentModel,
    toolbar: saved.toolbar,
    studio: saved.studio,
    studioFavorites: [...favorites],
    ui: saved.ui,
    sectionOrder: saved.sectionOrder,
    hiddenSections: saved.hiddenSections,
    contextSectionIds: saved.contextSectionIds,
    agentSkills: resolveAgentSkills(saved.agentSkills),
    chat: normalizeChatSettings(saved.chat),
    browser: readBrowserSettings(),
  });
  data.ai.availableModels = [];
  return {
    kind: SETTINGS_BACKUP_KIND,
    version: SETTINGS_BACKUP_VERSION,
    exportedAt: new Date().toISOString(),
    includeKeys,
    settings: data,
  };
}

export type SettingsOnlyBackupFile = Omit<SettingsBackupFile, 'settings'> & {
  settings: Omit<SettingsBackupData, 'chat'> & {
    chat?: Omit<ChatSettings, 'persona' | 'personaLibrary'>;
  };
};

/** Personas are vault content: vault backups carry them, the settings file does not. */
export function withoutPersonas(file: SettingsBackupFile): SettingsOnlyBackupFile {
  const { chat, ...settings } = file.settings;
  if (!chat) return { ...file, settings };
  const { persona: _persona, personaLibrary: _personaLibrary, ...chatSettings } = chat;
  void _persona;
  void _personaLibrary;
  return { ...file, settings: { ...settings, chat: chatSettings } };
}

export function parseSettingsBackup(input: unknown): SettingsBackupFile {
  if (!isRecord(input)) throw new Error('That file is not a CharacterVault settings backup.');
  if (input.kind !== SETTINGS_BACKUP_KIND) {
    throw new Error('That file is not a CharacterVault settings backup.');
  }
  if (input.version !== SETTINGS_BACKUP_VERSION) {
    throw new Error(`Unsupported backup version (${String(input.version)}). Expected version 1.`);
  }
  if (!isRecord(input.settings)) throw new Error('Backup is missing its settings payload.');
  const settings = normalizeBackupData(input.settings);
  if (!isRecord(input.settings.ui) || !input.settings.ui.personaAgent) {
    settings.agentSkills = addLegacyPersonaSkill(settings.agentSkills);
  }
  return {
    kind: SETTINGS_BACKUP_KIND,
    version: SETTINGS_BACKUP_VERSION,
    exportedAt: asString(input.exportedAt, new Date().toISOString()),
    includeKeys: asBoolean(input.includeKeys, false),
    settings,
  };
}

export function buildBackupFilename(now: Date = new Date()): string {
  const stamp = now.toISOString().slice(0, 10);
  return `charactervault-settings-${stamp}.json`;
}

export function downloadSettingsBackup(file: SettingsOnlyBackupFile, filename: string): void {
  if (typeof document === 'undefined') return;
  const blob = new Blob([JSON.stringify(file, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  // Revoke on a delay: immediate revocation can abort the download in Firefox
  // before the browser has fetched the blob URL.
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export interface BackupDraftTarget {
  ai: AIConfig;
  sampler: SamplerSettings;
  prompts: PromptSettings;
  promptModels: PromptModelMap;
  toolbar: ToolbarConfig;
  agentModel: PromptModelBinding | undefined;
  showLuckyVortex: boolean;
  editorFontSize: number;
  markdownImageOpenLinks: boolean;
  defaultChatPanel: DefaultChatPanel;
  requireAgentReview: boolean;
  personaAgent: PersonaAgentSettings;
  agentKeepEdits: boolean;
  agentSkillsEnabled: boolean;
  agentSkills: AgentSkill[];
  creatorNotesRemoteWarning: boolean;
  exportChecklist: boolean;
  roleplayHighlight: RoleplayHighlightSettings;
  macroHighlight: MacroHighlightSettings;
  macroAutoConvert: boolean;
  spellcheckEnabled: boolean;
  spellcheckLanguage: string;
  spellcheckIgnoredWords: string[];
  spellcheckCustomWords: string[];
  sectionOrder: CharacterSection[];
  hiddenSections: CharacterSection[];
  contextSectionIds: CharacterSection[];
  studioFavorites: StudioFavoriteRef[];
  studio: StudioSettings;
  chat: ChatSettings;
}

export function applyBackupToDraft<T extends BackupDraftTarget>(
  prev: T,
  backup: SettingsBackupFile
): T {
  const { settings, includeKeys } = backup;
  const spellcheck = settings.ui.spellcheck ?? { ...DEFAULT_SPELLCHECK_SETTINGS };
  const sameBaseUrl = normalizeBaseUrl(prev.ai.baseUrl) === normalizeBaseUrl(settings.ai.baseUrl);
  return {
    ...prev,
    ai: {
      ...settings.ai,
      availableModels: sameBaseUrl ? prev.ai.availableModels : [],
      ...(!includeKeys
        ? {
            // The current key belongs to the current URL; use the one stored for the backup's URL.
            apiKey: getStoredApiKey(prev.ai.apiKeysByBaseUrl, settings.ai.baseUrl),
            apiKeysByBaseUrl: prev.ai.apiKeysByBaseUrl,
          }
        : {}),
    },
    sampler: { ...settings.sampler },
    prompts: { ...settings.prompts },
    promptModels: { ...settings.promptModels },
    toolbar: normalizeToolbarConfig(settings.toolbar),
    agentModel: settings.agentModel ?? undefined,
    showLuckyVortex: settings.ui.showLuckyVortex ?? true,
    editorFontSize: settings.ui.editorFontSize,
    markdownImageOpenLinks: settings.ui.markdownImageOpenLinks ?? true,
    defaultChatPanel: normalizeDefaultChatPanel(settings.ui.defaultChatPanel),
    requireAgentReview: settings.ui.requireAgentReview ?? false,
    personaAgent: settings.ui.personaAgent ?? DEFAULT_PERSONA_AGENT,
    agentKeepEdits: settings.ui.agentKeepEdits ?? DEFAULT_AGENT_KEEP_EDITS,
    agentSkillsEnabled: settings.ui.agentSkillsEnabled ?? DEFAULT_AGENT_SKILLS_ENABLED,
    agentSkills: settings.agentSkills
      ? settings.agentSkills.map((skill) => ({ ...skill }))
      : prev.agentSkills,
    creatorNotesRemoteWarning:
      settings.ui.creatorNotesRemoteWarning ?? DEFAULT_CREATOR_NOTES_REMOTE_WARNING,
    exportChecklist: settings.ui.exportChecklist ?? DEFAULT_EXPORT_CHECKLIST,
    roleplayHighlight: normalizeRoleplayHighlight(settings.ui.roleplayHighlight),
    macroHighlight: normalizeMacroHighlight(settings.ui.macroHighlight),
    macroAutoConvert: settings.ui.macroAutoConvert ?? DEFAULT_MACRO_AUTO_CONVERT,
    spellcheckEnabled: spellcheck.enabled,
    spellcheckLanguage: spellcheck.language,
    spellcheckIgnoredWords: [...spellcheck.ignoredWords],
    spellcheckCustomWords: [...spellcheck.customWords],
    sectionOrder: [...settings.sectionOrder],
    hiddenSections: [...settings.hiddenSections],
    contextSectionIds: [...settings.contextSectionIds],
    studioFavorites: settings.studioFavorites.map((f) => ({ ...f })),
    chat: settings.chat
      ? {
          ...normalizeChatSettings(settings.chat),
          persona: prev.chat.persona,
          personaLibrary: prev.chat.personaLibrary,
        }
      : prev.chat,
    studio: {
      enabledFields: { ...settings.studio.enabledFields },
      prompts: { ...settings.studio.prompts },
      tags: {
        hideNsfw: settings.studio.tags.hideNsfw,
        hiddenCategories: [...settings.studio.tags.hiddenCategories],
        customTags: { ...settings.studio.tags.customTags },
      },
    },
  };
}
