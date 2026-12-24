/**
 * @fileoverview Types and context for the character editor.
 * @module context/characterEditorContextTypes
 */

import { createContext } from 'react';
import type {
  Character,
  CharacterSection,
  CharacterSnapshot,
  SnapshotMetadata,
  SnapshotDiffEntry,
  CustomContextMeta,
  AgentSkill,
} from '../db/characterTypes';
import type {
  SamplerSettings,
  AIConfig,
  PromptSettings,
  PromptModelBinding,
  PromptModelMap,
  SectionMeta,
  SpellcheckSettings,
  DefaultChatPanel,
  MacroHighlightSettings,
  RoleplayHighlightSettings,
  ToolbarConfig,
  AIOperation as ToolbarAIOperation,
} from '../db/characterTypes';

/**
 * Save status types
 */
export type SaveStatus = 'saved' | 'saving' | 'unsaved' | 'error';

/**
 * AI operation types - toolbar ops (builtins + user-created `custom:<id>` ops)
 * plus the legacy character-creation `ask` op.
 */
export type AIOperation = ToolbarAIOperation | 'ask';

/**
 * Context section for AI context (character spec fields)
 */
export interface ContextSection {
  id: CharacterSection;
  label: string;
  content: string;
}

export type ManualSnapshotResult = 'created' | 'skipped';

/**
 * Character editor context value interface
 */
export interface CharacterEditorContextValue {
  /** Current character being edited */
  currentCharacter: Character | null;
  /** Currently active section */
  activeSection: CharacterSection;
  /** Whether the current character has unsaved changes */
  isDirty: boolean;
  /** Current save status */
  saveStatus: SaveStatus;
  /** Editor font size in pixels */
  fontSize: number;
  
  /** Currently selected text in editor */
  selectedText: string;
  /** User-selected section IDs included in AI context (persisted, not tied to active tab) */
  contextSectionIds: CharacterSection[];
  /**
   * Lightweight custom-context metadata for the open character (no body text).
   * Full content is loaded from IndexedDB only when editing or building AI requests.
   */
  customContextMeta: CustomContextMeta;
  /** AI configuration */
  aiConfig: AIConfig;
  /** Sampler settings */
  samplerSettings: SamplerSettings;
  /** Prompt settings */
  promptSettings: PromptSettings;
  /** Per-operation model routing for toolbar AI prompts */
  promptModels: PromptModelMap;
  /** Toolbar button layout + user-created ops */
  toolbarConfig: ToolbarConfig;
  /** Per-agent endpoint + model override. Missing uses global AIConfig */
  agentModel: PromptModelBinding | undefined;
  /** AI config with the agent model binding applied */
  agentAiConfig: AIConfig;
  /** Whether the history modal is open */
  isHistoryOpen: boolean;
  /** Persisted snapshot metadata for the current character (lightweight, no payloads) */
  snapshotMetadata: SnapshotMetadata[];
  /** Snapshot loading state */
  isSnapshotsLoading: boolean;
  
  /** Custom section tab order (full list including hidden) */
  sectionOrder: CharacterSection[];
  /** Sections hidden from the tab strip */
  hiddenSections: CharacterSection[];
  /** Computed: visible sections in display order (SectionMeta objects) */
  visibleSections: SectionMeta[];

  /** Spellcheck settings */
  spellcheck: SpellcheckSettings;
  /** When true, clicking Markdown image syntax can open the URL (with a warning). */
  markdownImageOpenLinks: boolean;
  /** Studio default for Ask AI: Orion or Agent. Header toggle still works. */
  defaultChatPanel: DefaultChatPanel;
  /** Studio gate: review Agent edits before they are applied. */
  requireAgentReview: boolean;
  /** Agent: send earlier runs' exact edits with each new message. */
  agentKeepEdits: boolean;
  /** Agent skills from Settings (defaults when never edited). */
  agentSkills: readonly AgentSkill[];
  /** Warn when the Creator Notes preview loads remote resources. */
  creatorNotesRemoteWarning: boolean;
  /** Prose color coding for "dialogue", narration, and *actions*. */
  roleplayHighlight: RoleplayHighlightSettings;
  /** `{{char}}` / `{{user}}` colors. Blank entries follow the theme. */
  macroHighlight: MacroHighlightSettings;
  /** Update a spellcheck field (e.g. enabled, language) */
  updateSpellcheck: (updates: Partial<SpellcheckSettings>) => void;
  /** Add a word to the user's ignore list */
  addIgnoredWord: (word: string) => Promise<void>;
  /** Add a word to the user's personal dictionary */
  addCustomWord: (word: string) => Promise<void>;
  
  /** Set the active section */
  setActiveSection: (section: CharacterSection) => void;
  /** Update the current character */
  /** `shownAt` is the `updatedAt` of the card the edit was built from, when that isn't the one on screen. */
  updateCharacter: (input: Partial<Character>, shownAt?: string) => Promise<Character>;
  /** Update a specific spec field */
  updateSpecField: (field: keyof Character['data']['spec'], value: string | string[]) => Promise<Character>;
  /** Commit queued debounced character/spec saves and return the latest card */
  flushPendingSaves: () => Promise<Character | null>;
  /** Greeting index last shown for a character while the workspace is open; 0 when none. */
  getLastGreetingIndex: (characterId: string) => number;
  rememberGreetingIndex: (characterId: string, index: number) => void;
  /** Whether the Creator Notes preview was docked for a character while the workspace is open. */
  isCreatorNotesDocked: (characterId: string) => boolean;
  rememberCreatorNotesDocked: (characterId: string, docked: boolean) => void;

  /** Set font size */
  setFontSize: (size: number) => void;
  
  /** Set selected text */
  setSelectedText: (text: string) => void;
  /** Set context section IDs */
  setContextSectionIds: (ids: CharacterSection[] | ((prev: CharacterSection[]) => CharacterSection[])) => void;
  /** Add a context section */
  addContextSection: (sectionId: CharacterSection) => void;
  /** Remove a context section */
  removeContextSection: (sectionId: CharacterSection) => void;
  /** Enable/disable custom context for the open character (persists meta only) */
  setCustomContextEnabled: (enabled: boolean) => Promise<void>;
  /** Save custom context body + enabled flag; updates meta and drops body from memory */
  saveCustomContext: (input: { content: string; enabled: boolean }) => Promise<void>;
  /** Clear custom context for the open character */
  clearCustomContext: () => Promise<void>;
  /** Update AI configuration */
  updateAIConfig: (config: Partial<AIConfig>) => void;
  /** Update sampler settings */
  updateSamplerSettings: (settings: Partial<SamplerSettings>) => void;
  /** Update prompt settings */
  updatePromptSettings: (settings: Partial<PromptSettings>) => void;
  /** Replace per-operation model routing map */
  updatePromptModels: (promptModels: PromptModelMap) => void;
  /** Toggle history modal */
  setIsHistoryOpen: (open: boolean) => void;
  /** Flush pending saves then open the history modal */
  openHistory: () => Promise<boolean>;
  /** True while openHistory is flushing */
  isOpeningHistory: boolean;
  /** Create a manual snapshot */
  createManualSnapshot: () => Promise<ManualSnapshotResult>;
  /** Refresh snapshots for current character */
  refreshSnapshots: () => Promise<void>;
  /** Delete a snapshot if allowed */
  deleteSnapshot: (snapshotId: string) => Promise<void>;
  /** Restore a snapshot */
  restoreSnapshot: (snapshotId: string, scope: 'whole' | 'section', targetSection?: CharacterSection) => Promise<void>;
  /** Overwrite the baseline ('open') snapshot in place with the current draft */
  updateBaselineSnapshot: (snapshotId: string) => Promise<void>;
  /**
   * Load snapshot payload once and compute diff entries (lazy payload load).
   * Prefer this over separate load + diff calls to avoid double fetch.
   */
  getSnapshotDiff: (snapshotId: string) => Promise<{
    snapshot: CharacterSnapshot | null;
    entries: SnapshotDiffEntry[];
  }>;
  /** Handle AI operation result */
  handleAIOperation: (result: string, operation: AIOperation, originalSelectedText?: string) => void;
  /** Get section context content for AI (sync; no custom context body) */
  getContextContent: (sectionIds: CharacterSection[]) => string[];
  /**
   * Resolve full AI context: section chunks + enabled custom context (loaded from IDB).
   * Custom body is not retained after the promise resolves.
   */
  resolveContextForAI: (sectionIds: CharacterSection[]) => Promise<string[]>;
  /** Reload settings from database */
  reloadSettings: () => Promise<void>;
  /** Update section layout (order + hidden) in local state */
  updateSectionLayout: (updates: { sectionOrder?: CharacterSection[]; hiddenSections?: CharacterSection[] }) => void;
  /** Reset section layout to defaults in local state */
  resetSectionLayoutLocal: () => void;
}

/**
 * Character editor context
 */
export const CharacterEditorContext = createContext<CharacterEditorContextValue | null>(null);
