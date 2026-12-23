import React, { useCallback, useRef, useState } from 'react';
import { v4 as uuidv4 } from 'uuid';
import { Copy, Download, Plus, Trash2, Upload } from 'lucide-react';
import type {
  ChatPreset,
  ChatPromptBlock,
  ChatPromptBlockId,
  ChatStyle,
  ChatTextSize,
  ChatWidth,
  ChatWorldInfoSettings,
} from '../../../db/characterTypes';
import { CHAT_PROMPT_SLOTS } from '../../../db/characterTypes';
import { activeChatPreset } from '../../../services/chat/chatPresets';
import {
  buildSillyTavernPreset,
  buildChatPresetExport,
  buildChatPresetExportFilename,
  downloadChatPresetExport,
  findChatPresetConflicts,
  mergeImportedChatPresets,
  parseChatPresetExport,
  uniquePresetName,
  type ChatPresetImportStrategy,
  type PortableChatPreset,
  type SillyTavernImportReport,
} from '../../../services/chat/chatPresetTransfer';
import { ConfirmDialog } from '../../ui/ConfirmDialog';
import { ActivePersona } from '../components/ActivePersona';
import { CharacterNoteEditor } from '../components/CharacterNoteEditor';
import { PromptOrder } from '../components/PromptOrder';
import { SettingsGroup } from '../components/SettingsGroup';
import { SummarySettings } from '../components/SummarySettings';
import { SliderControl } from '../components/SliderControl';
import { SettingsRow } from '../components/SettingsRow';
import { SettingsToggle } from '../components/SettingsToggle';
import { aiConfigLabel, describeAISettings, findSavedPreset } from '../config/aiBaseUrlPresets';
import type { SettingsTabProps } from '../types';

// The app's global focus outline is unlayered, so it outranks Tailwind's; `!` keeps one ring, not two.
const fieldClass =
  'min-h-11 w-full rounded-lg border border-border-strong bg-surface px-3 text-sm text-fg outline-none! focus:ring-2 focus:ring-accent/50 md:min-h-9';
const selectClass =
  'min-h-11 rounded-lg border border-border-strong bg-surface px-3 text-sm font-medium text-fg outline-none! focus:ring-2 focus:ring-accent/50 md:min-h-9';
const textareaClass =
  'w-full resize-y rounded-lg border border-border-strong bg-surface px-3 py-2.5 text-base text-fg outline-none! focus:ring-2 focus:ring-accent/50 sm:text-sm';
type WorldInfoNumberKey = {
  [K in keyof ChatWorldInfoSettings]: ChatWorldInfoSettings[K] extends number ? K : never;
}[keyof ChatWorldInfoSettings];
type WorldInfoToggleKey = {
  [K in keyof ChatWorldInfoSettings]: ChatWorldInfoSettings[K] extends boolean ? K : never;
}[keyof ChatWorldInfoSettings];

const WORLD_INFO_NUMBERS: { key: WorldInfoNumberKey; label: string; min: number; max: number; hint: string }[] = [
  { key: 'scanDepth', label: 'Scan depth', min: 0, max: 1000, hint: 'Messages scanned for keys' },
  { key: 'budgetPercent', label: 'Context budget (%)', min: 1, max: 100, hint: 'Share of the context window' },
  { key: 'budgetCap', label: 'Budget cap (tokens)', min: 0, max: 1_000_000, hint: '0 = no cap' },
  { key: 'maxRecursionSteps', label: 'Max recursion steps', min: 0, max: 100, hint: '0 = unlimited' },
  { key: 'minActivations', label: 'Min activations', min: 0, max: 1000, hint: '0 = off' },
  { key: 'maxDepth', label: 'Max depth', min: 0, max: 1000, hint: '0 = whole chat' },
];

const WORLD_INFO_TOGGLES: { key: WorldInfoToggleKey; label: string }[] = [
  { key: 'alertOnOverflow', label: 'Alert on overflow' },
  { key: 'recursive', label: 'Recursive scan' },
  { key: 'includeNames', label: 'Include names' },
  { key: 'caseSensitive', label: 'Case-sensitive keys' },
  { key: 'matchWholeWords', label: 'Match whole words' },
  { key: 'useGroupScoring', label: 'Use group scoring' },
];

const iconBtnClass =
  'inline-flex min-h-9 min-w-9 items-center justify-center rounded-lg text-fg-muted hover:text-accent hover:bg-accent-soft disabled:opacity-30 disabled:hover:bg-transparent disabled:hover:text-fg-muted transition-colors';

const buttonClass =
  'inline-flex min-h-11 items-center gap-1.5 rounded-lg border border-border-strong px-3 text-sm font-medium text-fg-muted transition-colors hover:text-accent hover:bg-accent-soft md:min-h-9';

/** A labelled text area that spans the row, for long text inside a SettingsGroup. */
const TextBlock: React.FC<{
  id: string;
  label: string;
  value: string;
  rows: number;
  autoSize?: boolean;
  controls?: React.ReactNode;
  enabled: boolean;
  onEnabledChange: (enabled: boolean) => void;
  onChange: (value: string) => void;
}> = ({ id, label, value, rows, autoSize = true, controls, onChange, enabled, onEnabledChange }) => (
  <div id={`${id}-row`} className="scroll-mt-4 px-4 py-3">
    <div className="mb-2 flex items-center gap-2">
      <input
        type="checkbox"
        checked={enabled}
        onChange={(e) => onEnabledChange(e.target.checked)}
        aria-label={`Enable ${label}`}
        className="h-4 w-4 shrink-0 accent-accent"
      />
      <label htmlFor={id} className={controls ? 'sr-only' : `text-sm ${enabled ? 'text-fg' : 'text-fg-muted'}`}>
        {label}
      </label>
      {controls}
      {!enabled && !controls && <span className="text-xs text-fg-subtle">Off</span>}
    </div>
    <textarea id={id} value={value} onChange={(e) => onChange(e.target.value)} rows={rows} className={autoSize ? textareaClass + ' field-sizing-content min-h-18' : textareaClass} />
  </div>
);

type CustomPrompt = NonNullable<ChatPromptBlock['custom']>;

function PromptControls({ id, prompt, onChange, onDelete }: {
  id: ChatPromptBlockId;
  prompt: CustomPrompt;
  onChange: (patch: Partial<CustomPrompt>) => void;
  onDelete: () => void;
}) {
  const [name, setName] = useState<string>();
  return (
    <>
      <input
        id={`prompt-name-${id}`}
        className={`${fieldClass} min-w-0 flex-1`}
        aria-label="Prompt name"
        placeholder="Prompt name"
        value={name ?? prompt.name}
        onChange={(event) => {
          const value = event.target.value;
          setName(value);
          if (value.trim()) onChange({ name: value.trim() });
        }}
        onBlur={() => setName(undefined)}
      />
      <select
        className={`${selectClass} max-w-[40%]`}
        aria-label={`Role for ${prompt.name}`}
        value={prompt.role}
        onChange={(event) => onChange({ role: event.target.value as CustomPrompt['role'] })}
      >
        <option value="system">System</option>
        <option value="user">User</option>
        <option value="assistant">Assistant</option>
      </select>
      <button type="button" className={iconBtnClass} onClick={onDelete} aria-label={`Delete prompt ${prompt.name}`}>
        <Trash2 className="h-4 w-4" />
      </button>
    </>
  );
}

function WorldInfoNumber({ id, value, min, max, className, onChange }: {
  id: string;
  value: number;
  min: number;
  max: number;
  className: string;
  onChange: (value: number) => void;
}) {
  const [text, setText] = useState<string>();
  return (
    <input
      id={id}
      type="number"
      min={min}
      max={max}
      value={text ?? value}
      onChange={(event) => {
        setText(event.target.value);
        if (event.target.value) onChange(Number(event.target.value));
      }}
      onBlur={() => setText(undefined)}
      className={className}
    />
  );
}

function ImportSummary({ details }: { details: SillyTavernImportReport }) {
  const groups = [
    ['Enabled', details.enabled],
    ['Disabled', details.disabled],
    ['Additional prompts and formats', details.extras],
    ['Skipped', details.skipped],
  ] as const;
  return (
    <details className="px-4 py-3 text-sm">
      <summary className="cursor-pointer text-fg">
        <span className="font-medium">SillyTavern prompts imported</span>{' '}
        <span className="ml-2 text-fg-muted">
          {details.enabled.length} enabled · {details.disabled.length} disabled
        </span>
      </summary>
      <div className="mt-3 space-y-3 text-fg-muted">
        <p>Prompt order was preserved. Your provider, API keys, model and sampler settings stayed unchanged.</p>
        {groups.map(([label, items]) => items.length > 0 && (
          <div key={label}>
            <h4 className="mb-1.5 text-xs font-medium text-fg">{label}</h4>
            <ul className="flex flex-wrap gap-1.5">
              {items.map((item, index) => (
                <li key={index} className="rounded-md bg-muted px-2 py-1 text-xs wrap-anywhere">{item}</li>
              ))}
            </ul>
          </div>
        ))}
      </div>
    </details>
  );
}

export const ChatTab: React.FC<SettingsTabProps> = ({ draft, setDraft, helpers, addToast }) => {
  const preset = activeChatPreset(draft.chat);
  const savedAiPresets = draft.ai.customBaseUrlPresets ?? [];
  const currentAiPreset = findSavedPreset(savedAiPresets, draft.ai.baseUrl, draft.ai.modelId);
  const aiInfo = describeAISettings(draft.ai, draft.sampler);
  const [deletePromptId, setDeletePromptId] = useState<ChatPromptBlockId>();
  const deleteTarget = preset.promptOrder.find((block) => block.id === deletePromptId);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [pendingImport, setPendingImport] = useState<{ presets: PortableChatPreset[]; conflicts: string[]; details?: SillyTavernImportReport } | null>(
    null,
  );
  const [report, setReport] = useState<{ presetId: string; details: SillyTavernImportReport }>();
  const fileRef = useRef<HTMLInputElement>(null);
  const showError = useCallback((message: string) => addToast?.('error', message), [addToast]);

  const exportPresets = (presets: ChatPreset[]) => {
    try {
      downloadChatPresetExport(buildChatPresetExport(presets), buildChatPresetExportFilename(presets));
    } catch {
      addToast?.('error', 'Failed to export presets');
    }
  };

  const applyImport = (incoming: PortableChatPreset[], strategy: ChatPresetImportStrategy, details?: SillyTavernImportReport) => {
    const result = mergeImportedChatPresets(draft.chat, incoming, strategy);
    setDraft((prev) => ({ ...prev, chat: result.chat }));
    setReport(details && { presetId: result.chat.activePresetId, details });
    const total = result.added + result.replaced;
    addToast?.(
      'success',
      `Imported ${total} ${total === 1 ? 'preset' : 'presets'}${result.replaced ? ` (${result.replaced} replaced)` : ''}.`,
    );
  };

  const handleImportFile = async (file: File) => {
    try {
      const text = await file.text();
      let parsed: unknown;
      try {
        parsed = JSON.parse(text);
      } catch {
        throw new Error('Could not parse that file as JSON.');
      }
      let details: SillyTavernImportReport | undefined;
      const incoming = parseChatPresetExport(parsed, file.name.replace(/\.json$/i, ''), (value) => { details = value; });
      const conflicts = findChatPresetConflicts(draft.chat.presets, incoming);
      if (conflicts.length > 0) setPendingImport({ presets: incoming, conflicts, details });
      else applyImport(incoming, 'keep-both', details);
    } catch (err) {
      addToast?.('error', err instanceof Error ? err.message : 'Could not read that preset file.');
    } finally {
      if (fileRef.current) fileRef.current.value = '';
    }
  };

  const updatePreset = (patch: Partial<ChatPreset>) => {
    setDraft((prev) => ({
      ...prev,
      chat: {
        ...prev.chat,
        presets: prev.chat.presets.map((p) => (p.id === preset.id ? { ...p, ...patch } : p)),
      },
    }));
  };

  const updateWorldInfo = (key: WorldInfoNumberKey, value: number, min: number, max: number) => {
    if (!Number.isFinite(value)) return;
    const clamped = Math.min(max, Math.max(min, Math.round(value)));
    const worldInfo = { ...preset.worldInfo, [key]: clamped };
    if (clamped && key === 'minActivations') worldInfo.maxRecursionSteps = 0;
    if (clamped && key === 'maxRecursionSteps') worldInfo.minActivations = 0;
    updatePreset({ worldInfo });
  };

  const selectPreset = (id: string) => {
    setDraft((prev) => ({ ...prev, chat: { ...prev.chat, activePresetId: id } }));
  };

  const duplicatePreset = () => {
    const copy: ChatPreset = {
      ...preset,
      id: uuidv4(),
      name: uniquePresetName(`${preset.name} copy`, draft.chat.presets),
      promptOrder: preset.promptOrder.map((b) => ({ ...b })),
    };
    setDraft((prev) => ({
      ...prev,
      chat: { ...prev.chat, presets: [...prev.chat.presets, copy], activePresetId: copy.id },
    }));
  };

  const deletePreset = () => {
    setConfirmDelete(false);
    setDraft((prev) => {
      const presets = prev.chat.presets.filter((p) => p.id !== preset.id);
      if (presets.length === 0) return prev;
      return { ...prev, chat: { ...prev.chat, presets, activePresetId: presets[0].id } };
    });
  };

  const addPrompt = () => {
    const id: ChatPromptBlockId = `custom:${uuidv4()}`;
    const order = preset.promptOrder.slice();
    const history = order.findIndex((block) => block.id === 'history');
    const names = new Set(order.map((block) => block.custom?.name));
    let name = 'Custom prompt';
    for (let n = 2; names.has(name); n++) name = `Custom prompt ${n}`;
    order.splice(history < 0 ? order.length : history, 0, {
      id, enabled: true, custom: { name, role: 'system', content: '' },
    });
    updatePreset({ promptOrder: order });
    requestAnimationFrame(() => {
      const input = document.getElementById(`prompt-name-${id}`);
      if (input instanceof HTMLInputElement) {
        input.scrollIntoView({ block: 'center' });
        input.focus();
        input.select();
      }
    });
  };

  const updateCustom = (id: ChatPromptBlockId, patch: Partial<CustomPrompt>) => {
    updatePreset({
      promptOrder: preset.promptOrder.map((block) => block.id === id && block.custom
        ? { ...block, custom: { ...block.custom, ...patch } }
        : block),
    });
  };

  const toggleBlock = (id: ChatPromptBlockId, enabled: boolean) => {
    updatePreset({
      promptOrder: preset.promptOrder.map((b) => (b.id === id ? { ...b, enabled } : b)),
    });
  };

  return (
    <div className="space-y-6">
      <ConfirmDialog
        open={confirmDelete}
        title="Delete this preset?"
        message={`"${preset.name}" will be deleted.`}
        confirmLabel="Delete"
        variant="danger"
        onConfirm={deletePreset}
        onCancel={() => setConfirmDelete(false)}
      />
      {deleteTarget?.custom && (
        <ConfirmDialog
          open
          title="Delete prompt?"
          message={`Remove “${deleteTarget.custom.name}” and its text from this preset?`}
          confirmLabel="Delete"
          variant="danger"
          onCancel={() => setDeletePromptId(undefined)}
          onConfirm={() => {
            updatePreset({ promptOrder: preset.promptOrder.filter((block) => block.id !== deleteTarget.id) });
            setDeletePromptId(undefined);
          }}
        />
      )}
      {pendingImport && (
        <ConfirmDialog
          open
          title={
            pendingImport.conflicts.length === 1
              ? `Preset "${pendingImport.conflicts[0]}" already exists`
              : `${pendingImport.conflicts.length} presets already exist`
          }
          message="Replace overwrites the preset with the same name. Keep both adds a copy with a new name."
          confirmLabel="Replace"
          secondaryLabel="Keep both"
          onConfirm={() => {
            applyImport(pendingImport.presets, 'replace', pendingImport.details);
            setPendingImport(null);
          }}
          onSecondary={() => {
            applyImport(pendingImport.presets, 'keep-both', pendingImport.details);
            setPendingImport(null);
          }}
          onCancel={() => setPendingImport(null)}
        />
      )}
      <input
        ref={fileRef}
        type="file"
        accept=".json,application/json"
        className="hidden"
        aria-label="Choose a chat preset file"
        onChange={(e) => {
          const file = e.target.files?.[0];
          if (file) void handleImportFile(file);
        }}
      />

      <SettingsGroup id="chat-ai" title="AI" scope="From the AI section">
        <SettingsRow id="chat-ai-preset-row" label="AI preset" htmlFor="chat-ai-preset" wide>
          {savedAiPresets.length > 0 ? (
            <select
              id="chat-ai-preset"
              value={currentAiPreset ? String(savedAiPresets.indexOf(currentAiPreset)) : 'current'}
              onChange={(e) => {
                const picked = savedAiPresets[Number(e.target.value)];
                if (picked) helpers?.selectSavedPreset(picked);
              }}
              className={`${selectClass} w-full`}
            >
              {!currentAiPreset && <option value="current">{aiConfigLabel(draft.ai)}</option>}
              {savedAiPresets.map((p, i) => (
                <option key={`${p.baseUrl}|${p.modelId ?? ''}`} value={i}>
                  {p.label}
                </option>
              ))}
            </select>
          ) : (
            <span className="text-sm text-fg-muted">{aiConfigLabel(draft.ai)}</span>
          )}
        </SettingsRow>
        <SettingsRow id="chat-ai-model-row" label="Model">
          <span className="break-all text-right text-sm text-fg-muted">{aiInfo.model}</span>
        </SettingsRow>
        <SettingsRow id="chat-ai-thinking-row" label="Thinking">
          <span className="text-sm text-fg-muted">{aiInfo.thinking}</span>
        </SettingsRow>
        <SettingsRow id="chat-ai-sampler-row" label="Sampler" description={aiInfo.sampler} />
        {helpers?.openSection && (
          <SettingsRow id="chat-ai-edit-row" label="Change these in the AI section">
            <button type="button" onClick={() => helpers.openSection('ai')} className={buttonClass}>
              Open AI settings
            </button>
          </SettingsRow>
        )}
      </SettingsGroup>

      <ActivePersona draft={draft} setDraft={setDraft} helpers={helpers} />

      <SettingsGroup id="chat-display" title="Display" scope="All presets">
        <SettingsRow id="chat-style-row" label="Message style" htmlFor="chat-style">
          <select
            id="chat-style"
            value={draft.chat.style}
            onChange={(e) =>
              setDraft((prev) => ({ ...prev, chat: { ...prev.chat, style: e.target.value as ChatStyle } }))
            }
            className={selectClass}
          >
            <option value="cv">CharacterVault</option>
            <option value="flat">Flat</option>
            <option value="bubbles">Bubbles</option>
            <option value="document">Document</option>
          </select>
        </SettingsRow>
        <SettingsRow id="chat-text-size-row" label="Text size" htmlFor="chat-text-size">
          <select
            id="chat-text-size"
            value={draft.chat.textSize}
            onChange={(e) =>
              setDraft((prev) => ({ ...prev, chat: { ...prev.chat, textSize: e.target.value as ChatTextSize } }))
            }
            className={selectClass}
          >
            <option value="small">Small</option>
            <option value="default">Default</option>
            <option value="large">Large</option>
            <option value="larger">Larger</option>
          </select>
        </SettingsRow>
        <SettingsRow id="chat-width-row" label="Width" htmlFor="chat-width">
          <select
            id="chat-width"
            value={draft.chat.width}
            onChange={(e) =>
              setDraft((prev) => ({ ...prev, chat: { ...prev.chat, width: e.target.value as ChatWidth } }))
            }
            className={selectClass}
          >
            <option value="narrow">Narrow</option>
            <option value="default">Default</option>
            <option value="wide">Wide</option>
          </select>
        </SettingsRow>
        <SettingsToggle
          trailing
          id="chat-log-to-console"
          label="Log to console"
          description="Includes private messages and lore in the browser console."
          checked={draft.chat.logToConsole}
          onChange={(logToConsole) => setDraft((prev) => ({ ...prev, chat: { ...prev.chat, logToConsole } }))}
        />
        <SettingsToggle
          trailing
          id="chat-enter-to-send"
          label="Enter sends"
          description={draft.chat.enterToSend ? undefined : 'Ctrl+Enter sends.'}
          checked={draft.chat.enterToSend}
          onChange={(checked) => setDraft((prev) => ({ ...prev, chat: { ...prev.chat, enterToSend: checked } }))}
        />
        <SettingsToggle
          trailing
          id="chat-persona-warning"
          label="Warn on persona change"
          description="Ask before sending as a different persona than your earlier messages."
          checked={draft.chat.personaWarning}
          onChange={(checked) => setDraft((prev) => ({ ...prev, chat: { ...prev.chat, personaWarning: checked } }))}
        />
      </SettingsGroup>

      <SettingsGroup
        id="chat-preset"
        title="Preset"
        scope={
          <span className="flex items-center gap-0.5">
            <button type="button" onClick={duplicatePreset} className={iconBtnClass} title="Duplicate preset" aria-label="Duplicate preset">
              <Copy className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={() => exportPresets([preset])}
              className={iconBtnClass}
              title="Export this preset"
              aria-label="Export this preset"
            >
              <Download className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={() => fileRef.current?.click()}
              className={iconBtnClass}
              title="Import presets"
              aria-label="Import presets"
            >
              <Upload className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={() => setConfirmDelete(true)}
              disabled={draft.chat.presets.length <= 1}
              className={iconBtnClass}
              title="Delete preset"
              aria-label="Delete preset"
            >
              <Trash2 className="h-4 w-4" />
            </button>
          </span>
        }
      >
        <SettingsRow id="chat-preset-select-row" label="Active preset" htmlFor="chat-preset-select" wide>
          <select
            id="chat-preset-select"
            value={preset.id}
            onChange={(e) => selectPreset(e.target.value)}
            className={`${selectClass} w-full`}
          >
            {draft.chat.presets.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name.trim() || 'Untitled'}
              </option>
            ))}
          </select>
        </SettingsRow>
        <SettingsRow id="chat-preset-name-row" label="Name" htmlFor="chat-preset-name" wide>
          <input
            id="chat-preset-name"
            value={preset.name}
            onChange={(e) => updatePreset({ name: e.target.value })}
            className={fieldClass}
          />
        </SettingsRow>
        <SettingsRow label="SillyTavern" description="Chat completion prompts only">
          <button type="button" className={buttonClass}
            onClick={() => downloadChatPresetExport(buildSillyTavernPreset(preset), preset.name + '.json')}>
            <Download className="h-4 w-4" /> Export prompts
          </button>
        </SettingsRow>
        {report?.presetId === preset.id && <ImportSummary details={report.details} />}
        {draft.chat.presets.length > 1 && (
          <SettingsRow id="chat-preset-export-all" label="All presets">
            <button type="button" onClick={() => exportPresets(draft.chat.presets)} className={buttonClass}>
              <Download className="h-4 w-4" />
              Export {draft.chat.presets.length}
            </button>
          </SettingsRow>
        )}
      </SettingsGroup>

      <SettingsGroup id="chat-world-info" title="World info" scope="This preset">
        <SettingsRow label="Insertion strategy" description="Global lore comes from attached vault lorebooks." htmlFor="chat-wi-strategy">
          <select id="chat-wi-strategy" className={selectClass} value={preset.worldInfo.insertionStrategy}
            onChange={(e) => updatePreset({ worldInfo: { ...preset.worldInfo,
              insertionStrategy: e.target.value as ChatWorldInfoSettings['insertionStrategy'] } })}>
            <option value="evenly">Sorted evenly</option>
            <option value="character">Character lore first</option>
            <option value="global">Global lore first</option>
          </select>
        </SettingsRow>
        <div className="@container">
          <div className="grid gap-x-4 gap-y-3 px-4 py-3 @min-[20rem]:grid-cols-2 @min-[28rem]:gap-x-6 @min-[43rem]:grid-cols-3">
            {WORLD_INFO_NUMBERS.map(({ key, label, min, max, hint }) => (
              <div key={key} id={`chat-wi-${key}-row`} className="min-w-0">
                <label htmlFor={`chat-wi-${key}`} className="block text-sm text-fg">{label}</label>
                <div className="flex items-center gap-2 @min-[28rem]:gap-3">
                  <div className="min-w-0 flex-1">
                    <SliderControl
                      id={`chat-range-${key}`}
                      label={label}
                      hideLabel
                      hideScale
                      min={min}
                      max={max}
                      step={1}
                      value={preset.worldInfo[key]}
                      onChange={(v) => updateWorldInfo(key, v, min, max)}
                    />
                  </div>
                  <WorldInfoNumber
                    id={`chat-wi-${key}`}
                    min={min}
                    max={max}
                    value={preset.worldInfo[key]}
                    onChange={(v) => updateWorldInfo(key, v, min, max)}
                    className={`${selectClass} ${key === 'budgetCap' ? 'w-22' : 'w-16'} @min-[28rem]:w-24 px-1! text-right tabular-nums md:min-h-8!`}
                  />
                </div>
                {hint && <p className="text-xs text-fg-muted">{hint}</p>}
              </div>
            ))}
          </div>
          <div className="grid border-t border-border @min-[20rem]:grid-cols-2 @max-[28rem]:[&>label]:gap-1 @max-[28rem]:[&>label]:px-3 @min-[43rem]:grid-cols-3">
            {WORLD_INFO_TOGGLES.map(({ key, label }) => (
              <SettingsToggle
                key={key}
                trailing
                id={`chat-wi-${key}-row`}
                checked={preset.worldInfo[key]}
                onChange={(v) => updatePreset({ worldInfo: { ...preset.worldInfo, [key]: v } })}
                label={label}
              />
            ))}
          </div>
        </div>
      </SettingsGroup>

      <SettingsGroup
        id="chat-prompts"
        title="Prompts"
        scope={
          <button type="button" className={buttonClass} onClick={addPrompt}>
            <Plus className="h-4 w-4" /> Add prompt
          </button>
        }
      >
        <TextBlock
          id="chat-system-prompt"
          label="System prompt"
          enabled={preset.promptOrder.some((b) => b.id === 'main' && b.enabled)}
          onEnabledChange={(v) => toggleBlock('main', v)}
          value={preset.systemPrompt}
          rows={4}
          onChange={(v) => updatePreset({ systemPrompt: v })}
        />
        <SettingsToggle
          trailing
          indent
          id="chat-prefer-card-system"
          checked={preset.preferCardSystemPrompt}
          onChange={(v) => updatePreset({ preferCardSystemPrompt: v })}
          label="Use the card's system prompt when it has one"
          description="{{original}} in the card's prompt inserts this one."
        />
        {preset.promptOrder.map(({ id, custom, enabled }, index) => custom && (
          <TextBlock
            key={id}
            id={`chat-custom-${index}`}
            label={`${custom.name} (${custom.role})`}
            enabled={enabled}
            onEnabledChange={(v) => toggleBlock(id, v)}
            controls={!CHAT_PROMPT_SLOTS.has(id) && id !== 'custom:cv-auxiliary' && (
              <PromptControls
                id={id}
                prompt={custom}
                onChange={(patch) => updateCustom(id, patch)}
                onDelete={() => setDeletePromptId(id)}
              />
            )}
            value={custom.content}
            rows={3}
            onChange={(content) => updateCustom(id, { content })}
          />
        ))}
        <TextBlock
          id="chat-post-history"
          label="Post-history instructions"
          enabled={preset.promptOrder.some((b) => b.id === 'postHistory' && b.enabled)}
          onEnabledChange={(v) => toggleBlock('postHistory', v)}
          value={preset.postHistoryPrompt}
          rows={3}
          onChange={(v) => updatePreset({ postHistoryPrompt: v })}
        />
        <SettingsToggle
          trailing
          indent
          id="chat-prefer-card-post-history"
          checked={preset.preferCardPostHistory}
          onChange={(v) => updatePreset({ preferCardPostHistory: v })}
          label="Use the card's post-history instructions when it has them"
          description="{{original}} in the card's instructions inserts these."
        />
        {helpers?.chatCharacterId && (
          <CharacterNoteEditor
            key={helpers.chatCharacterId}
            characterId={helpers.chatCharacterId}
            onError={showError}
          />
        )}
        <TextBlock
          id="chat-continue"
          label="Continue prompt"
          enabled={preset.continueEnabled}
          onEnabledChange={(continueEnabled) => updatePreset({ continueEnabled })}
          value={preset.continuePrompt}
          rows={2}
          onChange={(v) => updatePreset({ continuePrompt: v })}
        />
        <TextBlock
          id="chat-impersonate"
          label="Impersonate prompt"
          enabled={preset.impersonateEnabled}
          onEnabledChange={(impersonateEnabled) => updatePreset({ impersonateEnabled })}
          value={preset.impersonatePrompt}
          rows={3}
          onChange={(v) => updatePreset({ impersonatePrompt: v })}
        />
      </SettingsGroup>

      <SettingsGroup id="chat-prompt-order" title="Prompt order" scope="This preset">
        <PromptOrder
          key={preset.id}
          blocks={preset.promptOrder}
          onReorder={(promptOrder) => updatePreset({ promptOrder })}
          onToggle={toggleBlock}
        />
      </SettingsGroup>

      <SummarySettings draft={draft} setDraft={setDraft} helpers={helpers} />
    </div>
  );
};
