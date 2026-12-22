/**
 * @fileoverview Shared types for the modular settings panel.
 * @module components/settings/types
 */

import type { LucideIcon } from 'lucide-react';
import type {
  AgentSkill,
  PersonaAgentSettings,
  AIConfig,
  AIModelInfo,
  ChatSettings,
  CustomBaseUrlPreset,
  SamplerSettings,
  PromptSettings,
  PromptModelBinding,
  PromptModelMap,
  CharacterSection,
  DefaultChatPanel,
  MacroHighlightSettings,
  RoleplayHighlightSettings,
  StudioSettings,
  ToolbarConfig,
} from '../../db/characterTypes';
import type { ModelProvider } from '../../services/providers';
import type { StudioFavoriteRef } from '../../services/SettingsBackupService';

export type SettingsTabId = 'ai' | 'prompts' | 'chat' | 'agent' | 'editor' | 'appearance' | 'studio' | 'sections' | 'backup';

export interface ToastNotification {
  id: string;
  type: 'success' | 'error' | 'warning';
  message: string;
}

/** Draft state edited in the panel; autosaved by `useSettingsDraft`. */
export interface SettingsDraft {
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
  agentKeepEdits: boolean;
  agentSkillsEnabled: boolean;
  personaAgent: PersonaAgentSettings;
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

export interface CharacterSettingsPanelProps {
  isOpen: boolean;
  onClose: () => void;
  reloadSettings?: () => Promise<void>;
  initialTab?: SettingsTabId;
  initialGroup?: string;
  /** The open chat's character, whose card note the Chat section can edit. */
  chatCharacterId?: string;
}

/** Shared helpers (model fetch, OAuth, clear). AI tab uses most; Prompts uses catalog. */
export interface SettingsPanelHelpers {
  selectedBaseUrlPreset: string;
  isFetchingModels: boolean;
  isFetchingModelsForCurrentUrl: boolean;
  /** Last model-fetch error for the current base URL; cleared by a successful fetch. */
  modelFetchErrorForCurrentUrl: string | null;
  modelProviders: ModelProvider[];
  isFetchingProviders: boolean;
  supportsProviderSelection: boolean;
  isSigningIn: boolean;
  showClearConfirm: boolean;
  setShowClearConfirm: (show: boolean) => void;
  isClearing: boolean;
  fetchModels: (options?: { subscriptionOnly?: boolean }) => Promise<void>;
  /** Cached model lists keyed by normalized base URL (Prompts tab routing). */
  modelsByBaseUrl: Record<string, AIModelInfo[]>;
  /** Apply list-only filters (OpenRouter free models only, ZDR only) for display. */
  filterModelsForUrl: (baseUrl: string, models: AIModelInfo[]) => AIModelInfo[];
  isFetchingModelsForUrl: (baseUrl: string) => boolean;
  modelFetchErrorForUrl: (baseUrl: string) => string | null;
  fetchModelsForUrl: (baseUrl: string) => Promise<void>;
  handleBaseUrlChange: (baseUrl: string, loadStoredProfile: boolean) => void;
  handleCustomUrlChange: (baseUrl: string) => void;
  handleApiKeyChange: (apiKey: string) => void;
  handleModelChange: (modelId: string) => void;
  handleProviderChange: (providerId: string) => void;
  /** Switches to a built-in preset and keeps it selected even if its model matches a saved one. */
  selectBuiltinPreset: (presetId: string) => void;
  /** Switches to the preset's URL, then its model when it pins one. */
  selectSavedPreset: (preset: CustomBaseUrlPreset) => void;
  /** Saves the current base URL and model under `label` (draft only). */
  saveCustomPreset: (label: string) => void;
  removeCustomPreset: (preset: CustomBaseUrlPreset) => void;
  handleClearAISettings: () => Promise<void>;
  startSignIn: () => void;
  /** Opens another settings section. */
  openSection: (id: SettingsTabId) => void;
  chatCharacterId?: string;
  openPersonaVault: () => Promise<void>;
}

export interface SettingsTabProps {
  draft: SettingsDraft;
  setDraft: React.Dispatch<React.SetStateAction<SettingsDraft>>;
  helpers?: SettingsPanelHelpers;
  addToast?: AddToast;
}

export interface SettingsGroupLink {
  id: string;
  label: string;
}

export interface SettingsTabModule {
  id: SettingsTabId;
  label: string;
  icon: LucideIcon;
  /** Optional visibility gate (default: always visible). */
  isVisible?: (ctx: { source?: 'workspace' | 'studio' }) => boolean;
  /** Groups listed under the open section in the sidebar; `id` must match an element id in the tab. */
  groups?: SettingsGroupLink[] | ((draft: SettingsDraft) => SettingsGroupLink[]);
  /** One-line state shown under the section in the mobile list. */
  summary?: (draft: SettingsDraft) => string;
  Component: React.ComponentType<SettingsTabProps>;
}

export type AddToast = (type: ToastNotification['type'], message: string) => void;
