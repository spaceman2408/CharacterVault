import type {
  AIConfig,
  CharacterBook,
  CharacterSection,
  CustomContextMeta,
  LorebookEntry,
  PromptModelMap,
  PromptSettings,
  RoleplayHighlightSettings,
  SamplerSettings,
  SpellcheckSettings,
} from '../../../db/characterTypes';
import type { EditorEntry } from '../../../utils/editorEntry';

export interface LorebookCustomContextControls {
  ownerId: string;
  meta: CustomContextMeta;
  onSetEnabled: (enabled: boolean) => Promise<void>;
  onSave: (input: { content: string; enabled: boolean }) => Promise<void>;
  onClear: () => Promise<void>;
}

export interface LorebookEditorProps {
  lorebook: CharacterBook | undefined;
  onChange: (lorebook: CharacterBook) => void;
  onDelete?: () => void;
  setSelectedText: (text: string) => void;
  contextSectionIds: CharacterSection[];
  aiConfig: AIConfig;
  samplerSettings: SamplerSettings;
  promptSettings: PromptSettings;
  promptModels?: PromptModelMap;
  getContextContent: (sectionIds: CharacterSection[]) => string[] | Promise<string[]>;
  activeSection: string;
  fontSize?: number;
  onFontSizeChange?: (size: number) => void;
  characterName?: string;
  spellcheck?: SpellcheckSettings;
  markdownImageOpenLinks?: boolean;
  roleplayHighlight?: RoleplayHighlightSettings;
  /** Standalone vault books only — not used for character-embedded lorebooks */
  customContext?: LorebookCustomContextControls;
  /** Character workspace only — compact attach control in the entry header */
  attachment?: LorebookAttachmentControls;
  /** Select this entry id when nonce changes (Agent tool-line navigation). */
  focusEntry?: { id: number; nonce: number } | null;
  /** The entry to start on; read once. */
  initialEntry?: EditorEntry;
  onEntryViewed?: (entry: EditorEntry) => void;
}

export interface LorebookAttachmentControls {
  characterId: string;
  embeddedBook: CharacterBook | undefined;
  characterName?: string;
  onCopyIntoEmbedded: (book: CharacterBook, mode: 'replace' | 'merge') => void;
}

export interface LorebookEntryListItemProps {
  entry: LorebookEntry;
  index: number;
  tokenCount: number;
  isSelected: boolean;
  isContextEnabled: boolean;
  /** Handlers take the entry id so the parent can pass stable functions and memo holds. */
  onSelect: (entryId: number) => void;
  onDelete: (entryId: number) => void;
  onDuplicate: (entryId: number) => void;
  onToggleContext: (entryId: number) => void;
  selectMode?: boolean;
  isChecked?: boolean;
  onToggleCheck?: (entryId: number) => void;
}

export interface LorebookEntryDetailProps {
  entry: LorebookEntry;
  /** All book entries (parent draft); open entry is merged with live draft for recursion stats. */
  allEntries: LorebookEntry[];
  onPersistUpdate: (entry: LorebookEntry) => void;
  onOpenRecursionMap: () => void; // opens map on ego tab
  aiConfig: AIConfig;
  samplerSettings: SamplerSettings;
  promptSettings: PromptSettings;
  promptModels?: PromptModelMap;
  getContextContent: (sectionIds: CharacterSection[]) => string[] | Promise<string[]>;
  contextSectionIds: CharacterSection[];
  setSelectedText: (text: string) => void;
  fontSize?: number;
  onFontSizeChange?: (size: number) => void;
  spellcheck?: SpellcheckSettings;
  markdownImageOpenLinks?: boolean;
  roleplayHighlight?: RoleplayHighlightSettings;
  isOptionsOpen: boolean;
  onOptionsOpenChange: (open: boolean) => void;
  /** Options scroll offset, kept while switching entries with Options open. */
  optionsScrollTopRef: { current: number };
}

export type ContextUsageStatus = 'good' | 'warning' | 'danger';

export interface ContextUsageSummary {
  included: number;
  tokens: number;
  limit: number;
  percentage: number;
  status: ContextUsageStatus;
}
