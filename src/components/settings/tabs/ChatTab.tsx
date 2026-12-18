import React, { useState } from 'react';
import { v4 as uuidv4 } from 'uuid';
import {
  ArrowDown,
  ArrowUp,
  Copy,
  Hash,
  ListOrdered,
  MessageCircleMore,
  Percent,
  ScrollText,
  Sliders,
  Thermometer,
  Trash2,
} from 'lucide-react';
import type { ChatPreset, SamplerSettings } from '../../../db/characterTypes';
import { activeChatPreset, CHAT_BLOCK_LABELS, CHAT_MAX_TOKENS_LIMIT } from '../../../services/chat/chatPresets';
import { ConfirmDialog } from '../../ui/ConfirmDialog';
import { ContextLengthControl } from '../components/ContextLengthControl';
import { SettingsCard } from '../components/SettingsCard';
import { SettingsToggle } from '../components/SettingsToggle';
import { SliderControl } from '../components/SliderControl';
import type { SettingsTabProps } from '../types';

const inputClass =
  'w-full px-3 py-2.5 border border-border-strong rounded-lg bg-surface text-fg text-sm focus:outline-none focus:ring-2 focus:ring-accent/50';
const iconBtnClass =
  'p-2 rounded-lg text-fg-muted hover:text-accent hover:bg-accent-soft disabled:opacity-30 disabled:hover:bg-transparent disabled:hover:text-fg-muted transition-colors';

export const ChatTab: React.FC<SettingsTabProps> = ({ draft, setDraft }) => {
  const preset = activeChatPreset(draft.chat);
  const [confirmDelete, setConfirmDelete] = useState(false);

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
      chat: { presets: [...prev.chat.presets, copy], activePresetId: copy.id },
    }));
  };

  const deletePreset = () => {
    setConfirmDelete(false);
    setDraft((prev) => {
      const presets = prev.chat.presets.filter((p) => p.id !== preset.id);
      if (presets.length === 0) return prev;
      return { ...prev, chat: { presets, activePresetId: presets[0].id } };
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

      <SettingsCard title="Preset" icon={<MessageCircleMore className="w-4 h-4 text-fg-muted" />}>
        <div className="flex items-center gap-2">
          <select
            value={preset.id}
            onChange={(e) => selectPreset(e.target.value)}
            className={inputClass}
            aria-label="Active chat preset"
          >
            {draft.chat.presets.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name.trim() || 'Untitled'}
              </option>
            ))}
          </select>
          <button onClick={duplicatePreset} className={iconBtnClass} title="Duplicate preset" aria-label="Duplicate preset">
            <Copy className="w-4 h-4" />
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
        </div>
        <label className="block mt-4 text-sm font-medium text-fg-muted mb-2" htmlFor="chat-preset-name">
          Name
        </label>
        <input
          id="chat-preset-name"
          value={preset.name}
          onChange={(e) => updatePreset({ name: e.target.value })}
          className={inputClass}
        />
      </SettingsCard>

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
          <div className="sm:col-span-2">
            <ContextLengthControl
              key={preset.id}
              value={preset.sampler.contextLength}
              onChange={(v) => updateSampler('contextLength', v)}
              hint="Older messages are left out to fit"
            />
          </div>
        </div>
      </SettingsCard>

      <SettingsCard title="Prompts" icon={<ScrollText className="w-4 h-4 text-fg-muted" />}>
        <div className="space-y-5">
          <div>
            <label className="block text-sm font-medium text-fg-muted mb-2" htmlFor="chat-system-prompt">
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
            <label className="block text-sm font-medium text-fg-muted mb-2" htmlFor="chat-post-history">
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
          <div>
            <label className="block text-sm font-medium text-fg-muted mb-2" htmlFor="chat-continue">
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
            <label className="block text-sm font-medium text-fg-muted mb-2" htmlFor="chat-impersonate">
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
      </SettingsCard>

      <SettingsCard title="Prompt order" icon={<ListOrdered className="w-4 h-4 text-fg-muted" />}>
        <ul className="divide-y divide-border">
          {preset.promptOrder.map((block, index) => (
            <li key={block.id} className="flex items-center gap-2 py-2">
              <span className={`flex-1 text-sm ${block.enabled ? 'text-fg' : 'text-fg-subtle line-through'}`}>
                {CHAT_BLOCK_LABELS[block.id]}
              </span>
              <button
                onClick={() => moveBlock(index, -1)}
                disabled={index === 0}
                className={iconBtnClass}
                aria-label={`Move ${CHAT_BLOCK_LABELS[block.id]} up`}
              >
                <ArrowUp className="w-4 h-4" />
              </button>
              <button
                onClick={() => moveBlock(index, 1)}
                disabled={index === preset.promptOrder.length - 1}
                className={iconBtnClass}
                aria-label={`Move ${CHAT_BLOCK_LABELS[block.id]} down`}
              >
                <ArrowDown className="w-4 h-4" />
              </button>
              <input
                type="checkbox"
                checked={block.enabled}
                disabled={block.id === 'history'}
                onChange={(e) => toggleBlock(index, e.target.checked)}
                className="w-4 h-4 accent-accent disabled:opacity-40"
                aria-label={`Include ${CHAT_BLOCK_LABELS[block.id]}`}
              />
            </li>
          ))}
        </ul>
      </SettingsCard>
    </div>
  );
};
