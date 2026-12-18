/**
 * @fileoverview Creation Studio preferences tab (generation fields, tag browser, prompts, vortex).
 * @module components/settings/tabs/CreationStudioTab
 */

import React, { useRef, useState } from 'react';
import { AlertCircle, ChevronDown, ChevronUp, MessageSquare, RotateCcw, SlidersHorizontal, Tag, Wand2 } from 'lucide-react';
import type { StudioGenerationField, StudioPrompts } from '../../../db/characterTypes';
import { DEFAULT_STUDIO_PROMPTS } from '../../../db/characterTypes';
import { TAG_CATEGORIES } from '../../../pages/ai-creation-studio/tags/tagData';
import { STUDIO_PROMPT_OPTIONAL_VARS, STUDIO_PROMPT_REQUIRED_VARS } from '../../../pages/ai-creation-studio/generationPrompts';
import type { StudioPromptKey, StudioTemplateVars } from '../../../pages/ai-creation-studio/generationPrompts';
import { SettingsCard } from '../components/SettingsCard';
import { SettingsToggle } from '../components/SettingsToggle';
import { EditedBadge, ResetPromptButton } from '../components/ResetPromptButton';
import { PromptVariableChips } from '../components/PromptVariableChips';
import type { PromptVariable } from '../components/PromptVariableChips';
import { ConfirmDialog } from '../../ui/ConfirmDialog';
import type { SettingsTabProps } from '../types';

const STUDIO_OPTIONAL_FIELDS: Array<{ key: StudioGenerationField; label: string; hint: string }> = [
  { key: 'first_mes', label: 'First Message', hint: 'Toggle off to skip the opening greeting and save an API call.' },
  { key: 'mes_example', label: 'Examples', hint: 'Toggle off to skip dialogue examples and save an API call.' },
];

const STUDIO_PROMPT_META: Array<{ key: StudioPromptKey; label: string; hint?: string }> = [
  { key: 'system', label: 'System Prompt', hint: 'Sent as the system message for every field. No variables.' },
  { key: 'name', label: 'Name Prompt' },
  { key: 'description', label: 'Description Prompt' },
  { key: 'first_mes', label: 'First Message Prompt' },
  { key: 'mes_example', label: 'Examples Prompt' },
];

const STUDIO_VARIABLE_INFO: Record<keyof StudioTemplateVars, { label: string; description: string }> = {
  concept: { label: 'Concept', description: 'The character idea you typed in the Studio, or one built from your selected tags.' },
  name: { label: 'Name', description: 'The name generated in the first step.' },
  description: { label: 'Description', description: 'The description generated in the previous step.' },
  styleBlock: {
    label: 'Style rules',
    description: 'Perspective and tense instructions from your selected tags. Leave it out and those tags are ignored.',
  },
  narrationRule: {
    label: 'Narration format',
    description: 'How narration refers to {{user}}, based on your perspective tag.',
  },
  firstMessageBlock: {
    label: 'First message',
    description: 'The generated first message, so examples match its style. Empty when First Message is off.',
  },
};

function studioPromptVariables(key: StudioPromptKey): PromptVariable[] {
  const required = STUDIO_PROMPT_REQUIRED_VARS[key] as Array<keyof StudioTemplateVars>;
  return [
    ...required.map((v) => ({ key: v, ...STUDIO_VARIABLE_INFO[v], required: true })),
    ...STUDIO_PROMPT_OPTIONAL_VARS[key].map((v) => ({ key: v, ...STUDIO_VARIABLE_INFO[v], required: false })),
  ];
}

const StudioPromptEditor: React.FC<{
  promptKey: StudioPromptKey;
  label: string;
  hint?: string;
  value: string;
  expanded: boolean;
  onToggle: () => void;
  onChange: (value: string) => void;
}> = ({ promptKey, label, hint, value, expanded, onToggle, onChange }) => {
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const variables = studioPromptVariables(promptKey);
  const missing = STUDIO_PROMPT_REQUIRED_VARS[promptKey].filter((v) => !value.includes(`\${${v}}`));
  const defaultValue = DEFAULT_STUDIO_PROMPTS[promptKey];
  const edited = value !== defaultValue;
  return (
    <div className="border border-border rounded-lg mb-3 last:mb-0 overflow-hidden">
      <button
        type="button"
        onClick={onToggle}
        className="w-full min-h-12 flex items-center justify-between gap-2 px-3 sm:px-4 py-3 bg-muted hover:bg-hover active:bg-hover transition-colors rounded-t-lg text-left"
      >
        <span className="flex items-center gap-2 text-sm font-semibold text-fg-muted min-w-0">
          <MessageSquare className="w-4 h-4 text-fg-muted shrink-0" />
          <span className="truncate">{label}</span>
          {edited && <EditedBadge />}
          {missing.length > 0 && <AlertCircle className="w-4 h-4 text-danger shrink-0" />}
        </span>
        {expanded ? (
          <ChevronUp className="w-5 h-5 text-fg-muted shrink-0" />
        ) : (
          <ChevronDown className="w-5 h-5 text-fg-muted shrink-0" />
        )}
      </button>
      {expanded && (
        <div className="p-3 sm:p-4">
          <textarea
            ref={textareaRef}
            value={value}
            onChange={(e) => onChange(e.target.value)}
            className="w-full min-h-28 h-40 px-3 py-2.5 border border-border-strong rounded-lg bg-surface text-fg text-base sm:text-sm font-mono focus:outline-none focus:ring-2 focus:ring-accent/50 resize-y transition-all duration-200"
            placeholder={`Enter ${label.toLowerCase()}...`}
          />
          <PromptVariableChips variables={variables} value={value} textareaRef={textareaRef} onChange={onChange} />
          {(hint || edited) && (
            <div className="mt-2 flex items-start justify-between gap-2">
              {hint && <p className="text-xs text-fg-muted">{hint}</p>}
              {edited && (
                <ResetPromptButton
                  label={label}
                  defaultValue={defaultValue}
                  textareaRef={textareaRef}
                  onReset={() => onChange(defaultValue)}
                />
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
};

export const CreationStudioTab: React.FC<SettingsTabProps> = ({ draft, setDraft }) => {
  const [expandedPrompts, setExpandedPrompts] = useState<Record<string, boolean>>({});
  const [confirmingResetAll, setConfirmingResetAll] = useState(false);

  const setStudioPrompt = (key: StudioPromptKey, value: string) => {
    setDraft((prev) => ({
      ...prev,
      studio: { ...prev.studio, prompts: { ...prev.studio.prompts, [key]: value } as StudioPrompts },
    }));
  };

  const resetStudioPrompts = () => {
    setDraft((prev) => ({
      ...prev,
      studio: { ...prev.studio, prompts: { ...DEFAULT_STUDIO_PROMPTS } },
    }));
  };

  return (
    <div className="space-y-5">
      <SettingsCard id="studio-fields">
        <h3 className="text-xs font-bold text-fg-muted uppercase tracking-wider mb-4 flex items-center gap-2">
          <SlidersHorizontal className="w-4 h-4" />
          Generation Fields
        </h3>
        <p className="text-xs text-fg-muted mb-4 leading-relaxed">
          Name and Description are always generated.
        </p>
        <div className="space-y-4">
          {STUDIO_OPTIONAL_FIELDS.map(({ key, label, hint }) => (
            <SettingsToggle
              key={key}
              stacked
              checked={draft.studio.enabledFields[key]}
              onChange={(next) =>
                setDraft((prev) => ({
                  ...prev,
                  studio: {
                    ...prev.studio,
                    enabledFields: { ...prev.studio.enabledFields, [key]: next },
                  },
                }))
              }
              label={label}
              description={hint}
            />
          ))}
        </div>
      </SettingsCard>

      <SettingsCard id="studio-tags">
        <h3 className="text-xs font-bold text-fg-muted uppercase tracking-wider mb-4 flex items-center gap-2">
          <Tag className="w-4 h-4" />
          Tag Browser
        </h3>
        <div className="space-y-4">
          <SettingsToggle
            stacked
            checked={draft.studio.tags.hideNsfw}
            onChange={(checked) =>
              setDraft((prev) => ({
                ...prev,
                studio: {
                  ...prev.studio,
                  tags: { ...prev.studio.tags, hideNsfw: checked },
                },
              }))
            }
            label="Hide NSFW tags"
            description="Hides the Kink & Fetish category from the tag browser, search, and I'm Feeling Lucky."
          />
          <div>
            <p className="text-sm font-medium text-fg mb-1">Visible categories</p>
            <p className="text-xs text-fg-muted mb-3 leading-relaxed">
              Hidden categories stay out of the browser but already-selected tags still generate.
            </p>
            <div className="space-y-2">
              {TAG_CATEGORIES.filter((c) => c.key !== 'generation').map((cat) => {
                const hidden = draft.studio.tags.hiddenCategories.includes(cat.key);
                return (
                  <SettingsToggle
                    key={cat.key}
                    checked={!hidden}
                    onChange={(checked) =>
                      setDraft((prev) => {
                        const hiddenList = prev.studio.tags.hiddenCategories.filter(
                          (k) => k !== cat.key
                        );
                        return {
                          ...prev,
                          studio: {
                            ...prev.studio,
                            tags: {
                              ...prev.studio.tags,
                              hiddenCategories: checked ? hiddenList : [...hiddenList, cat.key],
                            },
                          },
                        };
                      })
                    }
                    label={`${cat.label}${cat.nsfw ? ' (NSFW)' : ''}`}
                  />
                );
              })}
            </div>
          </div>
        </div>
      </SettingsCard>

      <SettingsCard id="studio-prompts">
        <div className="flex items-center justify-between mb-4">
          <h3 className="text-xs font-bold text-fg-muted uppercase tracking-wider flex items-center gap-2">
            <Wand2 className="w-4 h-4" />
            Generation Prompts
          </h3>
          <button
            type="button"
            onClick={() => setConfirmingResetAll(true)}
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium text-fg-muted hover:text-accent hover:bg-accent-soft rounded-lg transition-colors max-md:min-h-11"
            title="Reset all Studio prompts to defaults"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            Reset to defaults
          </button>
        </div>
        <p className="text-xs text-fg-muted mb-3 leading-relaxed">
          Fully customizable. Use the variable chips under each prompt to insert the values the Studio fills in.
        </p>
        {STUDIO_PROMPT_META.map(({ key, label, hint }) => (
          <StudioPromptEditor
            key={key}
            promptKey={key}
            label={label}
            hint={hint}
            value={draft.studio.prompts[key]}
            expanded={!!expandedPrompts[key]}
            onToggle={() => setExpandedPrompts((prev) => ({ ...prev, [key]: !prev[key] }))}
            onChange={(v) => setStudioPrompt(key, v)}
          />
        ))}
        <ConfirmDialog
          open={confirmingResetAll}
          title="Reset all Studio prompts?"
          message="All five generation prompts will be replaced with the defaults."
          confirmLabel="Reset"
          onConfirm={() => {
            setConfirmingResetAll(false);
            resetStudioPrompts();
          }}
          onCancel={() => setConfirmingResetAll(false)}
        />
      </SettingsCard>

      <SettingsCard id="studio-vortex">
        <h3 className="text-xs font-bold text-fg-muted uppercase tracking-wider mb-4 flex items-center gap-2">
          <Wand2 className="w-4 h-4" />
          Lucky vortex
        </h3>
        <SettingsToggle
          stacked
          checked={draft.showLuckyVortex}
          onChange={(checked) => setDraft((prev) => ({ ...prev, showLuckyVortex: checked }))}
          label={'Show "I\'m Feeling Lucky" vortex animation'}
          description={
            <>
              When enabled, pressing the &quot;I&apos;m Feeling Lucky&quot; button plays a swirling
              tag vortex animation before generating. When disabled, random tags are chosen
              instantly without any visual effect.
            </>
          }
        />
      </SettingsCard>
    </div>
  );
};
