/**
 * @fileoverview Settings panel shell — tab registry, draft lifecycle, modal chrome.
 * @module components/settings/CharacterSettingsPanel
 */

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AlertCircle, ChevronLeft, ChevronRight, Loader2, Search, X } from 'lucide-react';
import { ConfirmDialog } from '../ui/ConfirmDialog';
import { SaveStatus } from './components/SaveStatus';
import { SettingsSearchResults } from './components/SettingsSearchResults';
import { ToastContainer } from './components/ToastContainer';
import { useModelCatalog } from './hooks/useModelCatalog';
import { useNanoGPTSignIn } from './hooks/useNanoGPTSignIn';
import { useReloadSettings } from './hooks/useReloadSettings';
import { useSettingsDraft } from './hooks/useSettingsDraft';
import { SETTINGS_TABS } from './registry';
import { searchSettings, type SettingEntry } from './settingsIndex';
import type {
  CharacterSettingsPanelProps,
  SettingsPanelHelpers,
  SettingsTabId,
  ToastNotification,
} from './types';

export function CharacterSettingsPanel({
  isOpen,
  onClose,
  reloadSettings: propReloadSettings,
  initialTab,
  initialGroup,
  chatCharacterId,
}: CharacterSettingsPanelProps): React.ReactElement | null {
  const reloadSettings = useReloadSettings(propReloadSettings);
  const startView = initialTab ? 'section' : 'list';

  const [isVisible, setIsVisible] = useState(false);
  const [isRendered, setIsRendered] = useState(false);
  const [toasts, setToasts] = useState<ToastNotification[]>([]);
  const [activeTab, setActiveTab] = useState<SettingsTabId>(initialTab ?? 'ai');
  const [mobileView, setMobileView] = useState<'list' | 'section'>(startView);
  const [query, setQuery] = useState('');
  const [pendingJump, setPendingJump] = useState<SettingEntry | null>(null);
  const [showClearConfirm, setShowClearConfirm] = useState(false);
  const [isClearing, setIsClearing] = useState(false);
  const [heldClose, setHeldClose] = useState<{ reason: string; then?: () => void } | null>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const contentRef = useRef<HTMLDivElement>(null);
  const navRef = useRef<HTMLElement>(null);
  const backRef = useRef<HTMLButtonElement>(null);
  const closingRef = useRef(false);
  const toastTimeoutsRef = useRef<Map<string, number>>(new Map());

  const addToast = useCallback((type: ToastNotification['type'], message: string) => {
    const id = Math.random().toString(36).substring(7);
    setToasts((prev) => [...prev, { id, type, message }]);
    const timeoutId = window.setTimeout(() => {
      toastTimeoutsRef.current.delete(id);
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 5000);
    toastTimeoutsRef.current.set(id, timeoutId);
  }, []);

  const removeToast = useCallback((id: string) => {
    const timeoutId = toastTimeoutsRef.current.get(id);
    if (timeoutId !== undefined) {
      window.clearTimeout(timeoutId);
      toastTimeoutsRef.current.delete(id);
    }
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const {
    draft,
    setDraft,
    isLoading,
    loadFailed,
    retryLoad,
    isDirty,
    isSaving,
    isEditingText,
    saveError,
    lastSavedAt,
    flush,
    clearAISettings,
  } = useSettingsDraft({
      isOpen,
      reloadSettings,
      addToast,
      panelRef,
    });

  const modelCatalog = useModelCatalog({
    isOpen,
    isLoading,
    draft,
    setDraft,
    addToast,
  });

  const nanoGPT = useNanoGPTSignIn({
    isOpen,
    baseUrl: draft.ai.baseUrl,
    setDraft,
    fetchModelsForUrl: modelCatalog.fetchModelsForUrlRef,
    addToast,
  });

  const requestClose = useCallback(async (then?: () => void) => {
    if (closingRef.current) return;
    closingRef.current = true;
    let reason: string | null;
    try {
      reason = await flush();
    } finally {
      closingRef.current = false;
    }
    if (reason) {
      setHeldClose({ reason, then });
      return;
    }
    onClose();
    then?.();
  }, [flush, onClose]);

  // Reset toasts when panel closes
  useEffect(() => {
    if (isOpen) return;
    setToasts([]);
    setMobileView(startView);
    setQuery('');
    toastTimeoutsRef.current.forEach((timeoutId) => window.clearTimeout(timeoutId));
    toastTimeoutsRef.current.clear();
  }, [isOpen, startView]);

  useEffect(() => {
    const timeouts = toastTimeoutsRef.current;
    return () => {
      timeouts.forEach((timeoutId) => window.clearTimeout(timeoutId));
      timeouts.clear();
    };
  }, []);

  useEffect(() => {
    if (!isOpen) return;

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        void requestClose();
      }
    };

    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, requestClose]);

  const focusNavTab = (id: SettingsTabId) => {
    navRef.current?.querySelector<HTMLElement>(`[data-tab-id="${id}"]`)?.focus();
  };

  const selectTab = (id: SettingsTabId) => {
    setQuery('');
    setActiveTab(id);
    setMobileView('section');
    contentRef.current?.scrollTo({ top: 0 });
    // Back is only visible below md; on desktop this is a no-op and focus stays on the tab.
    requestAnimationFrame(() => backRef.current?.focus());
  };

  const findInContent = (id: string) =>
    contentRef.current?.querySelector<HTMLElement>(`#${CSS.escape(id)}`) ?? null;

  const scrollBehavior = (): ScrollBehavior =>
    window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth';

  const openGroup = (group: HTMLElement) =>
    group.querySelector<HTMLButtonElement>(':scope > div > button[aria-expanded="false"]')?.click();

  const jumpToGroup = (groupId: string) => {
    const target = findInContent(groupId);
    if (!target) return;
    openGroup(target);
    target.scrollIntoView({ behavior: scrollBehavior(), block: 'start' });
  };

  useEffect(() => {
    if (!initialGroup || !isRendered || isLoading || !isOpen) return;
    const group = findInContent(initialGroup);
    group?.scrollIntoView({ block: 'start' });
    group?.querySelector<HTMLElement>('button[aria-pressed="true"]')?.focus({ preventScroll: true });
  }, [initialGroup, isRendered, isLoading, isOpen]);

  const searching = query.trim() !== '';
  const hits = useMemo(() => searchSettings(query, draft), [query, draft]);

  const openHit = (entry: SettingEntry) => {
    setQuery('');
    setActiveTab(entry.section);
    setMobileView('section');
    setPendingJump(entry);
  };

  useEffect(() => {
    if (!pendingJump || isLoading) return;
    const entry = pendingJump;
    const group = findInContent(entry.groupId);
    if (group) openGroup(group);
    // A freshly opened group renders its rows a frame or two later.
    let frame = 0;
    let tries = 0;
    const land = () => {
      const row = findInContent(entry.target ?? entry.id);
      if (!row && group && tries++ < 5) {
        frame = requestAnimationFrame(land);
        return;
      }
      setPendingJump(null);
      const target = row ?? group;
      if (!target) return;
      if (target === group) {
        target.scrollIntoView({ behavior: scrollBehavior(), block: 'start' });
        return;
      }
      target.scrollIntoView({ behavior: scrollBehavior(), block: 'center' });
      target.classList.add('settings-flash');
      window.setTimeout(() => target.classList.remove('settings-flash'), 1600);
    };
    frame = requestAnimationFrame(land);
    return () => cancelAnimationFrame(frame);
  }, [pendingJump, isLoading]);

  const handleSearchKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Escape' && query) {
      e.stopPropagation();
      setQuery('');
    } else if (e.key === 'Enter' && hits[0]) {
      e.preventDefault();
      openHit(hits[0].entry);
    }
  };

  const handleNavKeyDown = (e: React.KeyboardEvent<HTMLElement>) => {
    if (!(e.target as HTMLElement).dataset.tabId) return;
    const ids = SETTINGS_TABS.map((t) => t.id);
    const index = ids.indexOf(activeTab);
    let next: number | null = null;
    if (e.key === 'ArrowDown') next = (index + 1) % ids.length;
    else if (e.key === 'ArrowUp') next = (index - 1 + ids.length) % ids.length;
    else if (e.key === 'Home') next = 0;
    else if (e.key === 'End') next = ids.length - 1;
    if (next === null) return;
    e.preventDefault();
    setActiveTab(ids[next]);
    contentRef.current?.scrollTo({ top: 0 });
    focusNavTab(ids[next]);
  };

  const backToList = () => {
    setMobileView('list');
    requestAnimationFrame(() => focusNavTab(activeTab));
  };

  // Focus trap
  useEffect(() => {
    if (!isOpen || !isRendered || !panelRef.current) return;

    const panel = panelRef.current;
    // Re-query on each Tab: tab content changes while open.
    const getFocusable = () =>
      Array.from(
        panel.querySelectorAll<HTMLElement>(
          'button, input, select, textarea, [tabindex]:not([tabindex="-1"])'
        )
      ).filter((el) => !el.hasAttribute('disabled') && el.getClientRects().length > 0);

    const handleTabKey = (e: KeyboardEvent) => {
      if (e.key !== 'Tab') return;
      const focusable = getFocusable();
      if (focusable.length === 0) return;
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      const active = document.activeElement;

      if (!panel.contains(active)) {
        // Leave dialogs portaled above the panel (confirm, model picker) alone.
        if (active && active !== document.body) return;
        e.preventDefault();
        (e.shiftKey ? last : first).focus();
        return;
      }

      if (e.shiftKey && active === first) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && active === last) {
        e.preventDefault();
        first.focus();
      }
    };

    document.addEventListener('keydown', handleTabKey);
    getFocusable()[0]?.focus();

    return () => document.removeEventListener('keydown', handleTabKey);
  }, [isOpen, isRendered]);

  // Open/close fade animation (timers/rAF always cleaned up on re-run/unmount)
  useEffect(() => {
    if (isOpen) {
      setIsRendered(true);
      const raf = requestAnimationFrame(() => setIsVisible(true));
      return () => cancelAnimationFrame(raf);
    }

    setIsVisible(false);
    const timeoutId = window.setTimeout(() => setIsRendered(false), 300);
    return () => window.clearTimeout(timeoutId);
  }, [isOpen]);

  const handleClearAISettings = async () => {
    setIsClearing(true);
    try {
      await clearAISettings();
      modelCatalog.resetProviderState();
      await reloadSettings();
      addToast('success', 'AI settings cleared. Your characters are safe.');
      setShowClearConfirm(false);
    } catch {
      addToast('error', 'Failed to clear AI settings');
    } finally {
      setIsClearing(false);
    }
  };

  if (!isRendered) return null;

  const helpers: SettingsPanelHelpers = {
    selectedBaseUrlPreset: modelCatalog.selectedBaseUrlPreset,
    isFetchingModels: modelCatalog.isFetchingModels,
    isFetchingModelsForCurrentUrl: modelCatalog.isFetchingModelsForCurrentUrl,
    modelFetchErrorForCurrentUrl: modelCatalog.modelFetchErrorForCurrentUrl,
    modelProviders: modelCatalog.modelProviders,
    isFetchingProviders: modelCatalog.isFetchingProviders,
    supportsProviderSelection: modelCatalog.supportsProviderSelection,
    isSigningIn: nanoGPT.isSigningIn,
    showClearConfirm,
    setShowClearConfirm,
    isClearing,
    fetchModels: modelCatalog.fetchModels,
    modelsByBaseUrl: modelCatalog.modelsByBaseUrl,
    filterModelsForUrl: modelCatalog.filterModelsForUrl,
    isFetchingModelsForUrl: modelCatalog.isFetchingModelsForUrl,
    modelFetchErrorForUrl: modelCatalog.modelFetchErrorForUrl,
    fetchModelsForUrl: modelCatalog.fetchModelsForUrl,
    handleBaseUrlChange: modelCatalog.handleBaseUrlChange,
    handleCustomUrlChange: modelCatalog.handleCustomUrlChange,
    handleApiKeyChange: modelCatalog.handleApiKeyChange,
    handleModelChange: modelCatalog.handleModelChange,
    handleProviderChange: modelCatalog.handleProviderChange,
    selectBuiltinPreset: modelCatalog.selectBuiltinPreset,
    selectSavedPreset: modelCatalog.selectSavedPreset,
    saveCustomPreset: modelCatalog.saveCustomPreset,
    removeCustomPreset: modelCatalog.removeCustomPreset,
    handleClearAISettings,
    startSignIn: nanoGPT.startSignIn,
    openSection: selectTab,
    chatCharacterId,
    openPersonaVault: () =>
      requestClose(() => {
        window.location.hash = '/personas';
      }),
  };

  const activeModule = SETTINGS_TABS.find((t) => t.id === activeTab);
  const ActiveTabComponent = activeModule?.Component;

  return (
    <>
      <ToastContainer toasts={toasts} onRemove={removeToast} />
      <ConfirmDialog
        open={heldClose !== null}
        title="Discard unsaved changes?"
        message={heldClose?.reason ?? ''}
        confirmLabel="Discard"
        cancelLabel="Keep editing"
        variant="danger"
        onCancel={() => setHeldClose(null)}
        onConfirm={() => {
          setHeldClose(null);
          onClose();
          heldClose?.then?.();
        }}
      />

      <div
        className={`fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-overlay backdrop-blur-sm p-0 sm:p-4 transition-opacity duration-300 ${
          isVisible ? 'opacity-100' : 'opacity-0'
        }`}
      >
        <div
          ref={panelRef}
          className={`bg-bg rounded-t-2xl sm:rounded-2xl shadow-2xl w-full max-w-[1080px] h-[min(100dvh,100%)] sm:h-[90vh] max-h-[100dvh] sm:max-h-[90vh] flex flex-col overflow-hidden ring-1 ring-border transition-transform duration-300 scale-100 pb-[env(safe-area-inset-bottom)] ${
            isVisible ? 'scale-100' : 'scale-95'
          }`}
          role="dialog"
          aria-modal="true"
          aria-labelledby="settings-title"
          data-lpignore="true"
          data-1p-ignore="true"
          data-bwignore="true"
          data-form-type="other"
        >
          <div className="flex items-center justify-between gap-2 px-2 sm:px-4 py-1.5 border-b border-border bg-surface shrink-0">
            <div className="flex items-center gap-1 min-w-0">
              {mobileView === 'section' && (
                <button
                  ref={backRef}
                  type="button"
                  onClick={backToList}
                  className="inline-flex min-h-11 min-w-11 shrink-0 items-center justify-center rounded-lg text-fg-muted transition-colors hover:bg-muted hover:text-fg outline-none! focus-visible:ring-2 focus-visible:ring-border-strong md:hidden"
                  aria-label="Back to settings sections"
                >
                  <ChevronLeft className="h-5 w-5" />
                </button>
              )}
              <h2
                id="settings-title"
                className="truncate px-2 text-base font-semibold text-fg"
              >
                {mobileView === 'section' && activeModule ? (
                  <>
                    <span className="md:hidden">{activeModule.label}</span>
                    <span className="hidden md:inline">Settings</span>
                  </>
                ) : (
                  'Settings'
                )}
              </h2>
            </div>
            <button
              type="button"
              onClick={() => void requestClose()}
              className="inline-flex min-h-11 min-w-11 shrink-0 items-center justify-center rounded-lg text-fg-muted transition-colors hover:bg-muted hover:text-fg outline-none! focus-visible:ring-2 focus-visible:ring-border-strong"
              aria-label="Close settings panel"
            >
              <X className="h-5 w-5" />
            </button>
          </div>

          <div className="flex min-h-0 flex-1">
            <nav
              ref={navRef}
              aria-label="Settings sections"
              onKeyDown={handleNavKeyDown}
              className={`${
                mobileView === 'list' ? 'flex' : 'hidden'
              } w-full shrink-0 flex-col gap-0.5 overflow-y-auto bg-bg p-3 md:flex md:w-60 md:border-r md:border-border md:bg-surface md:p-2.5`}
            >
              <div className="relative mb-2 shrink-0">
                <Search
                  className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-fg-muted"
                  aria-hidden
                />
                <input
                  type="search"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  onKeyDown={handleSearchKeyDown}
                  placeholder="Search settings"
                  aria-label="Search settings"
                  aria-controls="settings-content"
                  autoComplete="off"
                  spellCheck={false}
                  className="min-h-11 w-full rounded-lg border border-border-strong bg-bg pl-9 pr-3 text-sm text-fg placeholder:text-fg-subtle outline-none! focus:ring-2 focus:ring-accent/50 md:min-h-9"
                />
              </div>
              {searching && (
                <div className="md:hidden">
                  <SettingsSearchResults
                    query={query}
                    hits={hits}
                    tabs={SETTINGS_TABS}
                    onOpen={openHit}
                  />
                </div>
              )}
              {SETTINGS_TABS.map((tab) => {
                const Icon = tab.icon;
                const isActive = activeTab === tab.id && !searching;
                const hitCount = searching
                  ? hits.filter((hit) => hit.entry.section === tab.id).length
                  : 0;
                return (
                  <React.Fragment key={tab.id}>
                    <button
                      type="button"
                      data-tab-id={tab.id}
                      aria-current={isActive ? 'page' : undefined}
                      aria-controls="settings-content"
                      onClick={() => selectTab(tab.id)}
                      className={`flex min-h-12 w-full shrink-0 items-center gap-3 rounded-lg px-3 text-left text-[15px] text-fg transition-colors hover:bg-hover outline-none! focus-visible:ring-2 focus-visible:ring-accent/50 md:min-h-9 md:text-sm ${
                        isActive ? 'md:bg-hover md:font-medium' : 'md:text-fg-muted md:hover:text-fg'
                      } ${searching ? 'max-md:hidden' : ''} ${searching && hitCount === 0 ? 'opacity-50' : ''}`}
                    >
                      <Icon className="h-4 w-4 shrink-0" />
                      <span className="flex min-w-0 flex-1 flex-col py-1.5 md:py-0">
                        <span className="truncate">{tab.label}</span>
                        {tab.summary && !isLoading && !loadFailed && (
                          <span className="truncate text-xs text-fg-muted md:hidden">
                            {tab.summary(draft)}
                          </span>
                        )}
                      </span>
                      {searching && hitCount > 0 && (
                        <span className="rounded-full bg-accent-soft px-1.5 text-xs font-medium text-accent">
                          {hitCount}
                        </span>
                      )}
                      <ChevronRight className="h-4 w-4 shrink-0 text-fg-muted md:hidden" />
                    </button>
                    {isActive && tab.groups && (
                      <div className="mb-1 hidden flex-col md:flex">
                        {(typeof tab.groups === 'function' ? tab.groups(draft) : tab.groups).map((group) => (
                          <button
                            key={group.id}
                            type="button"
                            onClick={() => jumpToGroup(group.id)}
                            className="flex min-h-7 w-full items-center rounded-md pl-10 pr-3 text-left text-xs text-fg-muted transition-colors hover:bg-hover hover:text-fg outline-none! focus-visible:ring-2 focus-visible:ring-accent/50"
                          >
                            <span className="truncate">{group.label}</span>
                          </button>
                        ))}
                      </div>
                    )}
                  </React.Fragment>
                );
              })}
            </nav>

            <div
              ref={contentRef}
              id="settings-content"
              role="region"
              aria-label={searching ? 'Search results' : activeModule?.label}
              className={`${
                mobileView === 'section' ? 'block' : 'hidden'
              } relative min-h-0 min-w-0 flex-1 overflow-y-auto overscroll-contain bg-bg p-4 [scrollbar-gutter:stable] sm:p-6 md:block`}
            >
              <div className="mx-auto max-w-3xl space-y-4 sm:space-y-6">
                {isLoading && (
                  <div className="flex items-center justify-center py-12">
                    <div className="flex flex-col items-center gap-3">
                      <Loader2 className="w-8 h-8 animate-spin text-fg-muted" />
                      <span className="text-sm text-fg-muted">Loading settings...</span>
                    </div>
                  </div>
                )}

                {!isLoading && loadFailed && (
                  <div className="flex flex-col items-center gap-3 py-12 text-center">
                    <AlertCircle className="h-8 w-8 text-danger" />
                    <p className="text-sm text-fg-muted">
                      Settings could not be loaded. Saving is off so nothing gets overwritten.
                    </p>
                    <button
                      type="button"
                      onClick={retryLoad}
                      className="min-h-11 rounded-lg border border-border-strong bg-surface px-4 py-2.5 text-sm font-medium text-fg transition-colors hover:bg-hover outline-none! focus-visible:ring-2 focus-visible:ring-accent/50"
                    >
                      Try again
                    </button>
                  </div>
                )}

                {!isLoading && !loadFailed && searching && (
                  <SettingsSearchResults
                    query={query}
                    hits={hits}
                    tabs={SETTINGS_TABS}
                    onOpen={openHit}
                  />
                )}

                {!isLoading && !loadFailed && !searching && ActiveTabComponent && (
                  <ActiveTabComponent
                    draft={draft}
                    setDraft={setDraft}
                    helpers={helpers}
                    addToast={addToast}
                  />
                )}
              </div>
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-3 border-t border-border bg-surface px-4 py-2 sm:px-6 sm:py-2.5">
            {!isLoading && !loadFailed ? (
              <SaveStatus
                isDirty={isDirty}
                isSaving={isSaving}
                isEditingText={isEditingText}
                saveError={saveError}
                lastSavedAt={lastSavedAt}
              />
            ) : (
              <div className="flex-1" />
            )}
            <button
              type="button"
              onClick={() => void requestClose()}
              className="min-h-11 shrink-0 rounded-lg bg-accent px-5 py-2.5 text-sm font-medium text-accent-fg transition-opacity hover:opacity-90 outline-none! focus-visible:ring-2 focus-visible:ring-accent/50 sm:min-h-9 sm:px-4 sm:py-1.5"
            >
              Close
            </button>
          </div>
        </div>
      </div>
    </>
  );
}

export default CharacterSettingsPanel;
