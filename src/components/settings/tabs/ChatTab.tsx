import React, { useRef, useState } from 'react';
import { v4 as uuidv4 } from 'uuid';
import { ArrowDown, ArrowUp, Copy, Download, Trash2, Upload } from 'lucide-react';
import type {
  ChatPersona,
  ChatPreset,
  ChatStyle,
  ChatTextSize,
  ChatWidth,
  ChatWorldInfoSettings,
} from '../../../db/characterTypes';
import { activeChatPreset, CHAT_BLOCK_LABELS } from '../../../services/chat/chatPresets';
import {
  buildChatPresetExport,
  buildChatPresetExportFilename,
  downloadChatPresetExport,
  findChatPresetConflicts,
  mergeImportedChatPresets,
  parseChatPresetExport,
  type ChatPresetImportStrategy,
  type PortableChatPreset,
} from '../../../services/chat/chatPresetTransfer';
import { ConfirmDialog } from '../../ui/ConfirmDialog';
import { SettingsGroup } from '../components/SettingsGroup';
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
  { key: 'budgetPercent', label: 'Budget (% of context)', min: 1, max: 100, hint: '' },
  { key: 'budgetCap', label: 'Budget cap (tokens)', min: 0, max: 1_000_000, hint: '0 = no cap' },
  { key: 'maxRecursionSteps', label: 'Max recursion steps', min: 0, max: 100, hint: '0 = unlimited' },
  { key: 'minActivations', label: 'Min activations', min: 0, max: 1000, hint: 'Scans deeper until reached; 0 = off' },
];

const WORLD_INFO_TOGGLES: { key: WorldInfoToggleKey; label: string }[] = [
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
  onChange: (value: string) => void;
}> = ({ id, label, value, rows, autoSize = true, onChange }) => (
  <div id={`${id}-row`} className="scroll-mt-4 px-4 py-3">
    <label htmlFor={id} className="mb-2 block text-sm text-fg">
      {label}
    </label>
    <textarea id={id} value={value} onChange={(e) => onChange(e.target.value)} rows={rows} className={autoSize ? textareaClass + ' field-sizing-content min-h-18' : textareaClass} />
  </div>
);

export const ChatTab: React.FC<SettingsTabProps> = ({ draft, setDraft, helpers, addToast }) => {
  const preset = activeChatPreset(draft.chat);
  const savedAiPresets = draft.ai.customBaseUrlPresets ?? [];
  const currentAiPreset = findSavedPreset(savedAiPresets, draft.ai.baseUrl, draft.ai.modelId);
  const aiInfo = describeAISettings(draft.ai, draft.sampler);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [pendingImport, setPendingImport] = useState<{ presets: PortableChatPreset[]; conflicts: string[] } | null>(
    null,
  );
  const fileRef = useRef<HTMLInputElement>(null);

  const exportPresets = (presets: ChatPreset[]) => {
    try {
      downloadChatPresetExport(buildChatPresetExport(presets), buildChatPresetExportFilename(presets));
    } catch {
      addToast?.('error', 'Failed to export presets');
    }
  };

  const applyImport = (incoming: PortableChatPreset[], strategy: ChatPresetImportStrategy) => {
    const result = mergeImportedChatPresets(draft.chat, incoming, strategy);
    setDraft((prev) => ({ ...prev, chat: mergeImportedChatPresets(prev.chat, incoming, strategy).chat }));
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
      const incoming = parseChatPresetExport(parsed);
      const conflicts = findChatPresetConflicts(draft.chat.presets, incoming);
      if (conflicts.length > 0) setPendingImport({ presets: incoming, conflicts });
      else applyImport(incoming, 'keep-both');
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
    updatePreset({ worldInfo: { ...preset.worldInfo, [key]: clamped } });
  };

  const updatePersona = (patch: Partial<ChatPersona>) => {
    setDraft((prev) => ({ ...prev, chat: { ...prev.chat, persona: { ...prev.chat.persona, ...patch } } }));
  };

  const selectPreset = (id: string) => {
    setDraft((prev) => ({ ...prev, chat: { ...prev.chat, activePresetId: id } }));
  };

  const duplicatePreset = () => {
    const copy: ChatPreset = {
      ...preset,
      id: uuidv4(),
      name: `${preset.name} copy`,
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

  const moveBlock = (index: number, delta: number) => {
    const order = preset.promptOrder.slice();
    const target = index + delta;
    if (target < 0 || target >= order.length) return;
    [order[index], order[target]] = [order[target], order[index]];
    updatePreset({ promptOrder: order });
  };

  const toggleBlock = (index: number, enabled: boolean) => {
    updatePreset({
      promptOrder: preset.promptOrder.map((b, i) => (i === index ? { ...b, enabled } : b)),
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
            applyImport(pendingImport.presets, 'replace');
            setPendingImport(null);
          }}
          onSecondary={() => {
            applyImport(pendingImport.presets, 'keep-both');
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

      <SettingsGroup id="chat-persona" title="Persona" scope="All presets">
        <SettingsRow id="chat-persona-name-row" label="Name" htmlFor="chat-persona-name" wide>
          <input
            id="chat-persona-name"
            value={draft.chat.persona.name}
            onChange={(e) => updatePersona({ name: e.target.value })}
            placeholder="User"
            className={fieldClass}
          />
        </SettingsRow>
        <TextBlock
          id="chat-persona-description"
          label="Description"
          value={draft.chat.persona.description}
          rows={3}
          onChange={(v) => updatePersona({ description: v })}
        />
      </SettingsGroup>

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
          id="chat-enter-to-send"
          label="Enter sends"
          description={draft.chat.enterToSend ? undefined : 'Ctrl+Enter sends.'}
          checked={draft.chat.enterToSend}
          onChange={(checked) => setDraft((prev) => ({ ...prev, chat: { ...prev.chat, enterToSend: checked } }))}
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
        {WORLD_INFO_NUMBERS.map(({ key, label, min, max, hint }) => (
          <SettingsRow
            key={key}
            id={`chat-wi-${key}-row`}
            label={label}
            description={hint || undefined}
            htmlFor={`chat-wi-${key}`}
          >
            <input
              id={`chat-wi-${key}`}
              type="number"
              min={min}
              max={max}
              value={preset.worldInfo[key]}
              onChange={(e) =>
                updateWorldInfo(key, e.target.value === '' ? min : Number(e.target.value), min, max)
              }
              className={`${selectClass} w-28 text-right tabular-nums`}
            />
          </SettingsRow>
        ))}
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
      </SettingsGroup>

      <SettingsGroup id="chat-prompts" title="Prompts" scope="This preset">
        <TextBlock
          id="chat-system-prompt"
          label="System prompt"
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
        <TextBlock
          id="chat-post-history"
          label="Post-history instructions"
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
        <TextBlock
          id="chat-continue"
          label="Continue prompt"
          value={preset.continuePrompt}
          rows={2}
          onChange={(v) => updatePreset({ continuePrompt: v })}
        />
        <TextBlock
          id="chat-impersonate"
          label="Impersonate prompt"
          value={preset.impersonatePrompt}
          rows={3}
          onChange={(v) => updatePreset({ impersonatePrompt: v })}
        />
      </SettingsGroup>

      <SettingsGroup id="chat-prompt-order" title="Prompt order" scope="This preset">
        {preset.promptOrder.map((block, index) => (
          <div key={block.id} className="flex min-h-12 items-center gap-3 py-1.5 pl-4 pr-2">
            <span className="w-5 text-right text-xs tabular-nums text-fg-subtle">{index + 1}</span>
            <input
              type="checkbox"
              checked={block.enabled}
              disabled={block.id === 'history'}
              onChange={(e) => toggleBlock(index, e.target.checked)}
              className="h-4 w-4 accent-accent disabled:opacity-40"
              aria-label={`Include ${CHAT_BLOCK_LABELS[block.id]}`}
            />
            <span className={`flex-1 text-sm ${block.enabled ? 'text-fg' : 'text-fg-subtle line-through'}`}>
              {CHAT_BLOCK_LABELS[block.id]}
            </span>
            <button
              type="button"
              onClick={() => moveBlock(index, -1)}
              disabled={index === 0}
              className={iconBtnClass}
              aria-label={`Move ${CHAT_BLOCK_LABELS[block.id]} up`}
            >
              <ArrowUp className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={() => moveBlock(index, 1)}
              disabled={index === preset.promptOrder.length - 1}
              className={iconBtnClass}
              aria-label={`Move ${CHAT_BLOCK_LABELS[block.id]} down`}
            >
              <ArrowDown className="h-4 w-4" />
            </button>
          </div>
        ))}
      </SettingsGroup>
    </div>
  );
};
