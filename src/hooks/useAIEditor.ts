/**
 * @fileoverview Shared hook for AI-powered CodeMirror editors.
 * Encapsulates all CodeMirror setup, AI toolbar integration, and AI operation handling.
 * @module @hooks/useAIEditor
 */

import React, { useRef, useEffect, useState, useCallback, useMemo } from 'react';
import { EditorView, keymap, ViewUpdate } from '@codemirror/view';
import { Compartment, EditorState, Prec, Transaction } from '@codemirror/state';
import type { Extension } from '@codemirror/state';
import { defaultKeymap, history, historyKeymap, insertTab, indentLess } from '@codemirror/commands';
import { indentUnit } from '@codemirror/language';
import type { CharacterSection } from '../db/characterTypes';
import type {
  SamplerSettings,
  AIConfig,
  PromptSettings,
  PromptModelMap,
  AIOperation,
  ToolbarConfig,
} from '../db/characterTypes';
import { normalizeToolbarConfig } from '../db/characterTypes';
import { CharacterEditorContext } from '../context/characterEditorContextTypes';
import { resolveConfigForOperation } from '../services/resolveOperationConfig';
import { aiToolbarPanel, getPanelUpdateFunction } from '../editor/extensions/aiToolbarPanel';
import type { ToolbarActionConfig } from '../editor/extensions/aiToolbarPanel';
import {
  aiGhostPreview,
  setAIGhostPreview,
  updateAIGhostPreview,
  clearAIGhostPreview,
} from '../editor/extensions/aiGhostPreview';
import { normalizeHtmlEntitiesInView } from '../editor/extensions/normalizeHtmlEntities';
import { searchPanelOpen, toolbarSearch, toolbarSearchTheme } from '../editor/extensions/toolbarSearch';
import { themeSync } from '../editor/extensions/themeSync';
import { fontSizeExtension, setFontSize, editorFontSizeField, DEFAULT_FONT_SIZE } from '../editor/extensions/fontSizeControl';
import { characterMacroHelper } from '../editor/extensions/characterMacroHelper';
import { editorBasics } from '../editor/extensions/editorBasics';
import { createEditorState, saveEditorState } from '../editor/savedEditorStates';
import { externalSyncSpec } from '../editor/externalSync';
import { macroHighlight } from '../editor/extensions/macroHighlight';
import {
  applyRoleplayHighlightColors,
  roleplayHighlight as roleplayHighlightExtension,
  setRoleplayHighlightEnabled,
} from '../editor/extensions/roleplayHighlight';
import {
  markdownImageLinks,
  setMarkdownImageOpenLinks,
} from '../editor/extensions/markdownImageLinks';
import { spellcheckExtension, setSpellcheckSettings } from '../editor/extensions/spellcheck';
import type { RoleplayHighlightSettings, SpellcheckSettings } from '../db/characterTypes';
import {
  DEFAULT_SPELLCHECK_SETTINGS,
  DEFAULT_MARKDOWN_IMAGE_OPEN_LINKS,
  DEFAULT_ROLEPLAY_HIGHLIGHT_SETTINGS,
} from '../db/characterTypes';
import { LIVE_REASONING_MAX_CHARS } from '../components/ai/utils';
import { ChunkString } from '../utils/chunkString';
import { AIService, AIError, estimateTokens, type AIRequestPreview } from '../services/AIService';
import { getProviderSelectionId } from '../services/providers';
import { showEphemeralToast } from '../utils/ephemeralToast';
import { registerPageHideFlush } from '../utils/pageHideFlush';
import { AIPayloadPreviewModal } from '../components/editor/AIPayloadPreviewModal';

/** Locked editor range for the current AI op (accept replaces this, not the live caret). */
type SelectionLock = { from: number; to: number; text: string };

/**
 * Map a locked range through document changes so Accept stays on the original span
 * even if the user types elsewhere while the AI is running.
 */
function mapSelectionLock(
  lock: SelectionLock,
  changes: { mapPos: (pos: number, assoc?: number) => number },
): SelectionLock {
  const from = changes.mapPos(lock.from, 1);
  const to = changes.mapPos(lock.to, -1);
  return {
    from: Math.min(from, to),
    to: Math.max(from, to),
    text: lock.text,
  };
}

/** Clamp a locked range into the current document bounds. */
function clampSelectionLock(lock: SelectionLock, docLength: number): SelectionLock {
  const from = Math.max(0, Math.min(lock.from, docLength));
  const to = Math.max(from, Math.min(lock.to, docLength));
  return { from, to, text: lock.text };
}

/** Count leading `\n` characters (after CRLF normalization). */
function countLeadingNewlines(s: string): number {
  let n = 0;
  while (n < s.length && s[n] === '\n') n += 1;
  return n;
}

/** Count trailing `\n` characters (after CRLF normalization). */
function countTrailingNewlines(s: string): number {
  let n = 0;
  while (n < s.length && s[s.length - 1 - n] === '\n') n += 1;
  return n;
}

/**
 * Match AI replacement newline boundaries to the original selection.
 *
 * Models often emit extra leading/trailing newlines. Selections can also
 * invisibly include the newline before a line (looks like the line is
 * selected, but `from` is the previous `\n`). If we only strip when the
 * original has *no* leading newline, `\n` + AI's `\n- item` becomes a blank
 * line between bullets. Instead: strip all edge newlines from the AI text,
 * then re-apply exactly the original's leading/trailing counts.
 */
function normalizeAiEditText(original: string, replacement: string): string {
  const orig = original.replace(/\r\n/g, '\n').replace(/\r/g, '\n');
  let next = replacement.replace(/\r\n/g, '\n').replace(/\r/g, '\n');

  const leadOrig = countLeadingNewlines(orig);
  const trailOrig = countTrailingNewlines(orig);

  next = next.replace(/^\n+/, '').replace(/\n+$/, '');

  // Drop leading whitespace-only lines the model invents (not present in original)
  if (leadOrig === 0) {
    next = next.replace(/^(?:[ \t\u00A0]*\n)+/, '');
  }
  if (trailOrig === 0) {
    next = next.replace(/(?:\n[ \t\u00A0]*)+$/, '');
  }

  return `${'\n'.repeat(leadOrig)}${next}${'\n'.repeat(trailOrig)}`;
}

export const defaultToolbarActions: ToolbarActionConfig[] = [
  {
    id: 'normalize-entities',
    label: ';&',
    title: 'Normalize HTML entities in the selection, or the whole document if nothing is selected',
    onClick: normalizeHtmlEntitiesInView,
  },
];

export interface UseAIEditorOptions {
  /** Key to force re-initialization when changed (e.g., section ID) */
  key?: string;
  /** Remembers cursor, scroll and undo under this key across remounts (must be unique per document) */
  restoreKey?: string;
  /** Initial document content */
  value: string;
  /** Callback when document changes (backward-compatible persist callback) */
  onChange?: (value: string) => void;
  /** Callback for immediate local updates while typing */
  onImmediateChange?: (value: string) => void;
  /** Callback for persisted updates (debounced by default) */
  onPersistChange?: (value: string) => Promise<void> | void;
  /** Save strategy for persist callback */
  saveMode?: 'immediate' | 'debounced';
  /** Debounce interval for persist callback when saveMode is debounced */
  saveDebounceMs?: number;
  /** Callback when text is selected */
  setSelectedText: (text: string) => void;
  /** AI configuration */
  aiConfig: AIConfig;
  /** Sampler settings for AI */
  samplerSettings: SamplerSettings;
  /** Prompt settings for AI */
  promptSettings: PromptSettings;
  /** Per-operation model routing for toolbar AI prompts */
  promptModels?: PromptModelMap;
  /** Toolbar button layout + user-created ops. Missing = default layout. */
  toolbarConfig?: ToolbarConfig;
  /**
   * Resolve context chunks for AI operations (may load custom context from IDB).
   * Prefer the async form so vault-local custom context is included.
   */
  getContextContent: (sectionIds: CharacterSection[]) => string[] | Promise<string[]>;
  /** IDs of sections to include in context */
  contextSectionIds: CharacterSection[];
  /** Minimum height for the editor content area */
  minHeight?: string;
  /** Optional max height for the editor scroller (useful for nested/mobile cards) */
  maxHeight?: string;
  /** Placeholder shown when the document is empty */
  placeholder?: string;
  /** Additional CSS styles for the editor */
  editorStyles?: Record<string, string>;
  /** Whether the editor is currently active/visible */
  isActive?: boolean;
  /** Initial font size for the editor (defaults to 16) */
  fontSize?: number;
  /** Callback when font size changes (for persistence) */
  onFontSizeChange?: (size: number) => void;
  /** Optional custom toolbar actions shown next to the standard editor controls */
  toolbarActions?: ToolbarActionConfig[];
  /** Additional CodeMirror extensions (e.g., language modes) to include in the editor */
  additionalExtensions?: Extension[];
  /**
   * Spellcheck settings (enabled, language, ignored/custom words).
   * When omitted, defaults to `DEFAULT_SPELLCHECK_SETTINGS` (enabled, English).
   */
  spellcheck?: SpellcheckSettings;
  /**
   * Language mode of the editor being spellchecked. Defaults to `'prose'`.
   * - `'prose'`: skip only the tokenizer's ignore rules
   * - `'html'`: also skip tokens inside HTML tags / attribute values (use with
   *   a host that runs `@codemirror/lang-html`)
   * - `'json'`: also skip JSON property keys (use with a host that runs
   *   `@codemirror/lang-json`)
   */
  spellcheckMode?: 'prose' | 'html' | 'json';
  /**
   * When true, clicking Markdown image syntax opens the URL after a leave-app
   * warning. Highlighting is always on. Defaults to true.
   */
  markdownImageOpenLinks?: boolean;
  /**
   * Prose color coding for `"dialogue"`, narration, and `*actions*`.
   * Missing = defaults (highlighting on).
   */
  roleplayHighlight?: RoleplayHighlightSettings;
}

export interface UseAIEditorReturn {
  /** Ref to attach to the editor container div */
  editorRef: React.RefObject<HTMLDivElement | null>;
  /** Current editor view (for advanced operations) */
  view: EditorView | null;
  /** Current selection info */
  selection: { from: number; to: number; text: string } | null;
  /** Whether an AI operation is in progress */
  isProcessing: boolean;
  /** Whether AI is currently streaming */
  isStreaming: boolean;
  /** Current AI operation type */
  currentOperation: AIOperation | null;
  /** Current AI result (if complete) */
  aiResult: string | null;
  /** Accept the current AI result and replace selected text */
  accept: () => void;
  /** Reject the current AI result */
  reject: () => void;
  /** Manually update the editor content */
  setContent: (content: string) => void;
  /** Portal modal for preflight AI payload inspection (mount next to editor) */
  payloadPreviewModal: React.ReactNode;
  /** Persist any queued debounced editor value immediately */
  flushPendingPersist: () => void;
}

/**
 * Shared hook for AI-powered CodeMirror editors.
 * Encapsulates all the boilerplate for:
 * - CodeMirror setup with keymaps, history, and theme
 * - AI toolbar panel integration
 * - AI operation handling (expand, rewrite, instruct, etc.)
 * - Accept/reject functionality
 * - Selection tracking
 */
export function useAIEditor(options: UseAIEditorOptions): UseAIEditorReturn {
  const {
    key,
    restoreKey,
    value,
    onChange,
    onImmediateChange,
    onPersistChange,
    saveMode = 'immediate',
    saveDebounceMs = 250,
    setSelectedText,
    aiConfig,
    samplerSettings,
    promptSettings,
    promptModels,
    toolbarConfig,
    getContextContent,
    contextSectionIds,
    minHeight = '100px',
    maxHeight,
    placeholder,
    editorStyles = {},
    isActive = true,
    fontSize,
    onFontSizeChange,
    toolbarActions = defaultToolbarActions,
    additionalExtensions,
    spellcheck = DEFAULT_SPELLCHECK_SETTINGS,
    spellcheckMode = 'prose',
    markdownImageOpenLinks = DEFAULT_MARKDOWN_IMAGE_OPEN_LINKS,
    roleplayHighlight = DEFAULT_ROLEPLAY_HIGHLIGHT_SETTINGS,
  } = options;

  const editorRef = useRef<HTMLDivElement>(null);
  const viewRef = useRef<EditorView | null>(null);
  const restoreKeyRef = useRef(restoreKey);
  restoreKeyRef.current = restoreKey;
  /** Toggles EditorState.readOnly for the open AI decision session. */
  const readOnlyCompartmentRef = useRef(new Compartment());
  const panelUpdateRef = useRef<((update: {
    isProcessing?: boolean;
    isStreaming?: boolean;
    streamingContent?: string;
    streamingReasoning?: string;
    aiResult?: string | null;
    aiReasoning?: string;
    currentOperation?: AIOperation | null;
    error?: string | null;
    instructPrompt?: string | null;
    stats?: { ttft?: number; tokensPerSecond?: number; modelId?: string; providerId?: string; truncated?: boolean };
  }) => void) | null>(null);
  const aiServiceRef = useRef<AIService | null>(null);
  /** False after the hook unmounts — blocks React setState / panel updates. */
  const isMountedRef = useRef(true);
  /**
   * Bumped when a request is superseded (new op, editor teardown, unmount).
   * In-flight completions with a stale id must not touch UI/state.
   */
  const requestGenerationRef = useRef(0);

  // AI operation state
  const [isProcessing, setIsProcessing] = useState(false);
  const [isStreaming, setIsStreaming] = useState(false);
  const [currentOperation, setCurrentOperation] = useState<AIOperation | null>(null);
  const [aiResult, setAiResult] = useState<string | null>(null);
  // Streaming buffers stored in refs to avoid re-render thrashing
  const streamingContentRef = useRef(new ChunkString());
  const streamingReasoningRef = useRef(new ChunkString());
  const ghostRafRef = useRef<number | null>(null);
  const pendingGhostRef = useRef<{ content: string; isStreaming: boolean } | null>(null);
  const aiReasoningRef = useRef('');
  const errorRef = useRef<string | null>(null);
  const lastInstructPromptRef = useRef<string | null>(null);
  const [selection, setSelection] = useState<{ from: number; to: number; text: string } | null>(null);

  // Preflight payload inspector
  const [payloadPreviewOpen, setPayloadPreviewOpen] = useState(false);
  const [payloadPreviewText, setPayloadPreviewText] = useState('');
  const [payloadPreviewOperation, setPayloadPreviewOperation] = useState<AIOperation>('expand');
  const [payloadPreviewInstruction, setPayloadPreviewInstruction] = useState('');

  // Use refs to avoid closure issues with callbacks
  const aiResultRef = useRef<string | null>(null);
  /** Live caret/selection for UI — may change while AI runs. */
  const selectionRef = useRef<{ from: number; to: number; text: string } | null>(null);
  /**
   * Frozen range from AI op start until accept/reject/cancel.
   * Accept always replaces this (mapped through edits), never the live caret.
   */
  const selectionLockRef = useRef<SelectionLock | null>(null);
  const isProcessingRef = useRef(false);
  const currentOperationRef = useRef<AIOperation | null>(null);
  const contextSectionIdsRef = useRef<CharacterSection[]>(contextSectionIds);
  const persistTimeoutRef = useRef<number | null>(null);
  const pendingPersistValueRef = useRef<string | null>(null);
  const isApplyingExternalSyncRef = useRef(false);
  const isFocusedRef = useRef(false);
  const isLocallyDirtyRef = useRef(false);
  const acceptRef = useRef<() => void>(() => {});
  const rejectRef = useRef<() => void>(() => {});
  const abortRef = useRef<() => void>(() => {});
  const retryRef = useRef<(editedPrompt?: string) => void>(() => {});

  const clearSelectionLock = useCallback(() => {
    selectionLockRef.current = null;
  }, []);

  /** Call after the lock is cleared so the update listener re-syncs the toolbar selection. */
  const restoreLockedSelection = useCallback((lock: SelectionLock | null) => {
    const view = viewRef.current;
    if (!view || !lock) return;
    const { from, to } = clampSelectionLock(lock, view.state.doc.length);
    view.dispatch({
      selection: { anchor: from, head: to },
      annotations: [Transaction.addToHistory.of(false)],
    });
  }, []);

  /** Cancel debounce timer so a pre-session keystroke cannot flush mid-AI. */
  const holdPersistForAiSession = useCallback(() => {
    if (persistTimeoutRef.current !== null) {
      window.clearTimeout(persistTimeoutRef.current);
      persistTimeoutRef.current = null;
    }
  }, []);

  /**
   * During an AI session the doc is read-only for user input (caret/scroll still work).
   * Programmatic Accept still applies changes; this just blocks interleaved typing.
   */
  const setEditorReadOnlyForAi = useCallback((readOnly: boolean) => {
    const view = viewRef.current;
    if (!view) return;
    view.dispatch({
      effects: readOnlyCompartmentRef.current.reconfigure(
        EditorState.readOnly.of(readOnly),
      ),
      annotations: [Transaction.addToHistory.of(false)],
    });
  }, []);

  const cancelGhostRaf = useCallback(() => {
    if (ghostRafRef.current != null) {
      cancelAnimationFrame(ghostRafRef.current);
      ghostRafRef.current = null;
    }
    pendingGhostRef.current = null;
  }, []);

  const dispatchClearGhost = useCallback(() => {
    const view = viewRef.current;
    if (!view) return;
    cancelGhostRaf();
    view.dispatch({
      effects: clearAIGhostPreview.of(null),
      annotations: [Transaction.addToHistory.of(false)],
    });
  }, [cancelGhostRaf]);

  const dispatchGhostPreview = useCallback((
    from: number,
    to: number,
    content: string,
    isStreaming: boolean,
  ) => {
    const view = viewRef.current;
    if (!view) return;
    cancelGhostRaf();
    // Collapse the native selection so its mid-line bars don't paint under/over
    // the ghost card (especially ugly for multi-paragraph mid-line starts).
    view.dispatch({
      selection: { anchor: from, head: from },
      effects: setAIGhostPreview.of({ from, to, content, isStreaming }),
      annotations: [Transaction.addToHistory.of(false)],
    });
  }, [cancelGhostRaf]);

  const dispatchGhostContent = useCallback((content: string, isStreaming: boolean) => {
    pendingGhostRef.current = { content, isStreaming };
    if (ghostRafRef.current != null) return;
    ghostRafRef.current = requestAnimationFrame(() => {
      ghostRafRef.current = null;
      const view = viewRef.current;
      if (!view) return;
      const pending = pendingGhostRef.current;
      pendingGhostRef.current = null;
      view.dispatch({
        effects: updateAIGhostPreview.of({
          content: isStreaming ? streamingContentRef.current.toString() : (pending?.content ?? ''),
          isStreaming,
        }),
        annotations: [Transaction.addToHistory.of(false)],
      });
    });
  }, []);

  /**
   * Abort the in-flight AI request (if any) and invalidate its generation so a
   * late resolve/reject cannot update React state or a destroyed panel.
   */
  const abortInFlightRequest = useCallback((reason: 'unmount' | 'editor-teardown' | 'superseded') => {
    requestGenerationRef.current += 1;
    cancelGhostRaf();
    const service = aiServiceRef.current;
    if (service) {
      console.log(`[useAIEditor] Aborting in-flight AI request (${reason})`);
      service.abort();
      aiServiceRef.current = null;
    }
  }, [cancelGhostRaf]);

  // Keep refs in sync with state
  useEffect(() => {
    aiResultRef.current = aiResult;
  }, [aiResult]);

  useEffect(() => {
    // Don't let live React selection overwrite the lock used by Accept
    if (!selectionLockRef.current) {
      selectionRef.current = selection;
    }
  }, [selection]);

  useEffect(() => {
    isProcessingRef.current = isProcessing;
  }, [isProcessing]);

  useEffect(() => {
    currentOperationRef.current = currentOperation;
  }, [currentOperation]);

  useEffect(() => {
    contextSectionIdsRef.current = contextSectionIds;
  }, [contextSectionIds]);

  // Use refs to always have access to the latest config/sampler/prompts
  // These avoid stale closures when the CodeMirror toolbar panel captures
  // handleAIOperation during editor initialization and doesn't re-capture it.
  const aiConfigRef = useRef(aiConfig);
  const samplerSettingsRef = useRef(samplerSettings);
  const promptSettingsRef = useRef(promptSettings);
  const promptModelsRef = useRef(promptModels);
  useEffect(() => {
    aiConfigRef.current = aiConfig;
  }, [aiConfig]);
  useEffect(() => {
    samplerSettingsRef.current = samplerSettings;
  }, [samplerSettings]);
  useEffect(() => {
    promptSettingsRef.current = promptSettings;
  }, [promptSettings]);
  useEffect(() => {
    promptModelsRef.current = promptModels;
  }, [promptModels]);

  const contextToolbarConfig = React.useContext(CharacterEditorContext)?.toolbarConfig;
  const normalizedToolbarConfig = useMemo(
    // Explicit option wins (tests, standalone use); otherwise follow workspace settings.
    () => normalizeToolbarConfig(toolbarConfig ?? contextToolbarConfig),
    // Stringified key: callers may pass a fresh object identity each render
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [JSON.stringify(toolbarConfig ?? contextToolbarConfig ?? null)],
  );
  const toolbarConfigRef = useRef(normalizedToolbarConfig);
  useEffect(() => {
    toolbarConfigRef.current = normalizedToolbarConfig;
  }, [normalizedToolbarConfig]);

  // Use refs to always have access to the latest callbacks/options
  const onImmediateChangeRef = useRef(onImmediateChange);
  const onPersistChangeRef = useRef(onPersistChange ?? onChange);
  const saveModeRef = useRef(saveMode);
  const saveDebounceMsRef = useRef(saveDebounceMs);
  useEffect(() => {
    onImmediateChangeRef.current = onImmediateChange;
  }, [onImmediateChange]);

  useEffect(() => {
    onPersistChangeRef.current = onPersistChange ?? onChange;
  }, [onPersistChange, onChange]);

  useEffect(() => {
    saveModeRef.current = saveMode;
  }, [saveMode]);

  useEffect(() => {
    saveDebounceMsRef.current = saveDebounceMs;
  }, [saveDebounceMs]);

  const onFontSizeChangeRef = useRef(onFontSizeChange);
  useEffect(() => {
    onFontSizeChangeRef.current = onFontSizeChange;
  }, [onFontSizeChange]);

  const runPersist = useCallback((nextValue: string) => {
    const persistFn = onPersistChangeRef.current;
    if (!persistFn) return;
    void Promise.resolve(persistFn(nextValue));
  }, []);

  const flushPendingPersist = useCallback(() => {
    if (persistTimeoutRef.current !== null) {
      window.clearTimeout(persistTimeoutRef.current);
      persistTimeoutRef.current = null;
    }

    const pendingValue = pendingPersistValueRef.current;
    if (pendingValue === null) return;

    pendingPersistValueRef.current = null;
    runPersist(pendingValue);
  }, [runPersist]);

  /**
   * After an AI session ends, persist the current document once so mid-session
   * typing (held while the session was open) is not lost.
   */
  const flushPersistAfterAiSession = useCallback(() => {
    const view = viewRef.current;
    if (view) {
      pendingPersistValueRef.current = view.state.doc.toString();
    }
    flushPendingPersist();
  }, [flushPendingPersist]);

  useEffect(() => registerPageHideFlush(flushPendingPersist, 'draft'), [flushPendingPersist]);

  const schedulePersist = useCallback((nextValue: string) => {
    if (!onPersistChangeRef.current) return;

    // Hold IndexedDB writes for the whole AI decision session
    if (
      selectionLockRef.current !== null ||
      isProcessingRef.current ||
      !!aiResultRef.current ||
      !!errorRef.current
    ) {
      pendingPersistValueRef.current = nextValue;
      if (persistTimeoutRef.current !== null) {
        window.clearTimeout(persistTimeoutRef.current);
        persistTimeoutRef.current = null;
      }
      return;
    }

    if (saveModeRef.current === 'immediate') {
      pendingPersistValueRef.current = null;
      if (persistTimeoutRef.current !== null) {
        window.clearTimeout(persistTimeoutRef.current);
        persistTimeoutRef.current = null;
      }
      runPersist(nextValue);
      return;
    }

    pendingPersistValueRef.current = nextValue;
    if (persistTimeoutRef.current !== null) {
      window.clearTimeout(persistTimeoutRef.current);
    }
    persistTimeoutRef.current = window.setTimeout(() => {
      persistTimeoutRef.current = null;
      // Re-check session in case AI started during debounce
      if (
        selectionLockRef.current !== null ||
        isProcessingRef.current ||
        !!aiResultRef.current ||
        !!errorRef.current
      ) {
        return;
      }
      const latestValue = pendingPersistValueRef.current;
      if (latestValue === null) return;
      pendingPersistValueRef.current = null;
      runPersist(latestValue);
    }, saveDebounceMsRef.current);
  }, [runPersist]);

  const handlePreviewPayload = useCallback(
    (payload: {
      text: string;
      selection: { from: number; to: number };
      defaultOperation: AIOperation;
      instructDraft?: string;
    }) => {
      setPayloadPreviewText(payload.text);
      setPayloadPreviewOperation(payload.defaultOperation);
      setPayloadPreviewInstruction(payload.instructDraft ?? '');
      setPayloadPreviewOpen(true);
    },
    []
  );

  const buildPayloadPreview = useCallback(
    async (operation: AIOperation, instruction?: string): Promise<AIRequestPreview | null> => {
      if (operation === 'instruct' && !instruction?.trim()) {
        return null;
      }
      const currentConfig = resolveConfigForOperation(
        aiConfigRef.current,
        operation,
        promptModelsRef.current
      );
      const service = new AIService(
        currentConfig,
        samplerSettingsRef.current,
        promptSettingsRef.current,
        toolbarConfigRef.current.customOps
      );
      let context = await Promise.resolve(getContextContent(contextSectionIdsRef.current));
      try {
        return service.previewOperationRequest(operation, payloadPreviewText, context, {
          instruction,
        });
      } finally {
        context = [];
      }
    },
    [getContextContent, payloadPreviewText]
  );

  // Handle AI operation from toolbar panel
  const handleAIOperation = useCallback(async (
    operation: AIOperation,
    text: string,
    sel: { from: number; to: number },
    customPrompt?: string
  ) => {
    // Read latest values from refs to avoid stale closures
    // (the CodeMirror toolbar panel captures this callback during init
    // and doesn't re-capture when settings change)
    const currentConfig = resolveConfigForOperation(
      aiConfigRef.current,
      operation,
      promptModelsRef.current
    );
    const currentSampler = samplerSettingsRef.current;
    const currentPrompts = promptSettingsRef.current;

    // Cancel any previous in-flight request for this editor instance
    if (aiServiceRef.current) {
      abortInFlightRequest('superseded');
    }

    // Own this request until unmount / teardown / a newer op bumps the generation
    const requestId = ++requestGenerationRef.current;

    const isCurrentRequest = () =>
      isMountedRef.current && requestId === requestGenerationRef.current;

    // Reset streaming refs (not state, to avoid re-render thrashing)
    streamingContentRef.current.clear();
    streamingReasoningRef.current.clear();
    aiReasoningRef.current = '';
    errorRef.current = null;
    // Kept until Accept: Retry reuses it, and Reject / errors reopen Custom with it
    if (operation === 'instruct' && customPrompt) {
      lastInstructPromptRef.current = customPrompt;
    } else {
      lastInstructPromptRef.current = null;
    }
    setAiResult(null);
    aiResultRef.current = null;
    errorRef.current = null;
    setCurrentOperation(operation);
    currentOperationRef.current = operation;
    setIsProcessing(true);
    isProcessingRef.current = true;
    setIsStreaming(currentConfig.enableStreaming);

    // Hold storage writes for the whole AI session (including pending debounce)
    holdPersistForAiSession();
    // Block user typing so Accept is a single clean undo step (caret/scroll still work)
    setEditorReadOnlyForAi(true);

    // Lock selection for Accept — freezes the op's target range for the whole session
    const selectionInfo: SelectionLock = { from: sel.from, to: sel.to, text };
    selectionLockRef.current = selectionInfo;
    selectionRef.current = selectionInfo;
    setSelection(selectionInfo);
    setSelectedText(text);

    // Hide locked span immediately; stream fills the ghost in place
    dispatchGhostPreview(
      selectionInfo.from,
      selectionInfo.to,
      '',
      currentConfig.enableStreaming,
    );

    // Update panel immediately
    panelUpdateRef.current?.({
      isProcessing: true,
      isStreaming: currentConfig.enableStreaming,
      streamingContent: '',
      streamingReasoning: '',
      aiResult: null,
      aiReasoning: '',
      currentOperation: operation,
      error: null,
    });

    const requestStartTime = Date.now();
    let firstTokenTime: number | null = null;

    try {
      // Debug: Log the model being used (may be per-prompt override)
      console.log('[useAIEditor] Using model:', currentConfig.modelId, 'Base URL:', currentConfig.baseUrl);
      const aiService = new AIService(
        currentConfig,
        currentSampler,
        currentPrompts,
        toolbarConfigRef.current.customOps
      );
      // Only attach if we are still the active generation (rapid double-click / unmount)
      if (!isCurrentRequest()) {
        aiService.abort();
        return;
      }
      aiServiceRef.current = aiService;
      let context = await Promise.resolve(getContextContent(contextSectionIdsRef.current));

      const onChunk = currentConfig.enableStreaming ? (chunk: { content?: string; reasoning?: string }) => {
        if (!isCurrentRequest()) return;
        if (firstTokenTime === null) {
          firstTokenTime = Date.now();
        }
        if (chunk.reasoning) {
          streamingReasoningRef.current.append(chunk.reasoning);
          panelUpdateRef.current?.({
            streamingReasoning: streamingReasoningRef.current.tail(LIVE_REASONING_MAX_CHARS),
          });
        }
        if (chunk.content) {
          streamingContentRef.current.append(chunk.content);
          dispatchGhostContent('', true);
        }
      } : undefined;

      let response;
      try {
        response = await aiService.runTextOperation(
          operation,
          text,
          context,
          customPrompt,
          undefined,
          onChunk
        );
      } finally {
        // Drop custom-context body (and other chunks) as soon as the request is built/sent
        context = [];
      }

      // Drop late completions after unmount, section switch, or a newer request
      if (!isCurrentRequest()) return;

      // An empty result has no Accept/Reject strip, so route it through the error path
      if (!response.content.trim()) {
        const message = response.finishReason === 'length'
          ? 'The model used up Max Tokens before writing any text. Raise Max Tokens and try again.'
          : response.reasoning?.trim()
            ? 'The model returned only thinking and no text. Try again.'
            : 'The model returned no text. Try again.';
        throw new AIError(message, 'unknown');
      }

      // Compute stats
      const contentTokens = estimateTokens(response.content);
      const reasoningTokens = estimateTokens(response.reasoning ?? '');
      const totalTokens = contentTokens + reasoningTokens;
      const completionTime = firstTokenTime !== null
        ? Date.now() - firstTokenTime
        : Date.now() - requestStartTime;
      const ttft = firstTokenTime !== null
        ? firstTokenTime - requestStartTime
        : completionTime;
      const tokensPerSecond = completionTime > 0
        ? totalTokens / (completionTime / 1000)
        : undefined;

      // Align newline boundaries with the locked selection so Accept is a true 1:1
      const originalText = selectionLockRef.current?.text ?? text;
      const normalizedContent = normalizeAiEditText(originalText, response.content);

      // Update result (keep selection lock until Accept/Reject)
      aiResultRef.current = normalizedContent;
      aiReasoningRef.current = response.reasoning || '';
      setAiResult(normalizedContent);
      setIsProcessing(false);
      isProcessingRef.current = false;
      setIsStreaming(false);

      // Final ghost (non-streaming) over the mapped lock
      const view = viewRef.current;
      const locked = selectionLockRef.current && view
        ? clampSelectionLock(selectionLockRef.current, view.state.doc.length)
        : selectionLockRef.current;
      if (locked) {
        dispatchGhostPreview(locked.from, locked.to, normalizedContent, false);
        if (view) {
          const scrollCenter = locked.from + Math.floor((locked.to - locked.from) / 2);
          view.dispatch({
            effects: EditorView.scrollIntoView(scrollCenter, { y: 'center' }),
          });
        }
      } else {
        dispatchGhostContent(normalizedContent, false);
      }

      // Update panel with final result
      panelUpdateRef.current?.({
        isProcessing: false,
        isStreaming: false,
        aiResult: normalizedContent,
        aiReasoning: response.reasoning || '',
        stats: {
          ttft,
          tokensPerSecond,
          modelId: currentConfig.modelId,
          providerId: getProviderSelectionId(currentConfig, response.provider),
          truncated: response.finishReason === 'length',
        },
      });
    } catch (err) {
      // Always clear the service slot for this attempt
      // (finally also nulls when this generation still owns aiServiceRef)
      const wasCancelled =
        err instanceof AIError && err.message === 'Request was cancelled';

      // Stale / unmounted: never touch React state or a destroyed panel
      if (!isCurrentRequest()) {
        if (wasCancelled) {
          console.log('[useAIEditor] AI request cancelled (stale or unmounted)');
        }
        return;
      }

      if (wasCancelled) {
        console.log('[useAIEditor] AI request cancelled by user');
        const lock = selectionLockRef.current;
        streamingContentRef.current.clear();
        streamingReasoningRef.current.clear();
        lastInstructPromptRef.current = null;
        clearSelectionLock();
        setIsProcessing(false);
        isProcessingRef.current = false;
        setIsStreaming(false);
        setCurrentOperation(null);
        currentOperationRef.current = null;
        aiResultRef.current = null;
        errorRef.current = null;
        dispatchClearGhost();
        setEditorReadOnlyForAi(false);
        restoreLockedSelection(lock);
        panelUpdateRef.current?.({
          isProcessing: false,
          isStreaming: false,
          streamingContent: '',
          streamingReasoning: '',
          aiResult: null,
          aiReasoning: '',
          currentOperation: null,
          error: null,
        });
        flushPersistAfterAiSession();
      } else {
        console.error('AI operation failed:', err);
        const errorMsg = err instanceof AIError ? err.message : 'AI operation failed. Please try again.';
        errorRef.current = errorMsg;
        setIsProcessing(false);
        isProcessingRef.current = false;
        setIsStreaming(false);
        // Drop partial ghost; user still needs to dismiss the error strip
        // Keep readOnly until they dismiss the error (Reject/Escape)
        dispatchClearGhost();

        // Update panel with error, and pass back the instruct prompt for recovery
        // Use local 'operation' param instead of 'currentOperation' state to avoid closure staleness
        panelUpdateRef.current?.({
          isProcessing: false,
          isStreaming: false,
          error: errorMsg,
          currentOperation: operation,
          instructPrompt: operation === 'instruct' ? lastInstructPromptRef.current : null,
        });
      }
    } finally {
      // Drop our service slot only if we are still the active generation.
      // A newer op / teardown may already own aiServiceRef.
      if (requestId === requestGenerationRef.current) {
        aiServiceRef.current = null;
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    aiConfig,
    samplerSettings,
    promptSettings,
    promptModels,
    getContextContent,
    setSelectedText,
    clearSelectionLock,
    abortInFlightRequest,
    holdPersistForAiSession,
    setEditorReadOnlyForAi,
    dispatchGhostPreview,
    dispatchGhostContent,
    dispatchClearGhost,
    restoreLockedSelection,
    flushPersistAfterAiSession,
  ]);

  // Handle accept - replace locked selection (or insert at locked cursor if empty range)
  const accept = useCallback(() => {
    const rawAiResult = aiResultRef.current;
    const view = viewRef.current;

    if (!view || !rawAiResult) return;

    // Prefer the selection lock from op start (mapped through any edits while waiting)
    const docLength = view.state.doc.length;
    const locked = selectionLockRef.current
      ? clampSelectionLock(selectionLockRef.current, docLength)
      : null;
    // Fallback only if lock is missing (should not happen for toolbar ops)
    const insertFrom = locked?.from ?? view.state.selection.main.from;
    const insertTo = locked?.to ?? insertFrom;
    const currentAiResult = normalizeAiEditText(locked?.text ?? '', rawAiResult);
    const acceptedFrom = insertFrom;
    const acceptedTo = acceptedFrom + currentAiResult.length;

    // Replace the locked range; clear ghost + re-enable editing in the same transaction
    // so Accept is one normal history step (Ctrl+Z restores the pre-AI span).
    const scrollCenter = acceptedFrom + Math.floor((acceptedTo - acceptedFrom) / 2);
    view.dispatch({
      changes: {
        from: insertFrom,
        to: insertTo,
        insert: currentAiResult,
      },
      selection: { anchor: acceptedFrom, head: acceptedTo },
      effects: [
        clearAIGhostPreview.of(null),
        readOnlyCompartmentRef.current.reconfigure(EditorState.readOnly.of(false)),
        EditorView.scrollIntoView(scrollCenter, { y: 'center' }),
      ],
    });

    showEphemeralToast({
      type: 'success',
      title: 'AI edit applied',
      message: 'The suggestion was inserted into the editor.',
    });

    // Clear AI state + release selection lock (ends session for persist gate)
    streamingContentRef.current.clear();
    streamingReasoningRef.current.clear();
    aiReasoningRef.current = '';
    errorRef.current = null;
    lastInstructPromptRef.current = null;
    clearSelectionLock();
    setAiResult(null);
    aiResultRef.current = null;
    setCurrentOperation(null);
    currentOperationRef.current = null;
    setIsProcessing(false);
    isProcessingRef.current = false;
    setIsStreaming(false);
    setSelection(null);
    selectionRef.current = null;
    setSelectedText('');

    // Clear panel state
    panelUpdateRef.current?.({
      isProcessing: false,
      isStreaming: false,
      streamingContent: '',
      streamingReasoning: '',
      aiResult: null,
      aiReasoning: '',
      currentOperation: null,
      error: null,
    });

    // Session over — commit final document
    flushPersistAfterAiSession();
  }, [setSelectedText, clearSelectionLock, flushPersistAfterAiSession]);

  // Handle reject - clear AI state
  const reject = useCallback(() => {
    // Use ref so instruct recovery works even if reject was captured at editor init.
    // After an error the panel already reopened Custom, so don't overwrite the box.
    const isInstruct = currentOperationRef.current === 'instruct';
    const savedPrompt = isInstruct && !errorRef.current ? lastInstructPromptRef.current : null;
    const lock = selectionLockRef.current;

    // Clear streaming refs
    streamingContentRef.current.clear();
    streamingReasoningRef.current.clear();
    aiReasoningRef.current = '';
    errorRef.current = null;
    lastInstructPromptRef.current = null;
    clearSelectionLock();
    // Clear state
    setAiResult(null);
    aiResultRef.current = null;
    setCurrentOperation(null);
    currentOperationRef.current = null;
    setIsProcessing(false);
    isProcessingRef.current = false;
    setIsStreaming(false);
    setSelection(null);
    selectionRef.current = null;
    setSelectedText('');

    dispatchClearGhost();
    setEditorReadOnlyForAi(false);
    restoreLockedSelection(lock);

    // Clear panel state (but pass back the instruct prompt for recovery)
    panelUpdateRef.current?.({
      isProcessing: false,
      isStreaming: false,
      streamingContent: '',
      streamingReasoning: '',
      aiResult: null,
      aiReasoning: '',
      currentOperation: null,
      error: null,
      instructPrompt: savedPrompt,
    });

    // Session over — flush any pre-session pending persist
    flushPersistAfterAiSession();
  }, [
    setSelectedText,
    clearSelectionLock,
    dispatchClearGhost,
    setEditorReadOnlyForAi,
    restoreLockedSelection,
    flushPersistAfterAiSession,
  ]);

  // Handle abort - cancel the current AI request
  const abort = useCallback(() => {
    if (aiServiceRef.current) {
      aiServiceRef.current.abort();
    }
  }, []);

  // Re-run the current op on the same locked range (result or error strip)
  const retry = useCallback((editedPrompt?: string) => {
    const view = viewRef.current;
    const lock = selectionLockRef.current;
    const operation = currentOperationRef.current;
    if (!view || !lock || !operation || isProcessingRef.current) return;
    const prompt = operation === 'instruct'
      ? editedPrompt || lastInstructPromptRef.current
      : undefined;
    if (operation === 'instruct' && !prompt) return;
    const { from, to } = clampSelectionLock(lock, view.state.doc.length);
    void handleAIOperation(operation, lock.text, { from, to }, prompt ?? undefined);
  }, [handleAIOperation]);

  // Keep action refs current for keymaps / panel callbacks captured at editor init
  acceptRef.current = accept;
  rejectRef.current = reject;
  abortRef.current = abort;
  retryRef.current = retry;

  // Manually set editor content
  const setContent = useCallback((content: string) => {
    const view = viewRef.current;
    if (!view) return;

    const currentValue = view.state.doc.toString();
    if (content !== currentValue) {
      view.dispatch({
        changes: {
          from: 0,
          to: currentValue.length,
          insert: content,
        },
      });
    }
  }, []);

  // Initialize CodeMirror editor
  useEffect(() => {
    if (!editorRef.current || !isActive) return;

    const savedStateKey = restoreKeyRef.current;
    const { state, scrollTo } = createEditorState(savedStateKey, value, [
      keymap.of([
        { key: 'Tab', run: insertTab },
        { key: 'Shift-Tab', run: indentLess },
      ]),
      EditorState.tabSize.of(4),
      indentUnit.of('    '),
      keymap.of(defaultKeymap),
      keymap.of(historyKeymap),
      history(),
      themeSync(),
      ...editorBasics({ placeholderText: placeholder }),
      EditorView.lineWrapping,
      // Custom in-editor spellcheck (see src/editor/spellcheck)
      spellcheckExtension({ settings: spellcheck, mode: spellcheckMode }),
      EditorView.theme({
        '&': {
          height: '100%',
          overflow: 'hidden',
          ...editorStyles,
        },
        '.cm-panels': {
          flexShrink: '0',
        },
        '.cm-scroller': {
          height: maxHeight && maxHeight !== 'none' ? 'auto' : '100%',
          maxHeight: maxHeight && maxHeight !== 'none' ? maxHeight : '100%',
          minHeight: '0',
          overflowY: 'auto',
          overflowX: 'hidden',
          overscrollBehaviorY: 'auto',
          WebkitOverflowScrolling: 'touch',
          touchAction: 'pan-y',
          paddingBottom: 'env(safe-area-inset-bottom, 0px)',
        },
        '.cm-content': {
          fontFamily: 'ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace',
          padding: 'clamp(8px, 2vw, 12px)',
          minHeight,
        },
        '.cm-gutters': {
          backgroundColor: 'transparent',
          border: 'none',
        },
        '.cm-activeLineGutter': {
          backgroundColor: 'transparent',
        },
        '.cm-line': {
          padding: '0 clamp(2px, 0.8vw, 4px)',
        },
      }),
      // In-editor AI ghost preview (decoration-only until Accept)
      ...aiGhostPreview(),
      // User typing blocked while AI session is open (reconfigured at runtime)
      readOnlyCompartmentRef.current.of(EditorState.readOnly.of(false)),
      // AI result shortcuts — high precedence so they win when a result is pending
      Prec.high(keymap.of([
        {
          key: 'Mod-Enter',
          run: () => {
            if (!aiResultRef.current) return false;
            acceptRef.current();
            return true;
          },
        },
        {
          key: 'Escape',
          run: (view) => {
            // Let search panel close first
            if (view.state.field(searchPanelOpen, false)) return false;
            // Dismiss result / error
            if (aiResultRef.current || errorRef.current) {
              rejectRef.current();
              return true;
            }
            // Stop in-flight request
            if (isProcessingRef.current) {
              abortRef.current();
              return true;
            }
            return false;
          },
        },
      ])),
      EditorView.updateListener.of((update: ViewUpdate) => {
        if (update.docChanged) {
          // Keep Accept target aligned if the doc changes while AI is running
          if (selectionLockRef.current) {
            const mapped = mapSelectionLock(selectionLockRef.current, update.changes);
            selectionLockRef.current = mapped;
            selectionRef.current = mapped;
          }

          const nextValue = update.state.doc.toString();
          if (!isApplyingExternalSyncRef.current) {
            isLocallyDirtyRef.current = true;
          }
          onImmediateChangeRef.current?.(nextValue);
          if (!isApplyingExternalSyncRef.current) {
            schedulePersist(nextValue);
          }
        }

        if (update.focusChanged) {
          isFocusedRef.current = update.view.hasFocus;
          // Don't flush storage while an AI Accept/Reject decision is open
          if (
            !isFocusedRef.current &&
            selectionLockRef.current === null &&
            !isProcessingRef.current &&
            !aiResultRef.current &&
            !errorRef.current
          ) {
            flushPendingPersist();
          }
        }

        // Track live selection for toolbar — freeze while an AI selection lock is held
        if (!selectionLockRef.current) {
          const sel = update.state.selection.main;
          if (sel.from !== sel.to) {
            const text = update.state.doc.sliceString(sel.from, sel.to);
            setSelection({ from: sel.from, to: sel.to, text });
            setSelectedText(text);
          } else {
            setSelection(null);
            setSelectedText('');
          }
        }
      }),
      // AI Toolbar Panel
      aiToolbarPanel(
        samplerSettings,
        (operation, selectedText, selection, customPrompt) => {
          void handleAIOperation(operation, selectedText, selection, customPrompt);
        },
        () => acceptRef.current(),
        () => rejectRef.current(),
        () => abortRef.current(),
        (editedPrompt) => retryRef.current(editedPrompt),
        onFontSizeChange,
        toolbarActions,
        handlePreviewPayload,
        toolbarConfigRef.current,
      ),
      // Search & Replace functionality
      toolbarSearch(),
      toolbarSearchTheme(),
      // Font size extension (shortcuts persist via ref to avoid remounts)
      fontSizeExtension(fontSize, {
        onChange: (size) => onFontSizeChangeRef.current?.(size),
      }),
      // Character card macro typing helper + {{char}}/{{user}} coloring
      characterMacroHelper(),
      macroHighlight(),
      // "dialogue" / narration / *action* prose colors
      roleplayHighlightExtension({ enabled: roleplayHighlight.enabled }),
      markdownImageLinks({ openLinksEnabled: markdownImageOpenLinks }),
      ...(additionalExtensions ?? []),
    ]);

    const view = new EditorView({
      state,
      parent: editorRef.current,
      scrollTo,
    });

    viewRef.current = view;

    // showPanel registers synchronously, so hook it up without waiting.
    panelUpdateRef.current = getPanelUpdateFunction(view) ?? null;
    // Panel was just built from the current config; the sync effect below skips it.
    appliedToolbarKeyRef.current = JSON.stringify(toolbarConfigRef.current);

    // Skip auto-focus on touch devices so switching sections/entries does not
    // pop the software keyboard; desktop keeps the previous focus behavior.
    const focusTimer = window.setTimeout(() => {
      if (
        typeof window !== 'undefined' &&
        typeof window.matchMedia === 'function' &&
        window.matchMedia('(pointer: coarse)').matches
      ) {
        return;
      }
      view.focus();
    }, 50);

    // Fallback in case the panel registers after view creation.
    const panelHookTimer = window.setTimeout(() => {
      if (!panelUpdateRef.current) {
        const updateFunc = getPanelUpdateFunction(view);
        if (updateFunc) {
          panelUpdateRef.current = updateFunc;
        }
      }
    }, 100);

    const contentBuf = streamingContentRef.current;
    const reasoningBuf = streamingReasoningRef.current;
    return () => {
      window.clearTimeout(focusTimer);
      window.clearTimeout(panelHookTimer);
      if (savedStateKey) saveEditorState(savedStateKey, view.state, view.scrollSnapshot());
      flushPendingPersist();
      if (persistTimeoutRef.current !== null) {
        window.clearTimeout(persistTimeoutRef.current);
        persistTimeoutRef.current = null;
      }

      // Stop network work for this editor instance (section switch / remount).
      // Generation bump makes any late chunk/result a no-op for the old panel.
      abortInFlightRequest('editor-teardown');
      cancelGhostRaf();
      contentBuf.clear();
      reasoningBuf.clear();
      aiReasoningRef.current = '';
      errorRef.current = null;
      lastInstructPromptRef.current = null;
      selectionLockRef.current = null;
      selectionRef.current = null;
      aiResultRef.current = null;
      isProcessingRef.current = false;
      currentOperationRef.current = null;
      errorRef.current = null;

      // Clear React AI UI state while the hook is still mounted (e.g. section key change).
      // Unmount sets isMountedRef false first via its own effect — skip setState then.
      if (isMountedRef.current) {
        setIsProcessing(false);
        setIsStreaming(false);
        setAiResult(null);
        setCurrentOperation(null);
        setSelection(null);
        setSelectedText('');
      }

      // Clears document keydown listeners (panel destroy), etc.
      // readOnly compartment dies with the view — no need to reconfigure first
      view.destroy();
      viewRef.current = null;
      panelUpdateRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, isActive, minHeight, maxHeight, placeholder, JSON.stringify(editorStyles), flushPendingPersist, schedulePersist, toolbarActions, abortInFlightRequest, setSelectedText, handlePreviewPayload]);

  // Update editor content when value changes externally
  useEffect(() => {
    const view = viewRef.current;
    if (!view) return;

    const syncSpec = externalSyncSpec(view.state, value);
    if (!syncSpec) {
      isLocallyDirtyRef.current = false;
      return;
    }

    // Don't stomp in-progress local edits while editor is focused. Text still waiting for its
    // save is newer than `value`, which can be an earlier save coming back.
    if (isFocusedRef.current && (isLocallyDirtyRef.current || pendingPersistValueRef.current !== null)) {
      return;
    }

    isApplyingExternalSyncRef.current = true;
    view.dispatch(syncSpec);
    isApplyingExternalSyncRef.current = false;
    isLocallyDirtyRef.current = false;
  }, [value]);

  // Update panel sampler when settings change
  useEffect(() => {
    const view = viewRef.current;
    if (!view) return;

    // We can't easily get the panel instance back from CodeMirror
    // but we can find it in the DOM or use the same hack we use for updateAIState
    const panel = view.dom.querySelector('.ai-toolbar-panel') as unknown as { __panel?: { updateSampler?: (s: SamplerSettings) => void } } | null;
    if (panel?.__panel?.updateSampler) {
       panel.__panel.updateSampler(samplerSettings);
    } else {
      // Alternative: Use the registry if we store the whole panel there
      // Let's modify aiToolbarPanel.ts to store the whole panel there
    }
  }, [samplerSettings]);

  const appliedToolbarKeyRef = useRef<string | null>(null);
  // Push toolbar layout changes to open panels without remounting the editor
  useEffect(() => {
    const view = viewRef.current;
    if (!view) return;
    const key = JSON.stringify(normalizedToolbarConfig);
    if (appliedToolbarKeyRef.current === key) return;
    appliedToolbarKeyRef.current = key;
    const panel = view.dom.querySelector('.ai-toolbar-panel') as unknown as { __panel?: { updateToolbarConfig?: (c: ToolbarConfig) => void } } | null;
    panel?.__panel?.updateToolbarConfig?.(normalizedToolbarConfig);
  }, [normalizedToolbarConfig]);

  // Sync external font size changes to the editor
  useEffect(() => {
    const view = viewRef.current;
    if (!view || fontSize === undefined) return;

    const currentSize = view.state.field(editorFontSizeField, false) ?? DEFAULT_FONT_SIZE;
    if (fontSize !== currentSize) {
      setFontSize(view, fontSize);
    }
  }, [fontSize]);

  // Sync external spellcheck settings changes to the editor
  useEffect(() => {
    const view = viewRef.current;
    if (!view) return;
    setSpellcheckSettings(view, spellcheck, spellcheckMode);
  }, [spellcheck, spellcheckMode]);

  useEffect(() => {
    const view = viewRef.current;
    if (!view) return;
    setMarkdownImageOpenLinks(view, markdownImageOpenLinks);
  }, [markdownImageOpenLinks]);

  // Sync roleplay prose colors: decorations toggle per view, colors ride CSS vars
  // so every editor (character + standalone lorebook) repaints without a dispatch.
  useEffect(() => {
    const view = viewRef.current;
    if (!view) return;
    setRoleplayHighlightEnabled(view, roleplayHighlight.enabled);
  }, [roleplayHighlight.enabled]);

  useEffect(() => {
    applyRoleplayHighlightColors(roleplayHighlight);
  }, [roleplayHighlight]);

  // Declared last so its cleanup runs first on unmount: flip isMountedRef before
  // the editor effect cleanup (which may call setState only while still mounted).
  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
      abortInFlightRequest('unmount');
    };
  }, [abortInFlightRequest]);

  const payloadPreviewModal = React.createElement(AIPayloadPreviewModal, {
    isOpen: payloadPreviewOpen,
    onClose: () => setPayloadPreviewOpen(false),
    selectedText: payloadPreviewText,
    initialOperation: payloadPreviewOperation,
    initialInstruction: payloadPreviewInstruction,
    toolbarConfig: normalizedToolbarConfig,
    buildPreview: buildPayloadPreview,
  });

  return {
    editorRef,
    view: viewRef.current,
    selection,
    isProcessing,
    isStreaming,
    currentOperation,
    aiResult,
    accept,
    reject,
    setContent,
    payloadPreviewModal,
    flushPendingPersist,
  };
}
