/**
 * @fileoverview Settings Service for managing AI and application settings for CharacterVault.
 * @module @services/CharacterSettingsService
 */

import type { CharacterVaultSettings } from '../db/characterTypes';
import type {
  AIConfig,
  SamplerSettings,
  PromptSettings,
  PromptModelBinding,
  PromptModelMap,
  MacroHighlightSettings,
  RoleplayHighlightSettings,
  SpellcheckSettings,
  StudioSettings,
  ChatSettings,
  PersonaLibrary,
  ToolbarConfig,
} from '../db/characterTypes';
import { DEFAULT_SETTINGS } from '../db/characterTypes';
import {
  DEFAULT_CHARACTER_VAULT_SETTINGS,
  DEFAULT_MARKDOWN_IMAGE_OPEN_LINKS,
  DEFAULT_SECTION_ORDER,
  DEFAULT_SPELLCHECK_SETTINGS,
  DEFAULT_STUDIO_SETTINGS,
  normalizeMacroHighlight,
  normalizeRoleplayHighlight,
  normalizeStudioSettings,
  normalizeToolbarConfig,
} from '../db/characterTypes';
import { characterDb } from '../db/CharacterDatabase';
import type { CharacterSection } from '../db/characterTypes';
import { normalizeModelBinding, normalizePromptModelMap } from './resolveOperationConfig';
import { normalizeChatSettings } from './chat/chatPresets';

/** Drop ephemeral UI-only fields so model catalogs never land in IndexedDB. */
export function persistableAIConfig(aiConfig: AIConfig): AIConfig {
  return {
    ...DEFAULT_SETTINGS.ai,
    ...aiConfig,
    availableModels: [],
  };
}

/**
 * Settings Service class for managing application settings in CharacterVault
 */
export class CharacterSettingsService {
  /**
   * Get all settings
   */
  async getSettings(options?: { includePortraits: boolean }): Promise<CharacterVaultSettings> {
    const settings = await characterDb.getSettings();

    if (!settings) {
      // Create default settings if none exist
      const defaultSettings: CharacterVaultSettings = {
        id: 'app-settings',
        ui: {
          ...DEFAULT_CHARACTER_VAULT_SETTINGS.ui,
        },
        version: 1,
      };
      await characterDb.settings.add(defaultSettings);
      return defaultSettings;
    }

    // Backfill spellcheck defaults for existing users
    if (!settings.ui?.spellcheck) {
      settings.ui.spellcheck = { ...DEFAULT_SPELLCHECK_SETTINGS };
      await characterDb.settings.put(settings);
    }

    // Backfill Markdown image open-link control default
    if (settings.ui?.markdownImageOpenLinks === undefined) {
      settings.ui.markdownImageOpenLinks = DEFAULT_MARKDOWN_IMAGE_OPEN_LINKS;
      await characterDb.settings.put(settings);
    }

    const library = settings.chat?.personaLibrary;
    if (options?.includePortraits && library) {
      const portraits = await characterDb.personaPortraits.bulkGet(library.items.map(item => item.id));
      library.items.forEach((item, index) => {
        if (portraits[index]) item.avatar = portraits[index];
      });
    }
    return settings;
  }

  /** Whether Markdown image links open on click in editors. */
  async getMarkdownImageOpenLinks(): Promise<boolean> {
    const settings = await this.getSettings();
    return settings.ui.markdownImageOpenLinks ?? DEFAULT_MARKDOWN_IMAGE_OPEN_LINKS;
  }

  /** Persist the Markdown image click-to-open Studio preference. */
  async saveMarkdownImageOpenLinks(enabled: boolean): Promise<void> {
    const settings = await this.getSettings();
    await characterDb.settings.put({
      ...settings,
      ui: {
        ...settings.ui,
        markdownImageOpenLinks: enabled,
      },
    });
  }

  async saveEditorFontSize(size: number): Promise<void> {
    const settings = await this.getSettings();
    await characterDb.settings.put({
      ...settings,
      ui: {
        ...settings.ui,
        editorFontSize: size,
      },
    });
  }

  /** Roleplay prose colors, merged with defaults so all fields exist. */
  async getRoleplayHighlight(): Promise<RoleplayHighlightSettings> {
    const settings = await this.getSettings();
    return normalizeRoleplayHighlight(settings.ui.roleplayHighlight);
  }

  /** Persist roleplay prose colors (merging with existing values). */
  async saveRoleplayHighlight(updates: Partial<RoleplayHighlightSettings>): Promise<void> {
    const settings = await this.getSettings();
    const current = normalizeRoleplayHighlight(settings.ui.roleplayHighlight);
    await characterDb.settings.put({
      ...settings,
      ui: {
        ...settings.ui,
        roleplayHighlight: normalizeRoleplayHighlight({ ...current, ...updates }),
      },
    });
  }

  /** Name-macro colors, merged with defaults so all fields exist. */
  async getMacroHighlight(): Promise<MacroHighlightSettings> {
    const settings = await this.getSettings();
    return normalizeMacroHighlight(settings.ui.macroHighlight);
  }

  /** Persist name-macro colors (merging with existing values). */
  async saveMacroHighlight(updates: Partial<MacroHighlightSettings>): Promise<void> {
    const settings = await this.getSettings();
    const current = normalizeMacroHighlight(settings.ui.macroHighlight);
    await characterDb.settings.put({
      ...settings,
      ui: {
        ...settings.ui,
        macroHighlight: normalizeMacroHighlight({ ...current, ...updates }),
      },
    });
  }

  /**
    * Get spellcheck settings, merging with defaults so all fields exist.
    */
  async getSpellcheckSettings(): Promise<SpellcheckSettings> {
    const settings = await this.getSettings();
    return {
      ...DEFAULT_SPELLCHECK_SETTINGS,
      ...(settings.ui.spellcheck ?? {}),
    };
  }

  /**
   * Persist spellcheck settings (merging with existing values).
   */
  async saveSpellcheckSettings(updates: Partial<SpellcheckSettings>): Promise<void> {
    const settings = await this.getSettings();
    const current = settings.ui.spellcheck ?? { ...DEFAULT_SPELLCHECK_SETTINGS };
    const next: SpellcheckSettings = {
      ...DEFAULT_SPELLCHECK_SETTINGS,
      ...current,
      ...updates,
      ignoredWords: updates.ignoredWords ?? current.ignoredWords ?? [],
      customWords: updates.customWords ?? current.customWords ?? [],
    };
    await characterDb.settings.put({
      ...settings,
      ui: {
        ...settings.ui,
        spellcheck: next,
      },
    });
  }

  /**
   * Add a word to the user's ignore list (lowercased, deduped).
   */
  async addIgnoredWord(word: string): Promise<void> {
    const trimmed = word.trim().toLowerCase();
    if (!trimmed) return;
    const current = await this.getSpellcheckSettings();
    if (current.ignoredWords.includes(trimmed)) return;
    await this.saveSpellcheckSettings({
      ignoredWords: [...current.ignoredWords, trimmed],
    });
  }

  /**
   * Add a word to the personal dictionary (lowercased, deduped).
   */
  async addCustomWord(word: string): Promise<void> {
    const trimmed = word.trim().toLowerCase();
    if (!trimmed) return;
    const current = await this.getSpellcheckSettings();
    if (current.customWords.includes(trimmed)) return;
    await this.saveSpellcheckSettings({
      customWords: [...current.customWords, trimmed],
    });
  }

  /**
   * Save all settings
   */
  async saveSettings(settings: CharacterVaultSettings, portraits?: PersonaLibrary | 'replace'): Promise<void> {
    const chat = settings.chat;
    if (!chat?.personaLibrary || portraits === undefined) {
      await characterDb.settings.put(settings);
      return;
    }
    const library = chat.personaLibrary;
    const old = new Map(portraits === 'replace' ? [] : portraits.items.map(item => [item.id, item.avatar]));
    const changed = library.items.filter(item => item.avatar && item.avatar !== old.get(item.id));
    const retained = new Set(library.items.filter(item => item.avatar).map(item => item.id));
    const items = library.items.map(item => {
      const entry = { ...item };
      delete entry.avatar;
      return entry;
    });
    // Keep full portraits out of the settings row read by every AI operation.
    const table = characterDb.personaPortraits;
    const thumbnails = characterDb.personaThumbnails;
    const replaced = new Set(changed.map(item => item.id));
    await characterDb.transaction('rw', [table, thumbnails, characterDb.settings], async () => {
      const removed = (await table.toCollection().primaryKeys()).filter(id => !retained.has(id));
      if (removed.length) await table.bulkDelete(removed);
      const stale = (await thumbnails.toCollection().primaryKeys()).filter(id => !retained.has(id) || replaced.has(id));
      if (stale.length) await thumbnails.bulkDelete(stale);
      if (changed.length) await table.bulkPut(changed.map(item => item.avatar!), changed.map(item => item.id));
      await characterDb.settings.put({
        ...settings,
        chat: { ...chat, personaLibrary: { ...library, items } },
      });
    });
  }

  /**
   * Get AI configuration
   */
  async getAISettings(): Promise<AIConfig> {
    const settings = await this.getSettings();
    return persistableAIConfig(settings.ai ?? DEFAULT_SETTINGS.ai);
  }

  /**
   * Save AI configuration
   */
  async saveAISettings(aiConfig: AIConfig): Promise<void> {
    const settings = await this.getSettings();
    
    const updatedSettings: CharacterVaultSettings = {
      ...settings,
      ai: persistableAIConfig(aiConfig),
    };
    
    await characterDb.settings.put(updatedSettings);
  }

  /**
   * Get current sampler settings
   */
  async getSamplerSettings(): Promise<SamplerSettings> {
    const settings = await this.getSettings();
    // Merge with defaults to ensure all properties exist
    return {
      ...DEFAULT_SETTINGS.sampler,
      ...settings.sampler,
    };
  }

  /**
   * Save sampler settings
   */
  async saveSamplerSettings(sampler: SamplerSettings): Promise<void> {
    const settings = await this.getSettings();
    
    const updatedSettings: CharacterVaultSettings = {
      ...settings,
      sampler: {
        ...DEFAULT_SETTINGS.sampler,
        ...sampler,
      },
    };
    
    await characterDb.settings.put(updatedSettings);
  }

  /**
   * Get context panel section IDs (for AI context)
   */
  async getContextSectionIds(): Promise<CharacterSection[]> {
    const settings = await this.getSettings();
    return settings.contextSectionIds || [];
  }

  /**
   * Save context panel section IDs
   */
  async saveContextSectionIds(sectionIds: CharacterSection[]): Promise<void> {
    const settings = await this.getSettings();
    
    const updatedSettings: CharacterVaultSettings = {
      ...settings,
      contextSectionIds: sectionIds,
    };
    
    await characterDb.settings.put(updatedSettings);
  }

  /**
   * Add a section to the context panel
   */
  async addContextSection(sectionId: CharacterSection): Promise<void> {
    const settings = await this.getSettings();
    const currentIds = settings.contextSectionIds || [];
    
    if (!currentIds.includes(sectionId)) {
      const updatedSettings: CharacterVaultSettings = {
        ...settings,
        contextSectionIds: [...currentIds, sectionId],
      };
      
      await characterDb.settings.put(updatedSettings);
    }
  }

  /**
   * Remove a section from the context panel
   */
  async removeContextSection(sectionId: CharacterSection): Promise<void> {
    const settings = await this.getSettings();
    const currentIds = settings.contextSectionIds || [];
    
    const updatedSettings: CharacterVaultSettings = {
      ...settings,
      contextSectionIds: currentIds.filter(id => id !== sectionId),
    };
    
    await characterDb.settings.put(updatedSettings);
  }

  /**
   * Get AI prompt settings
   */
  async getPromptSettings(): Promise<PromptSettings> {
    const settings = await this.getSettings();
    // Merge with defaults to ensure all properties exist
    return {
      ...DEFAULT_SETTINGS.prompts,
      ...settings.prompts,
    };
  }

  /**
   * Get per-operation model routing map
   */
  async getPromptModels(): Promise<PromptModelMap> {
    const settings = await this.getSettings();
    return normalizePromptModelMap(settings.promptModels);
  }

  async getAgentModel(): Promise<PromptModelBinding | undefined> {
    const settings = await this.getSettings();
    return normalizeModelBinding(settings.agentModel);
  }

  async getChatSettings(includePortraits = true): Promise<ChatSettings> {
    const settings = await this.getSettings({ includePortraits });
    return normalizeChatSettings(settings.chat);
  }

  async saveChatSettings(chat: ChatSettings): Promise<void> {
    const settings = await this.getSettings();
    await this.saveSettings({
      ...settings,
      chat: normalizeChatSettings(chat),
    }, 'replace');
  }

  async setPersonaWarning(enabled: boolean): Promise<void> {
    const settings = await this.getSettings();
    await this.saveSettings({ ...settings, chat: { ...normalizeChatSettings(settings.chat), personaWarning: enabled } });
  }

  async getStudioSettings(): Promise<StudioSettings> {
    const settings = await this.getSettings();
    return normalizeStudioSettings(settings.studio ?? DEFAULT_STUDIO_SETTINGS);
  }

  async saveStudioSettings(studio: StudioSettings): Promise<void> {
    const settings = await this.getSettings();
    await characterDb.settings.put({
      ...settings,
      studio: normalizeStudioSettings(studio),
    });
  }

  /**
   * Save AI prompt settings
   */
  async savePromptSettings(prompts: PromptSettings): Promise<void> {
    const settings = await this.getSettings();
    
    const updatedSettings: CharacterVaultSettings = {
      ...settings,
      prompts: {
        ...DEFAULT_SETTINGS.prompts,
        ...prompts,
      },
    };
    
    await characterDb.settings.put(updatedSettings);
  }

  /**
   * Save per-operation model routing map
   */
  async savePromptModels(promptModels: PromptModelMap): Promise<void> {
    const settings = await this.getSettings();
    const updatedSettings: CharacterVaultSettings = {
      ...settings,
      promptModels: normalizePromptModelMap(promptModels),
    };
    await characterDb.settings.put(updatedSettings);
  }

  /**
   * Get toolbar button layout + user-created ops
   */
  async getToolbarConfig(): Promise<ToolbarConfig> {
    const settings = await this.getSettings();
    return normalizeToolbarConfig(settings.toolbar);
  }

  /**
   * Save toolbar button layout + user-created ops
   */
  async saveToolbarConfig(toolbar: ToolbarConfig): Promise<void> {
    const settings = await this.getSettings();
    const updatedSettings: CharacterVaultSettings = {
      ...settings,
      toolbar: normalizeToolbarConfig(toolbar),
    };
    await characterDb.settings.put(updatedSettings);
  }

  /**
   * Save all AI-related settings at once (avoids race conditions)
   */
  async saveAllAISettings(
    aiConfig: AIConfig,
    sampler: SamplerSettings,
    prompts: PromptSettings,
    promptModels?: PromptModelMap,
    agentModel?: PromptModelBinding | null,
    toolbar?: ToolbarConfig,
  ): Promise<void> {
    const settings = await this.getSettings();
    
    const updatedSettings: CharacterVaultSettings = {
      ...settings,
      ai: persistableAIConfig(aiConfig),
      sampler: {
        ...DEFAULT_SETTINGS.sampler,
        ...sampler,
      },
      prompts: {
        ...DEFAULT_SETTINGS.prompts,
        ...prompts,
      },
      promptModels:
        promptModels !== undefined
          ? normalizePromptModelMap(promptModels)
          : normalizePromptModelMap(settings.promptModels),
      agentModel:
        agentModel !== undefined
          ? normalizeModelBinding(agentModel)
          : normalizeModelBinding(settings.agentModel),
      toolbar:
        toolbar !== undefined
          ? normalizeToolbarConfig(toolbar)
          : normalizeToolbarConfig(settings.toolbar),
    };
    
    await characterDb.settings.put(updatedSettings);
  }

  /**
   * Apply a sampler preset by ID
   */
  async applySamplerPreset(presetId: string): Promise<void> {
    const presets = DEFAULT_SETTINGS.samplerPresets;
    const preset = presets.find(p => p.id === presetId);
    
    if (!preset) {
      throw new Error(`Preset with ID "${presetId}" not found`);
    }
    
    await this.saveSamplerSettings(preset.settings);
  }

  /**
   * Reset settings to defaults
   */
  async resetToDefaults(): Promise<CharacterVaultSettings> {
    const defaultSettings: CharacterVaultSettings = {
      ...DEFAULT_CHARACTER_VAULT_SETTINGS,
      id: 'app-settings',
      ai: DEFAULT_SETTINGS.ai,
      sampler: DEFAULT_SETTINGS.sampler,
      prompts: DEFAULT_SETTINGS.prompts,
      promptModels: {},
      toolbar: normalizeToolbarConfig(DEFAULT_SETTINGS.toolbar),
      contextSectionIds: [],
      studio: {
        enabledFields: { ...DEFAULT_STUDIO_SETTINGS.enabledFields },
        prompts: { ...DEFAULT_STUDIO_SETTINGS.prompts },
        tags: {
          hideNsfw: false,
          hiddenCategories: [],
          customTags: {},
        },
      },
    };
    
    await characterDb.settings.put(defaultSettings);
    return defaultSettings;
  }

  /**
   * Get section tab order. Falls back to DEFAULT_SECTION_ORDER if not set.
   * Any sections not in the saved list are appended at the end.
   */
  async getSectionOrder(): Promise<CharacterSection[]> {
    const settings = await this.getSettings();
    const saved = settings.sectionOrder;
    if (!saved) return [...DEFAULT_SECTION_ORDER];

    // Append any new sections not in the saved list
    const missing = DEFAULT_SECTION_ORDER.filter(id => !saved.includes(id));
    return [...saved, ...missing];
  }

  /**
   * Save custom section tab order.
   */
  async saveSectionOrder(sectionOrder: CharacterSection[]): Promise<void> {
    const settings = await this.getSettings();
    const updatedSettings: CharacterVaultSettings = {
      ...settings,
      sectionOrder,
    };
    await characterDb.settings.put(updatedSettings);
  }

  /**
   * Get hidden section IDs. Falls back to empty (all visible).
   */
  async getHiddenSections(): Promise<CharacterSection[]> {
    const settings = await this.getSettings();
    return settings.hiddenSections || [];
  }

  /**
   * Save hidden section IDs.
   */
  async saveHiddenSections(hiddenSections: CharacterSection[]): Promise<void> {
    const settings = await this.getSettings();
    const updatedSettings: CharacterVaultSettings = {
      ...settings,
      hiddenSections,
    };
    await characterDb.settings.put(updatedSettings);
  }

  /**
   * Reset section layout (order + hidden) to defaults.
   */
  async resetSectionLayout(): Promise<void> {
    const settings = await this.getSettings();
    const resetSettings: CharacterVaultSettings = { ...settings };
    delete resetSettings.sectionOrder;
    delete resetSettings.hiddenSections;
    await characterDb.settings.put(resetSettings);
  }

  /**
   * Clear only AI-related settings while preserving characters and other data.
   * This removes the API key and other sensitive AI configuration from storage.
   */
  async clearAISettings(): Promise<void> {
    const settings = await this.getSettings();
    
    const updatedSettings: CharacterVaultSettings = {
      ...settings,
      // Reset AI config to defaults (clears apiKey, baseUrl, modelId); saved preset names hold no secrets
      ai: {
        ...DEFAULT_SETTINGS.ai,
        customBaseUrlPresets: settings.ai?.customBaseUrlPresets ?? [],
      },
      // Keep sampler settings as they're not sensitive
      sampler: settings.sampler ?? DEFAULT_SETTINGS.sampler,
      // Keep prompts as they're not sensitive
      prompts: settings.prompts ?? DEFAULT_SETTINGS.prompts,
      // Keep prompt→model routing (not sensitive; keys live under ai)
      promptModels: normalizePromptModelMap(settings.promptModels),
      agentModel: normalizeModelBinding(settings.agentModel),
      // Keep toolbar layout (not sensitive)
      toolbar: normalizeToolbarConfig(settings.toolbar),
    };
    
    await characterDb.settings.put(updatedSettings);
  }
}

/**
 * Singleton instance of the character settings service
 */
export const characterSettingsService = new CharacterSettingsService();
