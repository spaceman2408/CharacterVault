import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Sparkles, Square } from 'lucide-react';
import { AIService } from '../../../services/AIService';
import { resolveConfigForOperation } from '../../../services/resolveOperationConfig';
import { useAIEditor } from '../../../hooks';
import type { LorebookEntry, LorebookPosition } from '../../../db/characterTypes';
import { FIELD_CLASS } from './constants';
import { FIELD_HELP } from './fieldHelp';
import { FieldInfoTip, FieldLabel } from './FieldInfoTip';
import {
  buildRecursionGraph,
  getEgoStats,
  mergeEntryDraft,
  parseKeyList,
} from './recursionGraph';
import type { LorebookEntryDetailProps } from './types';
import { registerLorebookDraftFlush } from './draftFlush';
import { registerPageHideFlush } from '../../../utils/pageHideFlush';
import { ToggleChip } from './ToggleChip';
import { EntryOptionsPanel } from './EntryOptionsPanel';
import { entryName } from '../../../utils/lorebookEntryName';

export function LorebookEntryDetail({
  entry,
  allEntries,
  onPersistUpdate,
  onOpenRecursionMap,
  aiConfig,
  samplerSettings,
  promptSettings,
  promptModels,
  getContextContent,
  contextSectionIds,
  setSelectedText,
  fontSize,
  onFontSizeChange,
  spellcheck,
  markdownImageOpenLinks,
  roleplayHighlight,
  isOptionsOpen,
  onOptionsOpenChange,
  optionsScrollTopRef,
}: LorebookEntryDetailProps): React.ReactElement {
  const [draftEntry, setDraftEntry] = useState(entry);
  const draftEntryRef = useRef(entry);
  draftEntryRef.current = draftEntry;

  const { editorRef, payloadPreviewModal, flushPendingPersist } = useAIEditor({
    key: String(entry.id),
    value: draftEntry.content,
    placeholder: 'Write entry content...',
    onImmediateChange: (value) => {
      setDraftEntry((prev) => {
        const next = { ...prev, content: value };
        draftEntryRef.current = next;
        return next;
      });
    },
    onPersistChange: (value) => {
      const updatedEntry = { ...draftEntryRef.current, content: value };
      draftEntryRef.current = updatedEntry;
      setDraftEntry(updatedEntry);
      onPersistUpdate(updatedEntry);
    },
    saveMode: 'debounced',
    saveDebounceMs: 250,
    setSelectedText,
    aiConfig,
    samplerSettings,
    promptSettings,
    promptModels,
    getContextContent,
    contextSectionIds,
    minHeight: '100%',
    maxHeight: '100%',
    isActive: true,
    fontSize,
    onFontSizeChange,
    spellcheck,
    markdownImageOpenLinks,
    roleplayHighlight,
  });

  const [keysInput, setKeysInput] = React.useState(entry.keys.join(', '));
  const [secondaryKeysInput, setSecondaryKeysInput] = React.useState(
    (entry.secondary_keys || []).join(', '),
  );
  const keysInputRef = useRef(keysInput);
  const secondaryKeysInputRef = useRef(secondaryKeysInput);
  const isMountedRef = useRef(true);

  useEffect(() => {
    keysInputRef.current = keysInput;
    secondaryKeysInputRef.current = secondaryKeysInput;
  });

  const flushDraft = React.useCallback(() => {
    flushPendingPersist();
    const prev = draftEntryRef.current;
    const keys = parseKeyList(keysInputRef.current);
    const secondary = parseKeyList(secondaryKeysInputRef.current);
    const keysSame =
      keys.length === prev.keys.length && keys.every((key, i) => key === prev.keys[i]);
    const prevSecondary = prev.secondary_keys ?? [];
    const secondarySame =
      secondary.length === prevSecondary.length &&
      secondary.every((key, i) => key === prevSecondary[i]);
    if (keysSame && secondarySame) return;
    const updatedEntry = { ...prev, keys, secondary_keys: secondary };
    draftEntryRef.current = updatedEntry;
    if (isMountedRef.current) {
      setDraftEntry(updatedEntry);
      setKeysInput(keys.join(', '));
      setSecondaryKeysInput(secondary.join(', '));
    }
    onPersistUpdate(updatedEntry);
  }, [flushPendingPersist, onPersistUpdate]);

  useEffect(() => registerLorebookDraftFlush(flushDraft), [flushDraft]);
  useEffect(() => registerPageHideFlush(flushDraft, 'draft'), [flushDraft]);

  const [generatingKeys, setGeneratingKeys] = useState(false);
  const aiServiceRef = useRef<AIService | null>(null);
  const timeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const keyGenGenerationRef = useRef(0);

  const clearKeyGenTimeout = () => {
    if (timeoutRef.current) {
      clearTimeout(timeoutRef.current);
      timeoutRef.current = null;
    }
  };

  /** Abort network work and invalidate in-flight handlers (no setState). */
  const tearDownKeyGeneration = () => {
    keyGenGenerationRef.current += 1;
    clearKeyGenTimeout();
    aiServiceRef.current?.abort();
    aiServiceRef.current = null;
  };

  React.useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
      tearDownKeyGeneration();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- unmount-only teardown
  }, []);

  React.useEffect(() => {
    // Only cancel AI when switching entries: prop identity changes on every
    // parent persist (including content debounce) and must not abort mid-gen.
    tearDownKeyGeneration();
    if (isMountedRef.current) {
      setGeneratingKeys(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- id-only abort
  }, [entry.id]);

  React.useEffect(() => {
    draftEntryRef.current = entry;
    setDraftEntry(entry);
    setKeysInput(entry.keys.join(', '));
    setSecondaryKeysInput((entry.secondary_keys || []).join(', '));
  }, [entry]);

  React.useEffect(() => {
    const newKeysString = draftEntry.keys.join(', ');
    setKeysInput((prev) => (prev !== newKeysString ? newKeysString : prev));
  }, [draftEntry.keys]);

  React.useEffect(() => {
    const next = (draftEntry.secondary_keys || []).join(', ');
    setSecondaryKeysInput((prev) => (prev !== next ? next : prev));
  }, [draftEntry.secondary_keys]);

  // Glance stats only while Options is open (avoids O(n²) rebuilds on every
  // keystroke when the panel is collapsed).
  const entriesForGraph = useMemo(
    () => (isOptionsOpen ? mergeEntryDraft(allEntries, draftEntry) : null),
    [allEntries, draftEntry, isOptionsOpen],
  );
  const recursionGraph = useMemo(
    () => (entriesForGraph ? buildRecursionGraph(entriesForGraph) : null),
    [entriesForGraph],
  );
  const egoStats = useMemo(
    () =>
      recursionGraph
        ? getEgoStats(recursionGraph, draftEntry.id)
        : { triggers: 0, triggeredBy: 0 },
    [recursionGraph, draftEntry.id],
  );

  useEffect(() => {
    if (!isOptionsOpen) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onOptionsOpenChange(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isOptionsOpen, onOptionsOpenChange]);

  const handleAbortGeneration = () => {
    tearDownKeyGeneration();
    if (isMountedRef.current) {
      setGeneratingKeys(false);
    }
  };

  const handleGenerateKeys = async () => {
    if (generatingKeys) {
      handleAbortGeneration();
      return;
    }
    if (!draftEntry.content.trim()) return;

    const generation = ++keyGenGenerationRef.current;
    const isCurrent = () =>
      isMountedRef.current && generation === keyGenGenerationRef.current;

    setGeneratingKeys(true);
    const contentSnapshot = draftEntry.content;
    const effectiveConfig = resolveConfigForOperation(aiConfig, 'instruct', promptModels);
    aiServiceRef.current = new AIService(effectiveConfig, samplerSettings, promptSettings);

    timeoutRef.current = setTimeout(() => {
      if (generation === keyGenGenerationRef.current) {
        handleAbortGeneration();
      }
    }, 15000);

    try {
      let context = await Promise.resolve(getContextContent(contextSectionIds));
      let result;
      try {
        const service = aiServiceRef.current;
        if (!service || !isCurrent()) return;
        result = await service.instructText(
          contentSnapshot,
          'Generate 2-5 comma-separated trigger keywords/keys that would cause this lorebook entry to activate. Output ONLY the comma-separated keywords, nothing else.',
          context,
        );
      } finally {
        context = [];
      }

      if (!isCurrent()) return;

      clearKeyGenTimeout();

      const parsedKeys = result.content
        .split(',')
        .map((k) => k.trim())
        .filter((k) => k);
      if (parsedKeys.length > 0) {
        // Merge into latest draft so concurrent field edits are not clobbered.
        const prev = draftEntryRef.current;
        const mergedKeys = [...prev.keys];
        for (const key of parsedKeys) {
          if (!mergedKeys.some((k) => k.toLowerCase() === key.toLowerCase())) {
            mergedKeys.push(key);
          }
        }
        const updatedEntry = { ...prev, keys: mergedKeys };
        draftEntryRef.current = updatedEntry;
        setKeysInput(mergedKeys.join(', '));
        setDraftEntry(updatedEntry);
        onPersistUpdate(updatedEntry);
      }
    } catch {
      // Silent fail or aborted
    } finally {
      if (generation === keyGenGenerationRef.current) {
        aiServiceRef.current = null;
        clearKeyGenTimeout();
      }
      if (isCurrent()) {
        setGeneratingKeys(false);
      }
    }
  };

  const handleNameChange = (value: string) => {
    const updatedEntry = { ...draftEntry, name: value };
    setDraftEntry(updatedEntry);
    onPersistUpdate(updatedEntry);
  };
  const handleKeysBlur = () => {
    const parsedKeys = parseKeyList(keysInput);
    const updatedEntry = { ...draftEntry, keys: parsedKeys };
    setDraftEntry(updatedEntry);
    onPersistUpdate(updatedEntry);
  };
  const handleSecondaryKeysBlur = () => {
    const parsedKeys = parseKeyList(secondaryKeysInput);
    const updatedEntry = { ...draftEntry, secondary_keys: parsedKeys };
    setDraftEntry(updatedEntry);
    onPersistUpdate(updatedEntry);
  };
  const handlePositionChange = (value: LorebookPosition) => {
    const restExt = { ...(draftEntry.extensions || {}) };
    delete restExt._st_position;
    const updatedEntry: LorebookEntry = {
      ...draftEntry,
      position: value,
      extensions: restExt,
      depth: value === 'at_depth' ? (draftEntry.depth ?? 4) : draftEntry.depth,
      role: value === 'at_depth' ? (draftEntry.role ?? 0) : draftEntry.role,
    };
    setDraftEntry(updatedEntry);
    onPersistUpdate(updatedEntry);
  };
  const persistPatch = (patch: Partial<LorebookEntry>) => {
    const updatedEntry = { ...draftEntry, ...patch };
    setDraftEntry(updatedEntry);
    onPersistUpdate(updatedEntry);
  };

  return (
    <div className="flex h-full min-h-0 flex-col">
      <div className="flex shrink-0 flex-col gap-2 sm:flex-row sm:items-center">
        <div className="flex min-w-0 flex-1 items-center gap-1.5">
          <FieldLabel
            help={FIELD_HELP.primaryKeys}
            className="mb-0 hidden shrink-0 items-center gap-1 text-xs font-semibold uppercase tracking-wider text-fg-subtle sm:flex"
          >
            Keys
          </FieldLabel>
          <input
            type="text"
            value={keysInput}
            onChange={(e) => setKeysInput(e.target.value)}
            onBlur={handleKeysBlur}
            placeholder="Primary keys, comma separated"
            aria-label="Primary keys"
            className={FIELD_CLASS}
          />
          <button
            type="button"
            onClick={() => void handleGenerateKeys()}
            disabled={!generatingKeys && !draftEntry.content.trim()}
            title={generatingKeys ? 'Stop generation' : 'Generate trigger keys with AI'}
            className={`shrink-0 rounded-lg p-2 transition-colors touch-manipulation ${
              generatingKeys
                ? 'animate-pulse text-danger hover:bg-danger-soft'
                : 'text-fg-subtle hover:bg-hover hover:text-fg disabled:cursor-not-allowed disabled:opacity-40'
            }`}
          >
            {generatingKeys ? (
              <Square className="h-3.5 w-3.5 fill-current" />
            ) : (
              <Sparkles className="h-3.5 w-3.5" />
            )}
          </button>
        </div>
        <div className="flex shrink-0 items-center gap-1.5 kb-open:hidden">
          <ToggleChip
            pressed={draftEntry.enabled}
            onPressedChange={(next) => persistPatch({ enabled: next })}
          >
            Enabled
          </ToggleChip>
          <FieldInfoTip text={FIELD_HELP.enabled} label="About Enabled" />
          <ToggleChip
            pressed={draftEntry.constant ?? false}
            onPressedChange={(next) => persistPatch({ constant: next })}
          >
            Constant
          </ToggleChip>
          <FieldInfoTip text={FIELD_HELP.constant} label="About Constant" />
        </div>
      </div>

      <div className="relative mt-2 flex min-h-0 flex-1 flex-col">
        <div
          ref={editorRef}
          className="relative z-0 min-h-0 w-full flex-1 overflow-hidden rounded-xl border border-border bg-bg shadow-inner"
        />

        {isOptionsOpen && (
          <EntryOptionsPanel
            entry={draftEntry}
            entryTitle={entryName(draftEntry) || `Entry #${draftEntry.id}`}
            secondaryKeysInput={secondaryKeysInput}
            onSecondaryKeysInputChange={setSecondaryKeysInput}
            onSecondaryKeysBlur={handleSecondaryKeysBlur}
            onPatch={persistPatch}
            onPositionChange={handlePositionChange}
            onNameChange={handleNameChange}
            egoStats={egoStats}
            onOpenRecursionMap={onOpenRecursionMap}
            onClose={() => onOptionsOpenChange(false)}
            scrollTopRef={optionsScrollTopRef}
          />
        )}
      </div>

      {payloadPreviewModal}
    </div>
  );
}
