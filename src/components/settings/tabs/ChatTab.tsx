import React, { useRef, useState } from 'react';
import { v4 as uuidv4 } from 'uuid';
import {
  ArrowDown,
  ArrowUp,
  BookOpen,
  Brain,
  Copy,
  Download,
  Hash,
  ListOrdered,
  MessageCircleMore,
  Percent,
  ScrollText,
  Sliders,
  Thermometer,
  Trash2,
  Upload,
  UserRound,
} from 'lucide-react';
import type {
  ChatPersona,
  ChatPreset,
  ChatReasoningSettings,
  ChatStyle,
  ChatWorldInfoSettings,
  ReasoningEffort,
  SamplerSettings,
} from '../../../db/characterTypes';
import { activeChatPreset, CHAT_BLOCK_LABELS, CHAT_MAX_TOKENS_LIMIT } from '../../../services/chat/chatPresets';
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
import { ContextLengthControl } from '../components/ContextLengthControl';
import { SettingsCard } from '../components/SettingsCard';
import { SettingsToggle } from '../components/SettingsToggle';
import { SliderControl } from '../components/SliderControl';
import type { SettingsTabProps } from '../types';

// The app's global focus outline is unlayered, so it outranks Tailwind's; `!` keeps one ring, not two.
const inputClass =
  'w-full px-3 py-2.5 border border-border-strong rounded-lg bg-surface text-fg text-sm outline-none! focus:ring-2 focus:ring-accent/50';
const compactInputClass =
  'px-2.5 py-1.5 border border-border-strong rounded-lg bg-surface text-fg text-sm outline-none! focus:ring-2 focus:ring-accent/50';
const labelClass = 'block text-sm font-medium text-fg-muted mb-2';
const listClass = 'divide-y divide-border -my-2';
const rowClass = 'py-2.5';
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
  'p-2 rounded-lg text-fg-muted hover:text-accent hover:bg-accent-soft disabled:opacity-30 disabled:hover:bg-transparent disabled:hover:text-fg-muted transition-colors';

const smallIconBtnClass =
  'p-1 rounded-md text-fg-muted hover:text-accent hover:bg-accent-soft disabled:opacity-30 disabled:hover:bg-transparent disabled:hover:text-fg-muted transition-colors';

const linkBtnClass =
  'inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-sm text-fg-muted hover:text-accent hover:bg-accent-soft transition-colors';

export const ChatTab: React.FC<SettingsTabProps> = ({ draft, setDraft, addToast }) => {
  const preset = activeChatPreset(draft.chat);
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

  const updateSampler = <K extends keyof SamplerSettings>(key: K, value: SamplerSettings[K]) => {
    updatePreset({ sampler: { ...preset.sampler, [key]: value } });
  };

  const updateReasoning = (patch: Partial<ChatReasoningSettings>) => {
    updatePreset({ reasoning: { ...preset.reasoning, ...patch } });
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
      sampler: { ...preset.sampler },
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

      <SettingsCard title="Persona" icon={<UserRound className="w-4 h-4 text-fg-muted" />}>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className={labelClass} htmlFor="chat-persona-name">
              Name
            </label>
            <input
              id="chat-persona-name"
              value={draft.chat.persona.name}
              onChange={(e) => updatePersona({ name: e.target.value })}
              placeholder="User"
              className={inputClass}
            />
          </div>
          <div>
            <label className={labelClass} htmlFor="chat-style">
              Message style
            </label>
            <select
              id="chat-style"
              value={draft.chat.style}
              onChange={(e) =>
                setDraft((prev) => ({ ...prev, chat: { ...prev.chat, style: e.target.value as ChatStyle } }))
              }
              className={inputClass}
            >
              <option value="cv">CharacterVault</option>
              <option value="flat">Flat</option>
              <option value="bubbles">Bubbles</option>
              <option value="document">Document</option>
            </select>
          </div>
        </div>
        <label className={`${labelClass} mt-4`} htmlFor="chat-persona-description">
          Description
        </label>
        <textarea
          id="chat-persona-description"
          value={draft.chat.persona.description}
          onChange={(e) => updatePersona({ description: e.target.value })}
          rows={3}
          className={`${inputClass} resize-y`}
        />
      </SettingsCard>

      <section aria-labelledby="chat-preset-heading" className="space-y-4">
        <div className="rounded-xl border border-border bg-surface p-4 sm:p-5 shadow-sm">
          <div className="flex items-center justify-between gap-2 mb-3">
            <h3 id="chat-preset-heading" className="flex items-center gap-2 text-sm font-semibold text-fg">
              <MessageCircleMore className="w-4 h-4 text-fg-muted" />
              Preset
            </h3>
            <div className="flex items-center gap-0.5">
              <button onClick={duplicatePreset} className={iconBtnClass} title="Duplicate preset" aria-label="Duplicate preset">
                <Copy className="w-4 h-4" />
              </button>
              <button
                onClick={() => exportPresets([preset])}
                className={iconBtnClass}
                title="Export this preset"
                aria-label="Export this preset"
              >
                <Download className="w-4 h-4" />
              </button>
              <button
                onClick={() => fileRef.current?.click()}
                className={iconBtnClass}
                title="Import presets"
                aria-label="Import presets"
              >
                <Upload className="w-4 h-4" />
              </button>
              <button
                onClick={() => setConfirmDelete(true)}
                disabled={draft.chat.presets.length <= 1}
                className={iconBtnClass}
                title="Delete preset"
                aria-label="Delete preset"
              >
                <Trash2 className="w-4 h-4" />
              </button>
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
            </div>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className={labelClass} htmlFor="chat-preset-select">
                Active
              </label>
              <select
                id="chat-preset-select"
                value={preset.id}
                onChange={(e) => selectPreset(e.target.value)}
                className={inputClass}
              >
                {draft.chat.presets.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name.trim() || 'Untitled'}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className={labelClass} htmlFor="chat-preset-name">
                Name
              </label>
              <input
                id="chat-preset-name"
                value={preset.name}
                onChange={(e) => updatePreset({ name: e.target.value })}
                className={inputClass}
              />
            </div>
          </div>
          {draft.chat.presets.length > 1 && (
            <button onClick={() => exportPresets(draft.chat.presets)} className={`${linkBtnClass} mt-2 -ml-2.5`}>
              <Download className="w-4 h-4" />
              Export all {draft.chat.presets.length} presets
            </button>
          )}
        </div>

        <div className="ml-3 pl-4 border-l-2 border-border space-y-4">
          <SettingsCard title="Sampler" icon={<Sliders className="w-4 h-4 text-fg-muted" />}>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
              <SliderControl
                id="chat-temperature"
                label="Temperature"
                icon={<Thermometer className="w-4 h-4" />}
                value={preset.sampler.temperature}
                min={0}
                max={2}
                step={0.05}
                onChange={(v) => updateSampler('temperature', v)}
                formatValue={(v) => v.toFixed(2)}
              />
              <SliderControl
                id="chat-topP"
                label="Top P"
                icon={<Percent className="w-4 h-4" />}
                value={preset.sampler.topP}
                min={0}
                max={1}
                step={0.05}
                onChange={(v) => updateSampler('topP', v)}
                formatValue={(v) => v.toFixed(2)}
              />
              <div>
                <SliderControl
                  id="chat-maxTokens"
                  label="Max response tokens"
                  icon={<Hash className="w-4 h-4" />}
                  value={preset.sampler.maxTokens}
                  min={50}
                  max={CHAT_MAX_TOKENS_LIMIT}
                  step={50}
                  onChange={(v) => updateSampler('maxTokens', Math.round(v))}
                  formatValue={(v) => Math.round(v).toString()}
                />
              </div>
              <div>
                <ContextLengthControl
                  key={preset.id}
                  value={preset.sampler.contextLength}
                  onChange={(v) => updateSampler('contextLength', v)}
                  hint="Older messages drop out to fit"
                />
              </div>
            </div>
          </SettingsCard>

          <SettingsCard title="Thinking" icon={<Brain className="w-4 h-4 text-fg-muted" />}>
            <div className={listClass}>
              <div className={rowClass}>
                <SettingsToggle
                  trailing
                  checked={preset.reasoning.request}
                  onChange={(v) => updateReasoning({ request: v })}
                  label="Request thinking"
                />
              </div>
              <div className={`${rowClass} flex items-center justify-between gap-4`}>
                <label
                  htmlFor="chat-reasoning-effort"
                  className={`text-sm ${preset.reasoning.request ? 'text-fg' : 'text-fg-subtle'}`}
                >
                  Effort
                </label>
                <select
                  id="chat-reasoning-effort"
                  value={preset.reasoning.effort}
                  disabled={!preset.reasoning.request}
                  onChange={(e) => updateReasoning({ effort: e.target.value as ReasoningEffort })}
                  className={`${compactInputClass} w-36 disabled:opacity-50`}
                >
                  <option value="minimal">Minimal</option>
                  <option value="low">Low</option>
                  <option value="medium">Medium</option>
                  <option value="high">High</option>
                  <option value="xhigh">Extra high</option>
                  <option value="max">Max</option>
                </select>
              </div>
              <div className={rowClass}>
                <SettingsToggle
                  trailing
                  checked={preset.reasoning.show}
                  onChange={(v) => updateReasoning({ show: v })}
                  label="Show thinking"
                  description="Models that always think are shown either way. Never sent back."
                />
              </div>
            </div>
          </SettingsCard>

          <SettingsCard title="World info" icon={<BookOpen className="w-4 h-4 text-fg-muted" />}>
            <div className={listClass}>
              {WORLD_INFO_NUMBERS.map(({ key, label, min, max, hint }) => (
                <div key={key} className={`${rowClass} flex items-center justify-between gap-4`}>
                  <div className="min-w-0">
                    <label className="text-sm text-fg" htmlFor={`chat-wi-${key}`}>
                      {label}
                    </label>
                    {hint && <p className="text-xs text-fg-muted mt-0.5">{hint}</p>}
                  </div>
                  <input
                    id={`chat-wi-${key}`}
                    type="number"
                    min={min}
                    max={max}
                    value={preset.worldInfo[key]}
                    onChange={(e) =>
                      updateWorldInfo(key, e.target.value === '' ? min : Number(e.target.value), min, max)
                    }
                    className={`${compactInputClass} w-28 text-right tabular-nums`}
                  />
                </div>
              ))}
              {WORLD_INFO_TOGGLES.map(({ key, label }) => (
                <div key={key} className={rowClass}>
                  <SettingsToggle
                    trailing
                    checked={preset.worldInfo[key]}
                    onChange={(v) => updatePreset({ worldInfo: { ...preset.worldInfo, [key]: v } })}
                    label={label}
                  />
                </div>
              ))}
            </div>
          </SettingsCard>

          <SettingsCard title="Prompts" icon={<ScrollText className="w-4 h-4 text-fg-muted" />}>
            <div className="space-y-5">
              <div>
                <label className={labelClass} htmlFor="chat-system-prompt">
                  System prompt
                </label>
                <textarea
                  id="chat-system-prompt"
                  value={preset.systemPrompt}
                  onChange={(e) => updatePreset({ systemPrompt: e.target.value })}
                  rows={4}
                  className={`${inputClass} resize-y`}
                />
                <div className="mt-3">
                  <SettingsToggle
                    checked={preset.preferCardSystemPrompt}
                    onChange={(v) => updatePreset({ preferCardSystemPrompt: v })}
                    label="Use the card's system prompt when it has one"
                    description="{{original}} in the card's prompt inserts this one."
                    stacked
                  />
                </div>
              </div>
              <div>
                <label className={labelClass} htmlFor="chat-post-history">
                  Post-history instructions
                </label>
                <textarea
                  id="chat-post-history"
                  value={preset.postHistoryPrompt}
                  onChange={(e) => updatePreset({ postHistoryPrompt: e.target.value })}
                  rows={3}
                  className={`${inputClass} resize-y`}
                />
                <div className="mt-3">
                  <SettingsToggle
                    checked={preset.preferCardPostHistory}
                    onChange={(v) => updatePreset({ preferCardPostHistory: v })}
                    label="Use the card's post-history instructions when it has them"
                    description="{{original}} in the card's instructions inserts these."
                    stacked
                  />
                </div>
              </div>
              <div className="space-y-5">
                <div>
                  <label className={labelClass} htmlFor="chat-continue">
                    Continue prompt
                  </label>
                  <textarea
                    id="chat-continue"
                    value={preset.continuePrompt}
                    onChange={(e) => updatePreset({ continuePrompt: e.target.value })}
                    rows={2}
                    className={`${inputClass} resize-y`}
                  />
                </div>
                <div>
                  <label className={labelClass} htmlFor="chat-impersonate">
                    Impersonate prompt
                  </label>
                  <textarea
                    id="chat-impersonate"
                    value={preset.impersonatePrompt}
                    onChange={(e) => updatePreset({ impersonatePrompt: e.target.value })}
                    rows={3}
                    className={`${inputClass} resize-y`}
                  />
                </div>
              </div>
            </div>
          </SettingsCard>

          <SettingsCard title="Prompt order" icon={<ListOrdered className="w-4 h-4 text-fg-muted" />}>
            <ol className="space-y-1.5">
              {preset.promptOrder.map((block, index) => (
                <li
                  key={block.id}
                  className={`flex items-center gap-3 rounded-lg border border-border px-3 py-1.5 ${
                    block.enabled ? 'bg-bg' : 'bg-transparent'
                  }`}
                >
                  <span className="w-5 text-xs tabular-nums text-fg-subtle text-right">{index + 1}</span>
                  <input
                    type="checkbox"
                    checked={block.enabled}
                    disabled={block.id === 'history'}
                    onChange={(e) => toggleBlock(index, e.target.checked)}
                    className="w-4 h-4 accent-accent disabled:opacity-40"
                    aria-label={`Include ${CHAT_BLOCK_LABELS[block.id]}`}
                  />
                  <span className={`flex-1 text-sm ${block.enabled ? 'text-fg' : 'text-fg-subtle line-through'}`}>
                    {CHAT_BLOCK_LABELS[block.id]}
                  </span>
                  <button
                    onClick={() => moveBlock(index, -1)}
                    disabled={index === 0}
                    className={smallIconBtnClass}
                    aria-label={`Move ${CHAT_BLOCK_LABELS[block.id]} up`}
                  >
                    <ArrowUp className="w-4 h-4" />
                  </button>
                  <button
                    onClick={() => moveBlock(index, 1)}
                    disabled={index === preset.promptOrder.length - 1}
                    className={smallIconBtnClass}
                    aria-label={`Move ${CHAT_BLOCK_LABELS[block.id]} down`}
                  >
                    <ArrowDown className="w-4 h-4" />
                  </button>
                </li>
              ))}
            </ol>
          </SettingsCard>
        </div>
      </section>
    </div>
  );
};
