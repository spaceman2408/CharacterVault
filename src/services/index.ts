/**
 * @fileoverview Barrel export for services layer.
 * @module @services
 */

export {
  AIService,
  AIError,
  createAIService,
  estimateTokens,
  estimateCharacterCardTokens,
  formatTokenEstimate,
  truncateTextToTokenLimit,
  fitContextChunks,
  BYTES_PER_TOKEN,
  type AIErrorType,
  type CharacterTokenEstimate,
  type ChatMessage,
  type ChatCompletionRequestBody,
  type AIRequestPreview,
} from './AIService';
export {
  ReasoningFormat,
  ReasoningParser,
  detectReasoningFormat,
  extractMessageReasoning,
  STRUCTURED_FIELD_EXTRACTORS,
  THINK_TAG_PAIRS,
  FORMAT_HINT_RULES,
  type ReasoningParseResult,
} from './ReasoningParser';

// Provider adapters
export {
  resolveProvider,
  NanoGPTProvider,
  OpenAICompatProvider,
  OpenRouterProvider,
  SyntheticProvider,
  type IProviderAdapter,
  type ModelProvider,
  type ModelProviderInfo,
  type ExtendedAIModelInfo,
  type FetchModelsOptions,
  type OpenRouterKeyInfo,
  type SyntheticQuotas,
  type SyntheticQuotaWindow,
  type SyntheticRollingFiveHourLimit,
  type SyntheticSubscriptionQuota,
  type SyntheticWeeklyTokenLimit,
} from './providers';

// CharacterVault services
export {
  CharacterSettingsService,
  characterSettingsService,
  persistableAIConfig,
} from './CharacterSettingsService';
export { CharacterImportService, characterImportService } from './CharacterImportService';
export {
  CharacterExportService,
  characterExportService,
  FULL_BACKUP_KIND,
  FULL_BACKUP_VERSION,
  type FullBackupManifest,
} from './CharacterExportService';
export {
  VaultRestoreService,
  vaultRestoreService,
  type LoadedRestore,
  type RestorePreview,
  type RestoreResult,
} from './VaultRestoreService';
export {
  SETTINGS_BACKUP_KIND,
  SETTINGS_BACKUP_VERSION,
  applyBackupToDraft,
  buildBackupFilename,
  buildSettingsBackup,
  downloadSettingsBackup,
  normalizeBackupData,
  parseSettingsBackup,
  withoutPersonas,
  type BackupDraftTarget,
  type SettingsBackupData,
  type SettingsBackupFile,
  type SettingsOnlyBackupFile,
  type StudioFavoriteRef,
} from './SettingsBackupService';
export {
  CharacterSnapshotService,
  characterSnapshotService,
  type CharacterHashes,
  type SnapshotRestoreAction,
} from './CharacterSnapshotService';
export {
  CustomContextService,
  customContextService,
  CUSTOM_CONTEXT_HEADER,
  formatCustomContextChunk,
  estimateCustomContextTokensFromCharLength,
  type CustomContextOwner,
} from './CustomContextService';
export {
  ChatHistoryService,
  chatHistoryService,
  CHAT_UI_PAGE_SIZE,
  CHAT_UI_OLDER_PAGE_SIZE,
  CHAT_UI_MAX_WINDOW,
  CHAT_UI_HARD_WINDOW,
  CHAT_DISK_MAX_PER_THREAD,
  clipChatHistoryWindow,
  chatThreadKey,
  type ChatThreadRef,
  type ChatPage,
} from './ChatHistoryService';
export {
  storedToChatMessage,
  storedToAgentThread,
  chatMessageToStored,
  pruneSeqById,
} from './chatHistoryMap';
export {
  BUILTIN_TOOLBAR_BUTTONS,
  TOOLBAR_ICON_PALETTE,
  createCustomOpId,
  isBuiltinOperation,
  moveToolbarOp,
  prunePromptModelsForToolbar,
  removeToolbarOps,
  resolvePromptTemplate,
  resolveToolbarButtons,
  toolbarButtonLabel,
  validateCustomOp,
  validateToolbarConfig,
  type ToolbarButtonDef,
} from './toolbarConfig';
export {
  openHistoryAfterFlush,
  shouldComputePayloadHash,
  loadSnapshotDiff,
  type OpenHistoryAfterFlushOptions,
  type SnapshotDiffLoader,
} from './historyLifecycle';

// Lorebook format converter
export {
  detectLorebookFormat,
  importLorebook,
  exportLorebook,
  convertSTLorebook,
  convertToSTLorebook,
  type STLorebookEntry,
  type STLorebookExport,
} from './LorebookConverter';

export { LorebookService, lorebookService } from './LorebookService';
export {
  LorebookSnapshotService,
  lorebookSnapshotService,
  buildLorebookSnapshotPayload,
  computeLorebookPayloadHash,
} from './LorebookSnapshotService';
export {
  LorebookAttachmentService,
  lorebookAttachmentService,
  type ResolvedLorebookAttachment,
} from './LorebookAttachmentService';
