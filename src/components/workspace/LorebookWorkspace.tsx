/**
 * Full-screen workspace for a standalone vault lorebook.
 * Layout: entry list (includes AI context toggles) | editor | optional Orion.
 */

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  Download,
  History,
  Search,
  Send,
  Loader2,
  MessageSquare,
  PanelRight,
  Settings,
} from 'lucide-react';
import { LorebookAgentChat, useAgentChatRequest, useAgentWorking, type AgentToolTarget } from '../../agent';
import { useCharacterContext, useLorebookContext } from '../../context';
import { LorebookEditor } from '../editor/LorebookEditor';
import { LorebookHistoryModal } from '../history/LorebookHistoryModal';
import { FindReplaceModal } from '../editor/FindReplaceModal';
import { showUndoneToast, showUndoRefusedToast, useFindReplace } from '../editor/useFindReplace';
import { sameFindReplaceCard, type FindReplaceCard } from '../../services/findReplace';
import { CharacterSettingsPanel } from '../settings/CharacterSettingsPanel';
import { AIChatPanel } from '../ai/AIChatPanel';
import { ChatModeSwitch } from '../ai/ChatModeSwitch';
import { usePersistedPanelWidth } from '../ai/hooks/usePersistedPanelWidth';
import { LinkedCharactersMenu } from './LinkedCharactersMenu';
import { flushChatSessions } from '../../utils/chatSessionFlush';
import { flushLorebookDraft } from '../editor/lorebook/draftFlush';
import { useEditingLock } from '../../utils/editingLocks';
import { registerPageHideFlush } from '../../utils/pageHideFlush';
import { clearVaultSyncPending, markVaultSyncPending } from '../../utils/pendingLinkedSync';
import { characterDb, mergeLorebookUpdate } from '../../db/CharacterDatabase';
import { bookUpdateInput, lorebookService } from '../../services/LorebookService';
import { estimateEntryTokens } from '../editor/lorebook/utils';
import type {
  CharacterBook,
  CharacterSection,
  CustomContextMeta,
  VaultLorebook,
} from '../../db/characterTypes';
import {
  createEmptyCharacterBook,
  DEFAULT_AGENT_KEEP_EDITS,
  DEFAULT_MACRO_AUTO_CONVERT,
  DEFAULT_SETTINGS,
  EMPTY_CUSTOM_CONTEXT_META,
  normalizeDefaultChatPanel,
  normalizeMacroHighlight,
  normalizeRoleplayHighlight,
} from '../../db/characterTypes';
import { applyMacroHighlightColors } from '../../editor/extensions/macroHighlight';
import { setMacroAutoConvert } from '../../editor/extensions/characterMacroHelper';
import { DEFAULT_FONT_SIZE } from '../../editor/extensions/fontSizeControl';
import { useChatPanelMode } from '../../hooks/useChatPanelMode';
import { useTavernLorebooks } from '../../hooks/useTavernLorebooks';
import { useSaveEditorFontSize } from '../../hooks/useSaveEditorFontSize';
import { activeAgentSkills } from '../../services/agentSkills';
import { characterSettingsService } from '../../services/CharacterSettingsService';
import { applyModelBinding } from '../../services/resolveOperationConfig';
import {
  customContextService,
  formatCustomContextChunk,
} from '../../services/CustomContextService';
import { lorebookAttachmentService } from '../../services/LorebookAttachmentService';
import { snapshotLorebook, saveLorebook } from '../../services/backgroundSaves';
import { carryIntoBookSave, queueSave, registerEditor } from '../../services/itemSaves';
import { lorebookSnapshotService } from '../../services/LorebookSnapshotService';
import { showEphemeralToast } from '../../utils/ephemeralToast';
import { LorebookCover } from '../vault/LorebookCover';

const LINKED_CHARACTER_SYNC_MS = 400;

const DESKTOP_MIN_WIDTH_PX = 1024;

const HEADER_ACTION_CLASS =
  'flex items-center gap-2 px-2 md:px-3 py-2 text-sm font-medium text-fg-muted hover:bg-accent-soft hover:text-accent rounded-xl transition-colors duration-200';

const REQUIRED_FIND_TARGETS = ['book:name'];

function getIsMobileViewport(): boolean {
  if (typeof window === 'undefined') return false;
  return window.matchMedia(`(max-width: ${DESKTOP_MIN_WIDTH_PX - 1}px)`).matches;
}

export function LorebookWorkspace(): React.ReactElement {
  const {
    currentLorebook,
    closeLorebook,
    updateLorebookBook,
    updateLorebook,
    exportLorebook,
  } = useLorebookContext();
  const { settings, refreshSettings, openCharacter } = useCharacterContext();

  const [selectedText, setSelectedText] = useState('');
  const [fontSize, setFontSize] = useState(settings?.ui?.editorFontSize ?? DEFAULT_FONT_SIZE);
  const saveFontSize = useSaveEditorFontSize();
  const [historyOpen, setHistoryOpen] = useState(false);
  const [isSettingsOpen, setIsSettingsOpen] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  useEditingLock(currentLorebook?.id);
  const [titleDraft, setTitleDraft] = useState(currentLorebook?.name ?? '');
  const [isMobile, setIsMobile] = useState(getIsMobileViewport);
  const [isChatOpen, setIsChatOpen] = useState(() => !getIsMobileViewport());
  const defaultChatPanel = normalizeDefaultChatPanel(settings?.ui?.defaultChatPanel);
  const [agentMode, setAgentMode] = useChatPanelMode(
    defaultChatPanel,
    currentLorebook?.id ?? null,
  );
  const agentRunning = useAgentWorking('lorebook', currentLorebook?.id);
  const findReplace = useFindReplace();
  const tavern = useTavernLorebooks();
  const [lorebookFocusEntry, setLorebookFocusEntry] = useState<{ id: number; nonce: number } | null>(
    null,
  );
  const openAgentTarget = useCallback((target: AgentToolTarget) => {
    if (target.type !== 'entry') return;
    setLorebookFocusEntry({ id: target.id, nonce: Date.now() });
  }, []);
  const [customContextMeta, setCustomContextMeta] = useState<CustomContextMeta>({
    ...EMPTY_CUSTOM_CONTEXT_META,
  });
  const openedLorebookIdRef = useRef<string | null>(null);
  const currentLorebookIdRef = useRef<string | null>(currentLorebook?.id ?? null);
  const currentLorebookRef = useRef<VaultLorebook | null>(currentLorebook);
  const titleDraftRef = useRef(titleDraft);
  const pendingSaveRef = useRef<Promise<VaultLorebook | null>>(Promise.resolve(null));
  const unsavedBookRef = useRef<{ lorebookId: string; book: CharacterBook; shownAt?: string } | null>(null);
  const linkedSyncTimerRef = useRef<number | null>(null);
  const linkedSyncGenerationRef = useRef(0);
  const linkedSyncDueRef = useRef<string | null>(null);
  /** The version on screen, which lags behind `currentLorebookRef` right after a background save. */
  const shownAtRef = useRef(currentLorebook?.updatedAt);
  shownAtRef.current = currentLorebook?.updatedAt;
  currentLorebookIdRef.current = currentLorebook?.id ?? null;
  currentLorebookRef.current = currentLorebook;
  titleDraftRef.current = titleDraft;

  const {
    width: chatPanelWidth,
    isDragging: isChatResizing,
    onResizePointerDown: onChatResizePointerDown,
  } = usePersistedPanelWidth({
    storageKey: 'lorebookChatPanelWidth',
    enabled: !isMobile,
  });

  useEffect(() => {
    const mql = window.matchMedia(`(max-width: ${DESKTOP_MIN_WIDTH_PX - 1}px)`);
    let lastMobile: boolean | null = null;

    const apply = (mobile: boolean) => {
      if (lastMobile === mobile) return;
      lastMobile = mobile;
      setIsMobile(mobile);
      // Close on mobile enter; open Orion on desktop enter (user can still hide it)
      setIsChatOpen(!mobile);
    };

    apply(mql.matches);
    const onChange = (event: MediaQueryListEvent) => apply(event.matches);
    mql.addEventListener('change', onChange);
    return () => mql.removeEventListener('change', onChange);
  }, []);

  useAgentChatRequest('lorebook', currentLorebook?.id, useCallback(() => {
    setAgentMode(true);
    setIsChatOpen(true);
  }, [setAgentMode]));

  useEffect(() => {
    setTitleDraft(currentLorebook?.name ?? '');
  }, [currentLorebook?.id, currentLorebook?.name]);

  useEffect(() => {
    const lorebookId = currentLorebook?.id ?? null;
    if (!lorebookId) {
      openedLorebookIdRef.current = null;
      setCustomContextMeta({ ...EMPTY_CUSTOM_CONTEXT_META });
      return;
    }
    if (openedLorebookIdRef.current === lorebookId) return;
    openedLorebookIdRef.current = lorebookId;
    setCustomContextMeta({ ...EMPTY_CUSTOM_CONTEXT_META });
    void customContextService.getMeta(lorebookId, 'lorebook').then((meta) => {
      if (openedLorebookIdRef.current === lorebookId) {
        setCustomContextMeta(meta);
      }
    });
  }, [currentLorebook?.id]);

  // Read from the database: the character editor saves settings without refreshing `settings`
  useEffect(() => {
    let cancelled = false;
    characterSettingsService
      .getSettings()
      .then((stored) => {
        if (cancelled) return;
        setFontSize(stored.ui.editorFontSize ?? DEFAULT_FONT_SIZE);
        setMacroAutoConvert(stored.ui.macroAutoConvert ?? DEFAULT_MACRO_AUTO_CONVERT);
      })
      .catch((error: unknown) => console.error('Failed to load font size:', error));
    return () => {
      cancelled = true;
    };
  }, []);

  const handleFontSizeChange = useCallback(
    (size: number) => {
      setFontSize(size);
      saveFontSize(size);
    },
    [saveFontSize],
  );

  const aiConfig = settings?.ai ?? DEFAULT_SETTINGS.ai;
  const samplerSettings = settings?.sampler ?? DEFAULT_SETTINGS.sampler;
  const promptSettings = settings?.prompts ?? DEFAULT_SETTINGS.prompts;
  const promptModels = settings?.promptModels;
  const agentAiConfig = useMemo(
    () => applyModelBinding(aiConfig, settings?.agentModel),
    [aiConfig, settings?.agentModel],
  );
  const spellcheck = settings?.ui?.spellcheck;
  const markdownImageOpenLinks = settings?.ui?.markdownImageOpenLinks;
  const roleplayHighlight = useMemo(
    () => normalizeRoleplayHighlight(settings?.ui?.roleplayHighlight),
    [settings?.ui?.roleplayHighlight],
  );
  const macroHighlight = useMemo(
    () => normalizeMacroHighlight(settings?.ui?.macroHighlight),
    [settings?.ui?.macroHighlight],
  );

  useEffect(() => {
    applyMacroHighlightColors(macroHighlight);
  }, [macroHighlight]);

  const macroAutoConvert = settings?.ui?.macroAutoConvert ?? DEFAULT_MACRO_AUTO_CONVERT;
  useEffect(() => {
    setMacroAutoConvert(macroAutoConvert);
  }, [macroAutoConvert]);
  const requireAgentReview = settings?.ui?.requireAgentReview ?? false;
  const agentKeepEdits = settings?.ui?.agentKeepEdits ?? DEFAULT_AGENT_KEEP_EDITS;
  const agentSkills = activeAgentSkills(settings);

  const entryCount = currentLorebook?.book?.entries?.length ?? 0;
  const totalTokens = useMemo(() => {
    const entries = currentLorebook?.book?.entries ?? [];
    return entries.reduce((sum, entry) => sum + estimateEntryTokens(entry), 0);
  }, [currentLorebook?.book?.entries]);

  const buildBookContextChunks = useCallback((): string[] => {
    const book = currentLorebook?.book;
    if (!book) return [];
    const chunks: string[] = [];
    const header = `Standalone Lorebook: ${book.name || currentLorebook?.name || 'World Info'}`;
    chunks.push(book.description ? `${header}\n${book.description}` : header);
    for (const entry of book.entries || []) {
      if (entry.extensions?.context_enabled === false) continue;
      if (!entry.enabled) continue;
      const title = entry.comment || entry.name || `Entry ${entry.id}`;
      const keys = entry.keys?.length ? `Keys: ${entry.keys.join(', ')}\n` : '';
      const secondary =
        entry.selective && entry.secondary_keys?.length
          ? `Secondary keys: ${entry.secondary_keys.join(', ')}\n`
          : '';
      chunks.push(`### ${title}\n${keys}${secondary}${entry.content || ''}`);
    }
    return chunks;
  }, [currentLorebook]);

  const resolveBookContextForAI = useCallback(
    async (): Promise<string[]> => {
      const chunks = buildBookContextChunks();
      const lorebookId = currentLorebookIdRef.current;
      if (!lorebookId) return chunks;
      try {
        const customBody = await customContextService.getEnabledContent(lorebookId, 'lorebook');
        if (customBody) {
          chunks.push(formatCustomContextChunk(customBody));
        }
      } catch (error) {
        console.error('Failed to load custom context for AI:', error);
      }
      return chunks;
    },
    [buildBookContextChunks],
  );

  const getContextContent = useCallback(
    (sectionIds: CharacterSection[]): Promise<string[]> => {
      void sectionIds;
      return resolveBookContextForAI();
    },
    [resolveBookContextForAI],
  );

  const getChatContextContent = useCallback(
    async (entryIds: string[]): Promise<string[]> => {
      void entryIds;
      return resolveBookContextForAI();
    },
    [resolveBookContextForAI],
  );

  const setCustomContextEnabled = useCallback(async (enabled: boolean): Promise<void> => {
    const lorebookId = currentLorebookIdRef.current;
    if (!lorebookId) return;

    setCustomContextMeta((prev) => {
      if (prev.charLength === 0) return prev;
      return {
        ...prev,
        enabled,
        updatedAt: new Date().toISOString(),
      };
    });

    try {
      const updated = await customContextService.setEnabled(lorebookId, enabled, 'lorebook');
      if (!updated && openedLorebookIdRef.current === lorebookId) {
        setCustomContextMeta({ ...EMPTY_CUSTOM_CONTEXT_META });
      }
    } catch (error) {
      console.error('Failed to update custom context enabled flag:', error);
      if (openedLorebookIdRef.current === lorebookId) {
        setCustomContextMeta((prev) => {
          if (prev.charLength === 0) return prev;
          return { ...prev, enabled: !enabled };
        });
      }
      throw error;
    }
  }, []);

  const saveCustomContext = useCallback(async (input: {
    content: string;
    enabled: boolean;
  }): Promise<void> => {
    const lorebookId = currentLorebookIdRef.current;
    if (!lorebookId) return;
    try {
      const meta = await customContextService.save(lorebookId, input, 'lorebook');
      if (openedLorebookIdRef.current === lorebookId) {
        setCustomContextMeta(meta);
      }
    } catch (error) {
      console.error('Failed to save custom context:', error);
      throw error;
    }
  }, []);

  const clearCustomContext = useCallback(async (): Promise<void> => {
    const lorebookId = currentLorebookIdRef.current;
    if (!lorebookId) return;
    try {
      await customContextService.clear(lorebookId, 'lorebook');
      if (openedLorebookIdRef.current === lorebookId) {
        setCustomContextMeta({ ...EMPTY_CUSTOM_CONTEXT_META });
      }
    } catch (error) {
      console.error('Failed to clear custom context:', error);
      throw error;
    }
  }, []);

  /** Runs inside the save queue. */
  const syncLinkedCharacters = useCallback(async () => {
    const lorebookId = linkedSyncDueRef.current;
    if (!lorebookId) return;
    if (linkedSyncTimerRef.current !== null) {
      window.clearTimeout(linkedSyncTimerRef.current);
      linkedSyncTimerRef.current = null;
    }
    const generation = linkedSyncGenerationRef.current;
    try {
      const saved = await lorebookService.get(lorebookId);
      if (saved) await lorebookAttachmentService.pushVaultBook(saved);
      if (generation === linkedSyncGenerationRef.current) {
        linkedSyncDueRef.current = null;
        clearVaultSyncPending(lorebookId);
      }
    } catch (error) {
      console.error('Failed to sync lorebook to linked characters:', error);
    }
  }, []);

  const scheduleLinkedSync = useCallback(
    (lorebook: VaultLorebook) => {
      linkedSyncGenerationRef.current += 1;
      linkedSyncDueRef.current = lorebook.id;
      markVaultSyncPending(lorebook.id);
      if (linkedSyncTimerRef.current !== null) {
        window.clearTimeout(linkedSyncTimerRef.current);
      }
      linkedSyncTimerRef.current = window.setTimeout(() => {
        linkedSyncTimerRef.current = null;
        void queueSave(syncLinkedCharacters);
      }, LINKED_CHARACTER_SYNC_MS);
    },
    [syncLinkedCharacters],
  );

  const flushLinkedSync = useCallback(() => queueSave(syncLinkedCharacters), [syncLinkedCharacters]);

  const openLorebookId = currentLorebook?.id;
  useEffect(() => {
    if (!openLorebookId) return;
    return registerEditor({
      type: 'lorebook',
      id: openLorebookId,
      flush: async () => {
        flushLorebookDraft();
        await pendingSaveRef.current;
      },
      syncLinks: syncLinkedCharacters,
      onSaved: (saved) => {
        if (saved.type !== 'lorebook' || currentLorebookRef.current?.id !== saved.item.id) return;
        currentLorebookRef.current = saved.item;
        // An edit still being written is newer than this one.
        pendingSaveRef.current = pendingSaveRef.current.then((edit) =>
          (edit?.id === saved.item.id && edit.updatedAt > saved.item.updatedAt ? edit : saved.item));
      },
    });
  }, [openLorebookId, syncLinkedCharacters]);

  const handleBookChange = useCallback(
    async (book: CharacterBook, shownAt = shownAtRef.current) => {
      const lorebook = currentLorebookRef.current;
      if (!lorebook) return;
      const unsaved = { lorebookId: lorebook.id, book, shownAt };
      unsavedBookRef.current = unsaved;
      setIsSaving(true);
      const save = (async () => {
        try {
          // A page-hide flush calls this and then writes synchronously; yielding keeps this
          // read-then-write from queuing ahead of that write, which unload would abort.
          await Promise.resolve();
          const updated = await updateLorebookBook(lorebook.id, book, shownAt);
          if (unsavedBookRef.current === unsaved) unsavedBookRef.current = null;
          if (updated) {
            scheduleLinkedSync(updated);
          }
          return updated;
        } finally {
          setIsSaving(false);
        }
      })();
      pendingSaveRef.current = save.then(
        (updated) => updated,
        () => currentLorebookRef.current,
      );
      await save;
    },
    [updateLorebookBook, scheduleLinkedSync],
  );

  // The agent can ask after this lorebook was left and another one opened.
  const getAgentBook = useMemo(() => {
    let last = createEmptyCharacterBook();
    return (): CharacterBook => {
      const open = currentLorebookRef.current;
      if (open && open.id === openLorebookId) last = open.book;
      return last;
    };
  }, [openLorebookId]);

  const setAgentBook = useCallback(async (
    build: (latest: CharacterBook) => CharacterBook | null,
  ) => {
    return openLorebookId ? saveLorebook(openLorebookId, build) : false;
  }, [openLorebookId]);

  const getAgentCustomContext = useCallback(async (): Promise<string | null> => {
    if (!openLorebookId) return null;
    return customContextService.getEnabledContent(openLorebookId, 'lorebook');
  }, [openLorebookId]);

  const flushAgentDraft = useCallback(() => {
    flushLorebookDraft();
  }, []);

  const takeAgentSnapshot = useCallback(async () => {
    if (openLorebookId) await snapshotLorebook(openLorebookId);
  }, [openLorebookId]);

  const handleTitleBlur = useCallback(async () => {
    const lorebook = currentLorebookRef.current;
    if (!lorebook) return;
    const next = titleDraftRef.current.trim();
    if (!next || next === lorebook.name) return;
    const updated = await updateLorebook(lorebook.id, {
      name: next,
      book: {
        ...lorebook.book,
        name: next,
      },
    }, lorebook.updatedAt);
    currentLorebookRef.current = updated;
    scheduleLinkedSync(updated);
  }, [updateLorebook, scheduleLinkedSync]);

  const flushPendingLorebook = useCallback(async (): Promise<VaultLorebook | null> => {
    flushLorebookDraft();
    const saved = await pendingSaveRef.current;
    const lorebook = saved ?? currentLorebookRef.current;
    if (!lorebook) return null;
    const nextName = titleDraftRef.current.trim();
    let latest = lorebook;
    if (nextName && nextName !== lorebook.name) {
      latest = await updateLorebook(lorebook.id, {
        name: nextName,
        book: {
          ...lorebook.book,
          name: nextName,
        },
      }, lorebook.updatedAt);
    }
    currentLorebookRef.current = latest;
    await flushLinkedSync();
    return latest;
  }, [updateLorebook, flushLinkedSync]);

  const writeUnsavedLorebookNow = useCallback((): void => {
    const lorebook = currentLorebookRef.current;
    if (!lorebook) return;
    const unsaved = unsavedBookRef.current;
    const book = unsaved?.lorebookId === lorebook.id ? unsaved.book : null;
    const title = titleDraftRef.current.trim();
    const renamed = !!title && title !== (book?.name?.trim() || lorebook.name);
    if (!book && !renamed) return;
    const updatedAt = new Date().toISOString();
    let next = lorebook;
    if (book) {
      next = mergeLorebookUpdate(next, carryIntoBookSave(next.id, bookUpdateInput(book), unsaved?.shownAt), updatedAt);
    }
    if (renamed) next = mergeLorebookUpdate(next, { name: title, book: { ...next.book, name: title } }, updatedAt);
    characterDb.putLorebookBeforeUnload(next);
    markVaultSyncPending(next.id);
  }, []);

  useEffect(() => registerPageHideFlush(() => {
    writeUnsavedLorebookNow();
    void flushPendingLorebook();
  }), [flushPendingLorebook, writeUnsavedLorebookNow]);

  const loadFindReplaceBook = useCallback(async (): Promise<FindReplaceCard | null> => {
    const lorebook = await flushPendingLorebook();
    return lorebook ? { book: lorebook.book } : null;
  }, [flushPendingLorebook]);

  // The header title and book.name are kept in sync, so a replace in the book name renames the lorebook.
  const saveFindReplaceBook = useCallback(
    async (lorebook: VaultLorebook, book: CharacterBook): Promise<VaultLorebook> => {
      const name = book.name?.trim();
      if (name && name !== lorebook.name) {
        const updated = await updateLorebook(lorebook.id, { name, book }, lorebook.updatedAt);
        currentLorebookRef.current = updated;
        scheduleLinkedSync(updated);
        return updated;
      }
      await handleBookChange(book, lorebook.updatedAt);
      return currentLorebookRef.current ?? lorebook;
    },
    [updateLorebook, scheduleLinkedSync, handleBookChange],
  );

  const { showReplacedToast } = findReplace;
  const applyFindReplaceResult = useCallback(
    async (before: FindReplaceCard, after: FindReplaceCard, summary: { count: number; places: number }): Promise<boolean> => {
      const latest = await flushPendingLorebook();
      if (!latest || !before.book || !after.book || !sameFindReplaceCard({ book: latest.book }, before)) return false;
      await lorebookSnapshotService.createFromLorebook(latest, 'replace');
      const saved = await saveFindReplaceBook(latest, after.book);
      const savedCard: FindReplaceCard = { book: saved.book };
      const previousBook = before.book;

      showReplacedToast(summary, async () => {
        const current = await flushPendingLorebook();
        if (!current || current.id !== saved.id || !sameFindReplaceCard({ book: current.book }, savedCard)) {
          showUndoRefusedToast();
          return;
        }
        await saveFindReplaceBook(current, previousBook);
        showUndoneToast();
      });
      return true;
    },
    [flushPendingLorebook, saveFindReplaceBook, showReplacedToast],
  );

  const openFindReplaceTarget = useCallback((targetId: string) => {
    const [kind, key] = targetId.split(':');
    if (kind === 'entry') setLorebookFocusEntry({ id: Number(key), nonce: Date.now() });
  }, []);

  const handleClose = useCallback(async () => {
    try {
      await flushChatSessions();
      await flushPendingLorebook();
    } finally {
      closeLorebook();
    }
  }, [flushPendingLorebook, closeLorebook]);

  const handleOpenLinkedCharacter = useCallback(
    async (characterId: string) => {
      try {
        await flushChatSessions();
        await flushPendingLorebook();
      } finally {
        await openCharacter(characterId);
      }
    },
    [flushPendingLorebook, openCharacter],
  );

  const toggleChat = () => setIsChatOpen((open) => !open);

  const chatModeSwitch = (
    <ChatModeSwitch
      mode={agentMode ? 'agent' : 'orion'}
      onChange={(mode) => setAgentMode(mode === 'agent')}
    />
  );

  if (!currentLorebook) {
    return (
      <div className="flex h-dvh items-center justify-center bg-bg text-fg-muted">
        <Loader2 className="h-6 w-6 animate-spin" />
      </div>
    );
  }

  return (
    <div className="h-dvh w-full flex flex-col bg-bg overflow-hidden">
      <header className="h-16 flex items-center justify-between px-2 sm:px-4 md:px-6 bg-surface/60 backdrop-blur-xl border-b border-border/60 shrink-0 kb-open:[&:not(:focus-within)]:hidden">
        <div className="flex min-w-0 items-center gap-2 sm:gap-3 md:gap-4">
          <button
            type="button"
            onClick={() => void handleClose()}
            className="p-2 text-fg-muted hover:text-accent hover:bg-accent-soft rounded-xl transition-all duration-200 focus:outline-none focus:ring-2 focus:ring-accent active:scale-95 shrink-0"
            title="Back to vault"
          >
            <ArrowLeft className="w-5 h-5" />
          </button>

          <div className="flex items-center gap-2 md:gap-3 min-w-0">
            <div className="relative hidden h-8 w-8 shrink-0 overflow-hidden rounded-lg sm:block md:h-10 md:w-10">
              <LorebookCover id={currentLorebook.id} small />
            </div>
            <div className="min-w-0">
              <input
                type="text"
                value={titleDraft}
                onChange={(e) => setTitleDraft(e.target.value)}
                onBlur={() => void handleTitleBlur()}
                className="w-full max-w-64 truncate bg-transparent font-semibold text-fg text-sm md:text-base outline-none focus:ring-0"
                aria-label="Lorebook name"
              />
              <p className={`text-xs truncate ${agentRunning ? 'block' : 'hidden sm:block'}`}>
                <span className={`text-fg-muted ${agentRunning ? 'hidden sm:inline' : ''}`}>
                  {entryCount} entr{entryCount === 1 ? 'y' : 'ies'}
                  {totalTokens > 0 ? ` · ${totalTokens.toLocaleString()} tokens` : ''}
                  {isSaving ? ' · Saving…' : ''}
                </span>
                {agentRunning ? (
                  <span
                    role="status"
                    aria-live="polite"
                    title="New entries appear when the run finishes. Use Snapshots to roll back."
                    className="text-accent animate-pulse sm:ml-2"
                  >
                    Agent writing
                  </span>
                ) : null}
              </p>
            </div>
          </div>
        </div>

        <div className="flex shrink-0 items-center gap-0.5 sm:gap-1 md:gap-2">
          {isMobile ? (
            <button
              type="button"
              onClick={toggleChat}
              className={`p-2 rounded-lg transition-colors ${
                isChatOpen
                  ? 'bg-accent text-accent-fg'
                  : 'text-fg-muted hover:text-accent hover:bg-accent-soft'
              }`}
              title={isChatOpen ? 'Hide Ask AI Panel' : 'Show Ask AI Panel'}
              aria-pressed={isChatOpen}
            >
              <MessageSquare className="w-4 h-4 md:w-5 md:h-5" />
            </button>
          ) : (
            <button
              type="button"
              onClick={toggleChat}
              className={`hidden lg:flex p-2 rounded-lg transition-colors ${
                isChatOpen
                  ? 'bg-accent text-accent-fg'
                  : 'text-fg-muted hover:text-accent hover:bg-accent-soft'
              }`}
              title={isChatOpen ? 'Hide Ask AI Panel' : 'Show Ask AI Panel'}
              aria-pressed={isChatOpen}
            >
              <PanelRight className="w-4 h-4" />
            </button>
          )}

          <div className="h-6 w-px bg-hover mx-1 hidden sm:block" />

          <LinkedCharactersMenu
            lorebookId={currentLorebook.id}
            onOpenCharacter={handleOpenLinkedCharacter}
          />

          <button
            type="button"
            onClick={findReplace.open}
            className={HEADER_ACTION_CLASS}
            title="Find & Replace (Ctrl+Shift+F)"
          >
            <Search className="w-4 h-4" />
            <span className="hidden md:inline">Find</span>
          </button>
          <button
            type="button"
            onClick={() => {
              void flushPendingLorebook().finally(() => setHistoryOpen(true));
            }}
            className={HEADER_ACTION_CLASS}
            title="Open revisions"
          >
            <History className="w-4 h-4" />
            <span className="hidden md:inline">Snapshots</span>
          </button>
          <button
            type="button"
            onClick={() => setIsSettingsOpen(true)}
            className={HEADER_ACTION_CLASS}
            title="AI Settings"
          >
            <Settings className="w-4 h-4" />
            <span className="hidden md:inline">Settings</span>
          </button>
          <button
            type="button"
            onClick={() => void exportLorebook(currentLorebook.id)}
            disabled={entryCount === 0}
            className={`${HEADER_ACTION_CLASS} disabled:cursor-not-allowed disabled:opacity-50`}
            title="Export SillyTavern JSON"
          >
            <Download className="w-4 h-4" />
            <span className="hidden md:inline">Export</span>
          </button>
          {tavern.connected && (
            <button
              type="button"
              onClick={() => tavern.send(currentLorebook.id, flushPendingLorebook)}
              disabled={entryCount === 0 || tavern.sendingId !== null}
              className={`${HEADER_ACTION_CLASS} disabled:cursor-not-allowed disabled:opacity-50`}
              title="Export to SillyTavern"
              aria-label="Export to SillyTavern"
            >
              {tavern.sendingId ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
              <span className="hidden xl:inline">To SillyTavern</span>
            </button>
          )}
        </div>
      </header>

      {tavern.dialogs}

      {isMobile && isChatOpen && (
        <button
          type="button"
          aria-label="Close Orion"
          className="fixed inset-0 z-30 bg-overlay backdrop-blur-sm lg:hidden"
          onClick={() => setIsChatOpen(false)}
        />
      )}

      <div className="relative flex min-h-0 flex-1 overflow-hidden">
        <main className="flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden">
          <LorebookEditor
            lorebook={currentLorebook.book}
            onChange={(book) => void handleBookChange(book)}
            setSelectedText={setSelectedText}
            contextSectionIds={['lorebook']}
            aiConfig={aiConfig}
            samplerSettings={samplerSettings}
            promptSettings={promptSettings}
            promptModels={promptModels}
            getContextContent={getContextContent}
            activeSection="lorebook"
            fontSize={fontSize}
            onFontSizeChange={handleFontSizeChange}
            characterName={currentLorebook.name}
            spellcheck={spellcheck}
            markdownImageOpenLinks={markdownImageOpenLinks}
            roleplayHighlight={roleplayHighlight}
            focusEntry={lorebookFocusEntry}
            customContext={{
              ownerId: currentLorebook.id,
              meta: customContextMeta,
              onSetEnabled: setCustomContextEnabled,
              onSave: saveCustomContext,
              onClear: clearCustomContext,
            }}
          />
        </main>

        <aside
          className={`
            relative z-40 flex shrink-0 flex-col bg-bg
            max-lg:fixed max-lg:inset-y-0 max-lg:right-0 max-lg:h-dvh max-lg:max-w-[min(24rem,90vw)] max-lg:shadow-2xl
            ${isChatOpen ? 'max-lg:translate-x-0' : 'max-lg:translate-x-full'}
            ${isChatOpen && !isMobile ? 'border-l border-border' : ''}
            ${!isChatOpen && !isMobile ? 'w-0 overflow-hidden opacity-0' : ''}
            ${isChatResizing ? '' : 'transition-all duration-300 ease-in-out'}
          `}
          style={
            !isMobile
              ? { width: isChatOpen ? chatPanelWidth : 0 }
              : isChatOpen
                ? { width: 'min(24rem, 90vw)' }
                : undefined
          }
        >
          {isChatOpen && !isMobile && (
            <div
              role="separator"
              aria-orientation="vertical"
              aria-label="Resize Orion panel"
              title="Drag to resize"
              onPointerDown={onChatResizePointerDown}
              className="absolute bottom-0 left-0 top-0 z-10 -ml-0.5 w-1.5 cursor-col-resize touch-none group max-lg:hidden"
            >
              <div className="absolute inset-y-0 left-1/2 w-0.5 -translate-x-1/2 bg-transparent transition-colors group-hover:bg-accent/60 group-active:bg-accent" />
            </div>
          )}

          {isChatOpen && (
            <div key={currentLorebook.id} className="flex h-full min-h-0 w-full flex-col">
              {agentMode ? (
                <LorebookAgentChat
                  aiConfig={agentAiConfig}
                  samplerSettings={samplerSettings}
                  promptSettings={promptSettings}
                  getBook={getAgentBook}
                  setBook={setAgentBook}
                  getCustomContext={getAgentCustomContext}
                  flushDraft={flushAgentDraft}
                  takeSnapshot={takeAgentSnapshot}
                  chatOwnerType="lorebook"
                  chatOwnerId={currentLorebook.id}
                  customContextIncluded={
                    customContextMeta.enabled && customContextMeta.charLength > 0
                  }
                  customContextCharLength={
                    customContextMeta.enabled ? customContextMeta.charLength : 0
                  }
                  headerLeading={chatModeSwitch}
                  onClose={() => setIsChatOpen(false)}
                  onOpenTarget={openAgentTarget}
                  requireReview={requireAgentReview}
                  keepEdits={agentKeepEdits}
                  skills={agentSkills}
                />
              ) : (
                <AIChatPanel
                  selectedText={selectedText}
                  contextEntryIds={['lorebook']}
                  customContextIncluded={
                    customContextMeta.enabled && customContextMeta.charLength > 0
                  }
                  aiConfig={aiConfig}
                  samplerSettings={samplerSettings}
                  promptSettings={promptSettings}
                  getContextContent={getChatContextContent}
                  onComplete={() => {}}
                  activeSection="lorebook"
                  onClose={() => setIsChatOpen(false)}
                  isMobile={isMobile}
                  chatOwnerType="lorebook"
                  chatOwnerId={currentLorebook.id}
                  headerLeading={chatModeSwitch}
                />
              )}
            </div>
          )}
        </aside>
      </div>

      {historyOpen && (
        <LorebookHistoryModal
          lorebookId={currentLorebook.id}
          onClose={() => setHistoryOpen(false)}
          onFlushPending={flushPendingLorebook}
          onToast={(type, title, message) => {
            showEphemeralToast({ type, title, message, durationMs: 3500 });
          }}
        />
      )}

      <FindReplaceModal
        isOpen={findReplace.isOpen}
        onClose={findReplace.close}
        loadCard={loadFindReplaceBook}
        onApply={applyFindReplaceResult}
        onJump={openFindReplaceTarget}
        prefill={findReplace.prefill}
        requiredTargetIds={REQUIRED_FIND_TARGETS}
      />

      <CharacterSettingsPanel
        isOpen={isSettingsOpen}
        onClose={() => setIsSettingsOpen(false)}
        reloadSettings={refreshSettings}
      />

      <span className="sr-only" aria-hidden>
        {selectedText}
      </span>
    </div>
  );
}
