/**
 * @fileoverview Section Editor component with CodeMirror and AI integration.
 * Uses fixed AI toolbar panel in CodeMirror - no floating elements.
 * @module components/editor/SectionEditor
 */

import React, { useCallback } from 'react';
import { useCharacterEditorContext } from '../../context';
import type { CharacterSection } from '../../db/characterTypes';
import { CHARACTER_SECTIONS } from '../../db/characterTypes';
import { GreetingsEditor } from './GreetingsEditor';
import { LorebookEditor } from './LorebookEditor';
import { CreatorNotesPreviewModal } from './CreatorNotesPreviewModal';
import { CreatorNotesPreviewPane } from './CreatorNotesPreviewPane';
import { DEFAULT_SPLIT_RATIO, useCreatorNotesPreviewPrefs } from './useCreatorNotesPreviewPrefs';
import { SplitDivider } from './SplitDivider';
import { CreatorNotesSnippetMenu } from './CreatorNotesSnippetMenu';
import { padSnippetForInsert, type CreatorNotesSnippet } from './creatorNotesSnippets';
import { EditorView } from '@codemirror/view';
import { Columns2, Eye } from 'lucide-react';
import { defaultToolbarActions, useAIEditor } from '../../hooks';
import { creatorNotesExtensions, formatCreatorNotesCssInView } from '../../editor/extensions';
import type { ToolbarActionConfig } from '../../editor/extensions';
import { estimateTokens } from '../../services/AIService';
import { mergeLorebookEntries } from '../../services/LorebookAttachmentService';
import {
  recallEditorEntry,
  recallEditorGreeting,
  rememberEditorEntry,
  rememberEditorGreeting,
} from '../../utils/editorEntry';
import { isImeComposing } from '../../utils/imeComposing';
import { formatBytes, measureCreatorNotes } from '../../utils/creatorNotesSize';
import { json } from '@codemirror/lang-json';
import type { Extension } from '@codemirror/state';
import { VAULT_LABEL_MAX } from '../../utils/vaultLabel';

const CREATOR_NOTES_TOOLBAR_ACTIONS: ToolbarActionConfig[] = [
  ...defaultToolbarActions,
  {
    id: 'format-css',
    label: 'Format',
    title: 'Format the CSS inside <style> blocks (markup is left as is)',
    onClick: formatCreatorNotesCssInView,
  },
];

interface SectionEditorProps {
  section: CharacterSection;
  focusEntry?: { id: number; nonce: number } | null;
  /** Select this greeting (0-based) when nonce changes (Agent tool-line navigation). */
  focusGreeting?: { index: number; nonce: number } | null;
  /** Start the lorebook on the entry it was left on. */
  restoreEntry?: boolean;
}

interface MinimalSectionHeaderProps {
  label?: string;
  description?: string;
}

const shortFieldClass =
  'w-full rounded-xl border px-4 py-3 text-base outline-none transition-all focus:ring-2 border-border bg-surface text-fg placeholder:text-fg-subtle focus:border-border-strong focus:ring-accent/20';

interface NameFieldEditorProps extends MinimalSectionHeaderProps {
  value: string;
  children?: React.ReactNode;
  onChange: (value: string) => void;
}

function VaultLabelField({ initial, onChange }: { initial: string; onChange: (value: string) => void }): React.ReactElement {
  const [draft, setDraft] = React.useState(initial);
  return (
    <div className="mt-6">
      <label htmlFor="vault-label" className="block text-sm font-medium text-fg">Vault label</label>
      <p id="vault-label-hint" className="mb-2 text-sm text-fg-muted">Only in CharacterVault. Never exported.</p>
      <input
        id="vault-label"
        type="text"
        value={draft}
        maxLength={VAULT_LABEL_MAX}
        onChange={(event) => {
          setDraft(event.target.value);
          onChange(event.target.value);
        }}
        aria-describedby="vault-label-hint"
        autoComplete="off"
        className={shortFieldClass}
        placeholder="Main, Shy version…"
      />
    </div>
  );
}

interface TagsFieldEditorProps extends MinimalSectionHeaderProps {
  tags: string[];
  onChange: (tags: string[]) => void;
}

function MinimalSectionHeader({ label, description }: MinimalSectionHeaderProps): React.ReactElement {
  return (
    <div className="mb-4 shrink-0">
      <h2 className="text-xl font-bold text-fg">
        {label}
      </h2>
      {description && (
        <p className="text-sm text-fg-muted">
          {description}
        </p>
      )}
    </div>
  );
}

function NameFieldEditor({ value, onChange, label, description, children }: NameFieldEditorProps): React.ReactElement {
  const [draftName, setDraftName] = React.useState(value);

  React.useEffect(() => {
    setDraftName(value);
  }, [value]);

  const handleChange = React.useCallback((event: React.ChangeEvent<HTMLInputElement>) => {
    const nextValue = event.target.value;
    setDraftName(nextValue);
    onChange(nextValue);
  }, [onChange]);

  return (
    <div className="h-full flex flex-col min-h-0 overflow-hidden animate-fade-in-slow">
      <MinimalSectionHeader label={label} description={description} />
      <input
        type="text"
        value={draftName}
        onChange={handleChange}
        className={shortFieldClass}
        placeholder="Character name"
      />
      {children}
    </div>
  );
}

function splitTagInput(value: string): string[] {
  return value
    .split(',')
    .map((tag) => tag.trim())
    .filter(Boolean);
}

function mergeTags(currentTags: string[], incomingTags: string[]): string[] {
  const seen = new Set(currentTags.map((tag) => tag.toLocaleLowerCase()));
  const next = [...currentTags];

  for (const tag of incomingTags) {
    const normalized = tag.toLocaleLowerCase();
    if (seen.has(normalized)) continue;
    seen.add(normalized);
    next.push(tag);
  }

  return next;
}

function TagsFieldEditor({ tags, onChange, label, description }: TagsFieldEditorProps): React.ReactElement {
  const [currentTags, setCurrentTags] = React.useState(tags);
  const [draftTag, setDraftTag] = React.useState('');

  React.useEffect(() => {
    setCurrentTags(tags);
  }, [tags]);

  const persistTags = React.useCallback((nextTags: string[]) => {
    setCurrentTags(nextTags);
    onChange(nextTags);
  }, [onChange]);

  const addTags = React.useCallback((rawValue: string) => {
    const nextTags = mergeTags(currentTags, splitTagInput(rawValue));
    if (nextTags.length !== currentTags.length) {
      persistTags(nextTags);
    }
  }, [currentTags, persistTags]);

  const removeTag = React.useCallback((tagToRemove: string) => {
    persistTags(currentTags.filter((tag) => tag !== tagToRemove));
  }, [currentTags, persistTags]);

  const handleInputChange = React.useCallback((event: React.ChangeEvent<HTMLInputElement>) => {
    const value = event.target.value;
    if (value.includes(',')) {
      addTags(value);
      setDraftTag('');
      return;
    }

    setDraftTag(value);
  }, [addTags]);

  const handleKeyDown = React.useCallback((event: React.KeyboardEvent<HTMLInputElement>) => {
    if (isImeComposing(event)) return;
    if (event.key === 'Enter') {
      event.preventDefault();
      addTags(draftTag);
      setDraftTag('');
      return;
    }

    if (event.key === 'Backspace' && draftTag === '' && currentTags.length > 0) {
      event.preventDefault();
      persistTags(currentTags.slice(0, -1));
    }
  }, [addTags, currentTags, draftTag, persistTags]);

  const handlePaste = React.useCallback((event: React.ClipboardEvent<HTMLInputElement>) => {
    const pastedText = event.clipboardData.getData('text');
    if (!pastedText.includes(',')) return;

    event.preventDefault();
    addTags(pastedText);
    setDraftTag('');
  }, [addTags]);

  return (
    <div className="h-full flex flex-col min-h-0 overflow-hidden animate-fade-in-slow">
      <MinimalSectionHeader label={label} description={description} />
      <div className="flex min-h-28 flex-wrap content-start gap-2 rounded-xl border border-border bg-surface p-3 transition-all focus-within:border-border-strong focus-within:ring-2 focus-within:ring-accent/20">
        {currentTags.map((tag) => (
          <span
            key={tag}
            className="inline-flex h-7 max-w-full items-center gap-1.5 rounded-md border border-accent/25 bg-accent-soft px-2 text-xs font-medium text-accent"
          >
            <span className="truncate">{tag}</span>
            <button
              type="button"
              onClick={() => removeTag(tag)}
              className="rounded-sm text-accent transition-colors hover:text-danger focus:outline-none focus:ring-2 focus:ring-accent/30"
              aria-label={`Remove ${tag}`}
            >
              x
            </button>
          </span>
        ))}
        <input
          type="text"
          value={draftTag}
          onChange={handleInputChange}
          onKeyDown={handleKeyDown}
          onPaste={handlePaste}
          className="min-w-36 flex-1 bg-transparent px-1 py-1 text-sm outline-none text-fg placeholder:text-fg-subtle"
          placeholder={currentTags.length === 0 ? 'Type a tag and press Enter' : 'Add tag'}
        />
      </div>
    </div>
  );
}

/**
 * Get value from character spec based on section
 */
function getSectionValue(character: { data: { spec: { name: string; description: string; personality: string; scenario: string; first_mes: string; mes_example: string; system_prompt: string; post_history_instructions: string; alternate_greetings: string[]; physical_description: string; avatar?: string; creator_notes?: string; creator?: string; character_version?: string; tags?: string[]; }; extensions?: Record<string, unknown> } }, section: CharacterSection): string {
  const spec = character.data.spec;
  switch (section) {
    case 'name':
      return String(spec.name || '');
    case 'description':
      return String(spec.description || '');
    case 'personality':
      return String(spec.personality || '');
    case 'scenario':
      return String(spec.scenario || '');
    case 'first_mes':
      return String(spec.first_mes || '');
    case 'mes_example':
      return String(spec.mes_example || '');
    case 'system_prompt':
      return String(spec.system_prompt || '');
    case 'post_history_instructions':
      return String(spec.post_history_instructions || '');
    case 'alternate_greetings':
      return Array.isArray(spec.alternate_greetings) ? spec.alternate_greetings.join('\n---\n') : '';
    case 'physical_description':
      return String(spec.physical_description || '');
    case 'extensions':
      return JSON.stringify(character.data.extensions || {}, null, 2);
    // V3 spec fields
    case 'avatar':
      return String(spec.avatar || '');
    case 'creator_notes':
      return String(spec.creator_notes || '');
    case 'creator':
      return String(spec.creator || '');
    case 'character_version':
      return String(spec.character_version || '');
    case 'tags':
      return Array.isArray(spec.tags) ? spec.tags.join(', ') : '';
    default:
      return '';
  }
}

/**
 * Section Editor with CodeMirror and AI integration
 * Uses fixed AI toolbar panel at top of editor - no floating elements, no drag needed
 */
export function SectionEditor({ section, focusEntry, focusGreeting, restoreEntry }: SectionEditorProps): React.ReactElement {
  const {
    currentCharacter,
    updateCharacter,
    updateSpecField,
    flushPendingSaves,
    setSelectedText,
    contextSectionIds,
    aiConfig,
    samplerSettings,
    promptSettings,
    promptModels,
    resolveContextForAI,
    activeSection,
    fontSize,
    setFontSize,
    spellcheck,
    markdownImageOpenLinks,
    creatorNotesRemoteWarning,
    roleplayHighlight,
    getLastGreetingIndex,
    rememberGreetingIndex,
    isCreatorNotesDocked,
    rememberCreatorNotesDocked,
  } = useCharacterEditorContext();
  const characterId = currentCharacter?.id;
  const [isPreviewOpen, setIsPreviewOpen] = React.useState(false);
  const [isSplitPreviewOpen, setIsSplitPreviewOpen] = React.useState(
    () => section === 'creator_notes' && !!characterId && isCreatorNotesDocked(characterId),
  );
  const [previewPrefs, updatePreviewPrefs] = useCreatorNotesPreviewPrefs();
  const [liveSplitRatio, setLiveSplitRatio] = React.useState<number | null>(null);
  const splitContainerRef = React.useRef<HTMLDivElement>(null);
  const [extensionsError, setExtensionsError] = React.useState<string | null>(null);

  // Get current value based on section
  const currentValue = React.useMemo(() => {
    if (!currentCharacter) return '';
    return getSectionValue(currentCharacter, section);
  }, [currentCharacter, section]);
  const [livePreviewValue, setLivePreviewValue] = React.useState(currentValue);
  const [liveStatsValue, setLiveStatsValue] = React.useState(currentValue);
  const lastSyncedValueRef = React.useRef(currentValue);
  const lastSectionRef = React.useRef(section);

  React.useEffect(() => {
    setLivePreviewValue(currentValue);
  }, [currentValue]);

  React.useEffect(() => {
    const sectionChanged = lastSectionRef.current !== section;
    lastSectionRef.current = section;
    const previous = lastSyncedValueRef.current;
    lastSyncedValueRef.current = currentValue;
    if (sectionChanged) {
      setLiveStatsValue(currentValue);
      return;
    }
    setLiveStatsValue((prev) => (prev === previous ? currentValue : prev));
  }, [currentValue, section]);

  React.useEffect(() => {
    if (section !== 'creator_notes') setIsPreviewOpen(false);
    setIsSplitPreviewOpen(section === 'creator_notes' && !!characterId && isCreatorNotesDocked(characterId));
  }, [section, characterId, isCreatorNotesDocked]);

  const setDocked = useCallback((docked: boolean) => {
    setIsSplitPreviewOpen(docked);
    if (characterId) rememberCreatorNotesDocked(characterId, docked);
  }, [characterId, rememberCreatorNotesDocked]);

  React.useEffect(() => {
    if (section !== 'extensions') {
      setExtensionsError(null);
    }
  }, [section]);

  // Handle value change
  const handlePersistChange = useCallback((value: string) => {
    if (section === 'image' || section === 'lorebook') return;

    if (section === 'extensions') {
      if (!currentCharacter) return;
      const trimmed = value.trim();
      if (trimmed === '') {
        setExtensionsError(null);
        void updateCharacter({
          data: {
            ...currentCharacter.data,
            extensions: {},
          },
        });
        return;
      }
      try {
        const parsed: unknown = JSON.parse(value);
        if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) {
          setExtensionsError('Extensions must be a JSON object.');
          return;
        }
        setExtensionsError(null);
        void updateCharacter({
          data: {
            ...currentCharacter.data,
            extensions: parsed as Record<string, unknown>,
          },
        });
      } catch (error) {
        setExtensionsError(error instanceof Error ? error.message : 'Invalid JSON.');
      }
      return;
    }

    if (section === 'alternate_greetings') {
      void updateSpecField(section, value.split('\n---\n').filter(g => g.trim()));
    } else if (section === 'tags') {
      // Convert comma-separated string to array, trim whitespace
      void updateSpecField(section, value.split(',').map(t => t.trim()).filter(t => t));
    } else {
      void updateSpecField(section, value);
    }
  }, [section, updateSpecField, currentCharacter, updateCharacter]);

  const handleImmediateChange = useCallback((value: string) => {
    setLiveStatsValue(value);
    if (section === 'creator_notes') {
      setLivePreviewValue(value);
    }
  }, [section]);

  const liveStats = React.useMemo(() => {
    const chars = liveStatsValue.length;
    const trimmed = liveStatsValue.trim();
    const words = trimmed === '' ? 0 : trimmed.split(/\s+/).length;
    const tokens = estimateTokens(liveStatsValue);
    const size = section === 'creator_notes' ? measureCreatorNotes(liveStatsValue) : null;
    return { chars, words, tokens, size };
  }, [liveStatsValue, section]);

  const sectionExtensions = React.useMemo<Extension[] | undefined>(() => {
    if (section === 'creator_notes') return creatorNotesExtensions();
    if (section === 'extensions') return [json()];
    return undefined;
  }, [section]);

  const sectionSpellcheckMode: 'prose' | 'html' | 'json' =
    section === 'creator_notes' ? 'html'
    : section === 'extensions' ? 'json'
    : 'prose';

  // Use the shared AI editor hook
  // Key forces re-initialization when section changes to prevent value mixing.
  // Split preview only changes layout (editor div stays mounted) so undo/focus survive.
  const sectionPlaceholder = React.useMemo(() => {
    const label = CHARACTER_SECTIONS.find(s => s.id === section)?.label ?? 'content';
    return `Write ${label.toLowerCase()}...`;
  }, [section]);
  const { editorRef, payloadPreviewModal } = useAIEditor({
    key: section,
    restoreKey: characterId ? `${characterId}:${section}` : undefined,
    toolbarActions: section === 'creator_notes' ? CREATOR_NOTES_TOOLBAR_ACTIONS : undefined,
    value: currentValue,
    placeholder: sectionPlaceholder,
    onImmediateChange: handleImmediateChange,
    onPersistChange: handlePersistChange,
    setSelectedText,
    aiConfig,
    samplerSettings,
    promptSettings,
    promptModels,
    getContextContent: resolveContextForAI,
    contextSectionIds,
    minHeight: 'clamp(180px, 40vh, 400px)',
    editorStyles: { padding: 'clamp(8px, 2vw, 16px)' },
    isActive: section !== 'image' && section !== 'name' && section !== 'creator' && section !== 'tags' && section !== 'alternate_greetings' && section !== 'lorebook' && !!currentCharacter,
    fontSize,
    onFontSizeChange: setFontSize,
    additionalExtensions: sectionExtensions,
    spellcheck,
    spellcheckMode: sectionSpellcheckMode,
    markdownImageOpenLinks,
    roleplayHighlight,
  });

  // Early return for no character
  if (!currentCharacter) {
    return <div>No character selected</div>;
  }

  const insertSnippet = (snippet: CreatorNotesSnippet) => {
    const editorDom = editorRef.current?.querySelector<HTMLElement>('.cm-editor');
    const view = editorDom ? EditorView.findFromDOM(editorDom) : null;
    if (!view) return;
    const { from, to } = view.state.selection.main;
    const { doc } = view.state;
    const text = padSnippetForInsert(
      snippet.code,
      doc.sliceString(Math.max(0, from - 2), from),
      doc.sliceString(to, Math.min(doc.length, to + 2)),
    );
    view.dispatch({
      changes: { from, to, insert: text },
      selection: { anchor: from + text.length },
      scrollIntoView: true,
      userEvent: 'input.snippet',
    });
    view.focus();
  };

  const sectionMeta = CHARACTER_SECTIONS.find(s => s.id === section);
  const isCreatorNotesSection = section === 'creator_notes';
  const isDocked = isCreatorNotesSection && isSplitPreviewOpen;
  const splitRatio = liveSplitRatio ?? previewPrefs.splitRatio;
  const previewCharName = currentCharacter.data.spec.name || currentCharacter.name;

  if (section === 'name') {
    return (
      <NameFieldEditor
        value={currentValue}
        onChange={(value) => void updateSpecField('name', value)}
        label={sectionMeta?.label}
        description={sectionMeta?.description}
      >
        <VaultLabelField
          key={currentCharacter.id}
          initial={currentCharacter.vaultLabel ?? ''}
          onChange={(vaultLabel) => void updateCharacter({ vaultLabel })}
        />
      </NameFieldEditor>
    );
  }

  if (section === 'creator') {
    return (
      <NameFieldEditor
        value={currentValue}
        onChange={(value) => void updateSpecField('creator', value)}
        label={sectionMeta?.label}
        description={sectionMeta?.description}
      />
    );
  }

  if (section === 'tags') {
    return (
      <TagsFieldEditor
        tags={currentCharacter.data.spec.tags ?? []}
        onChange={(tags) => void updateSpecField('tags', tags)}
        label={sectionMeta?.label}
        description={sectionMeta?.description}
      />
    );
  }

  // Handle image section specially
  if (section === 'image') {
    return (
      <div className="h-full flex items-center justify-center text-fg-muted animate-fade-in-slow">
        <p>Use the Image tab to upload a character image.</p>
      </div>
    );
  }

  // Handle extensions section specially
  if (section === 'extensions') {
    return (
      <div className="h-full flex flex-col min-h-0 overflow-hidden animate-fade-in-slow">
        <div className="mb-4 shrink-0 kb-open:hidden">
          <h2 className="text-xl font-bold text-fg">
            {sectionMeta?.label}
          </h2>
          <p className="text-sm text-fg-muted">
            Extension data (JSON format)
          </p>
          <p className="mt-1 text-xs text-fg-subtle" aria-live="off">
            {liveStats.chars} chars · ~{liveStats.tokens} tokens
          </p>
        </div>
        <div
          ref={editorRef}
          className="flex-1 min-h-0 border border-border rounded-xl overflow-hidden"
        />
        {extensionsError ? (
          <p role="alert" className="mt-2 shrink-0 text-sm text-danger">
            Invalid JSON — changes not saved: {extensionsError}
          </p>
        ) : null}
        {payloadPreviewModal}
      </div>
    );
  }

  // Handle alternate_greetings section specially
  if (section === 'alternate_greetings') {
    const characterId = currentCharacter?.id;
    const restored = restoreEntry && characterId ? recallEditorGreeting(characterId) : undefined;
    return (
      <div className="absolute inset-0 h-full w-full animate-fade-in-slow">
        <GreetingsEditor
          greetings={currentCharacter?.data?.spec?.alternate_greetings || []}
          onChange={(greetings) => void updateSpecField(section, greetings)}
          initialIndex={restored?.id ?? (characterId ? getLastGreetingIndex(characterId) : 0)}
          initialOpen={restored?.open}
          onGreetingViewed={(index, open) => {
            if (!characterId) return;
            rememberGreetingIndex(characterId, index);
            rememberEditorGreeting(characterId, { id: index, open });
          }}
          focusGreeting={focusGreeting}
          selectedText={''}
          setSelectedText={setSelectedText}
          contextSectionIds={contextSectionIds}
          aiConfig={aiConfig}
          samplerSettings={samplerSettings}
          promptSettings={promptSettings}
          promptModels={promptModels}
          getContextContent={resolveContextForAI}
          activeSection={activeSection}
          fontSize={fontSize}
          onFontSizeChange={setFontSize}
          spellcheck={spellcheck}
          markdownImageOpenLinks={markdownImageOpenLinks}
          roleplayHighlight={roleplayHighlight}
        />
      </div>
    );
  }

  // Handle lorebook section specially
  if (section === 'lorebook') {
    return (
      <div className="absolute inset-0 flex h-full w-full flex-col animate-fade-in-slow">
        <div className="min-h-0 flex-1">
          <LorebookEditor
            lorebook={currentCharacter?.data?.characterBook}
            onChange={(lorebook) => {
              void updateCharacter({
                data: {
                  ...currentCharacter.data,
                  characterBook: lorebook,
                },
              });
            }}
            onDelete={() => {
              void updateCharacter({
                data: {
                  ...currentCharacter.data,
                  characterBook: undefined,
                },
              });
            }}
            setSelectedText={setSelectedText}
            contextSectionIds={contextSectionIds}
            aiConfig={aiConfig}
            samplerSettings={samplerSettings}
            promptSettings={promptSettings}
            promptModels={promptModels}
            getContextContent={resolveContextForAI}
            activeSection={activeSection}
            fontSize={fontSize}
            onFontSizeChange={setFontSize}
            characterName={currentCharacter?.name}
            spellcheck={spellcheck}
            markdownImageOpenLinks={markdownImageOpenLinks}
            roleplayHighlight={roleplayHighlight}
            focusEntry={focusEntry}
            initialEntry={restoreEntry && currentCharacter ? recallEditorEntry(currentCharacter.id) : undefined}
            onEntryViewed={(entry) => currentCharacter && rememberEditorEntry(currentCharacter.id, entry)}
            attachment={
              currentCharacter?.id
                ? {
                    characterId: currentCharacter.id,
                    embeddedBook: currentCharacter.data?.characterBook,
                    characterName: currentCharacter.name,
                    onCopyIntoEmbedded: (lorebook, mode) => {
                      // Runs after a confirm; build on the latest card, not this render's copy.
                      void (async () => {
                        const latest = (await flushPendingSaves()) ?? currentCharacter;
                        const current = latest.data.characterBook;
                        await updateCharacter({
                          data: {
                            ...latest.data,
                            characterBook:
                              mode === 'merge' && current
                                ? mergeLorebookEntries(current, lorebook)
                                : lorebook,
                          },
                        }, latest.updatedAt);
                      })();
                    },
                  }
                : undefined
            }
          />
        </div>
      </div>
    );
  }

  return (
    <div className="h-full flex flex-col min-h-0 overflow-hidden animate-fade-in-slow">
      <div className="mb-4 shrink-0 space-y-3 kb-open:hidden">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
          <div className="min-w-0">
            <h2 className="text-xl font-bold text-fg">
              {sectionMeta?.label}
            </h2>
            <p className="text-sm text-fg-muted">
              {sectionMeta?.description}
            </p>
            <p className="mt-1 text-xs text-fg-subtle" aria-live="off">
              {liveStats.chars} chars · {liveStats.words} words · ~{liveStats.tokens} tokens
              {liveStats.size && ` · ${formatBytes(liveStats.size.bytes)}`}
              {liveStats.size && liveStats.size.embeddedImages > 0 && (
                ` · ${liveStats.size.embeddedImages} embedded ${liveStats.size.embeddedImages === 1 ? 'image' : 'images'} (${formatBytes(liveStats.size.embeddedBytes)})`
              )}
            </p>
          </div>

          {section === 'creator_notes' && (
            <div className="flex shrink-0 items-center gap-2">
              <CreatorNotesSnippetMenu onInsert={insertSnippet} />
              <button
                type="button"
                onClick={() => setIsPreviewOpen(true)}
                className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-border bg-surface px-3 py-2 text-sm font-medium text-fg-muted transition-colors hover:bg-accent-soft hover:text-accent"
              >
                <Eye className="h-4 w-4" aria-hidden="true" />
                Preview
              </button>
              <button
                type="button"
                aria-pressed={isSplitPreviewOpen}
                onClick={() => setDocked(!isSplitPreviewOpen)}
                className={`inline-flex items-center justify-center gap-1.5 rounded-lg border px-3 py-2 text-sm font-medium transition-colors ${
                  isSplitPreviewOpen
                    ? 'border-accent bg-accent text-accent-fg hover:opacity-90'
                    : 'border-border bg-surface text-fg-muted hover:bg-accent-soft hover:text-accent max-sm:hidden'
                }`}
              >
                <Columns2 className="h-4 w-4" aria-hidden="true" />
                Dock
              </button>
            </div>
          )}
        </div>
      </div>

      <div
        ref={splitContainerRef}
        className={isDocked ? 'flex flex-1 min-h-0 flex-col lg:flex-row' : 'flex flex-1 min-h-0 flex-col'}
      >
        <div
          ref={editorRef}
          className="flex-1 min-h-0 min-w-0 border border-border rounded-xl overflow-hidden"
          style={isDocked ? { flex: `${splitRatio} 1 0%` } : undefined}
        />

        {isDocked ? (
          <SplitDivider
            containerRef={splitContainerRef}
            ratio={splitRatio}
            label="Resize editor and preview"
            onDrag={setLiveSplitRatio}
            onCommit={(ratio) => {
              updatePreviewPrefs({ splitRatio: ratio });
              setLiveSplitRatio(null);
            }}
          />
        ) : null}

        {isDocked ? (
          <div
            className="min-h-0 min-w-0 overflow-hidden rounded-xl border bg-vault-800 shadow-inner border-border"
            style={{ flex: `${1 - splitRatio} 1 0%` }}
          >
            <CreatorNotesPreviewPane
              content={livePreviewValue}
              charName={previewCharName}
              prefs={previewPrefs}
              onPrefsChange={updatePreviewPrefs}
              onResetSplit={() => updatePreviewPrefs({ splitRatio: DEFAULT_SPLIT_RATIO })}
              showRemoteWarning={creatorNotesRemoteWarning}
              frameClassName="block h-full w-full bg-vault-800"
              emptyClassName="flex h-[calc(100%-41px)] items-center justify-center px-5 py-6 text-center text-sm text-fg-subtle"
            />
          </div>
        ) : null}
      </div>

      {section === 'creator_notes' && (
        <CreatorNotesPreviewModal
          content={livePreviewValue}
          charName={previewCharName}
          prefs={previewPrefs}
          onPrefsChange={updatePreviewPrefs}
          showRemoteWarning={creatorNotesRemoteWarning}
          isOpen={isPreviewOpen}
          onClose={() => setIsPreviewOpen(false)}
          onDock={() => {
            setDocked(true);
            setIsPreviewOpen(false);
          }}
        />
      )}

      {payloadPreviewModal}
    </div>
  );
}

export default SectionEditor;
