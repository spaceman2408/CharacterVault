/**
 * @fileoverview Creation Studio preferences tab (generation fields, tag browser, prompts, vortex).
 * @module components/settings/tabs/CreationStudioTab
 */

import React, { useRef, useState } from 'react';
import { AlertCircle, ChevronDown, ChevronRight, RotateCcw } from 'lucide-react';
import type { StudioGenerationField, StudioPrompts } from '../../../db/characterTypes';
import { DEFAULT_STUDIO_PROMPTS } from '../../../db/characterTypes';
import { TAG_CATEGORIES } from '../../../pages/ai-creation-studio/tags/tagData';
import { STUDIO_PROMPT_OPTIONAL_VARS, STUDIO_PROMPT_REQUIRED_VARS } from '../../../pages/ai-creation-studio/generationPrompts';
import type { StudioPromptKey, StudioTemplateVars } from '../../../pages/ai-creation-studio/generationPrompts';
import { SettingsGroup } from '../components/SettingsGroup';
import { SettingsToggle } from '../components/SettingsToggle';
import { EditedBadge, ResetPromptButton } from '../components/ResetPromptButton';
import { PromptVariableChips } from '../components/PromptVariableChips';
import type { PromptVariable } from '../components/PromptVariableChips';
import { ConfirmDialog } from '../../ui/ConfirmDialog';
import type { SettingsTabProps } from '../types';

const STUDIO_OPTIONAL_FIELDS: Array<{ key: StudioGenerationField; label: string; hint: string }> = [
  { key: 'first_mes', label: 'First Message', hint: 'Off skips the greeting and saves an API call.' },
  { key: 'mes_example', label: 'Examples', hint: 'Off skips dialogue examples and saves an API call.' },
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
  id?: string;
  promptKey: StudioPromptKey;
  label: string;
  hint?: string;
  value: string;
  expanded: boolean;
  onToggle: () => void;
  onChange: (value: string) => void;
}> = ({ id, promptKey, label, hint, value, expanded, onToggle, onChange }) => {
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const variables = studioPromptVariables(promptKey);
  const missing = STUDIO_PROMPT_REQUIRED_VARS[promptKey].filter((v) => !value.includes(`\${${v}}`));
  const defaultValue = DEFAULT_STUDIO_PROMPTS[promptKey];
  const edited = value !== defaultValue;
  return (
    <div id={id} className="scroll-mt-4">
      <button
        type="button"
        onClick={onToggle}
        aria-expanded={expanded}
        className="flex min-h-12 w-full items-center gap-2 px-4 py-2.5 text-left transition-colors hover:bg-hover focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-accent/50"
      >
        {expanded ? (
          <ChevronDown className="h-4 w-4 shrink-0 text-fg-muted" aria-hidden />
        ) : (
          <ChevronRight className="h-4 w-4 shrink-0 text-fg-muted" aria-hidden />
        )}
        <span className="flex min-w-0 flex-1 items-center gap-2 text-sm text-fg">
          <span className="truncate">{label}</span>
          {edited && <EditedBadge />}
          {missing.length > 0 && <AlertCircle className="h-4 w-4 shrink-0 text-danger" aria-label="Missing a required variable" />}
        </span>
      </button>
      {expanded && (
        <div className="px-4 pb-4">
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

  const setTags = (update: (tags: typeof draft.studio.tags) => Partial<typeof draft.studio.tags>) =>
    setDraft((prev) => ({
      ...prev,
      studio: { ...prev.studio, tags: { ...prev.studio.tags, ...update(prev.studio.tags) } },
    }));

  return (
    <div className="space-y-6">
      <SettingsGroup id="studio-fields" title="Generation fields" scope="Name and description always run">
        {STUDIO_OPTIONAL_FIELDS.map(({ key, label, hint }) => (
          <SettingsToggle
            key={key}
            trailing
            id={key === 'first_mes' ? 'studio-first-mes' : 'studio-examples'}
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
      </SettingsGroup>

      <SettingsGroup id="studio-tags" title="Tag browser">
        <SettingsToggle
          trailing
          id="studio-hide-nsfw"
          checked={draft.studio.tags.hideNsfw}
          onChange={(checked) => setTags(() => ({ hideNsfw: checked }))}
          label="Hide NSFW tags"
          description="Hides Kink & Fetish from the browser, search and I'm Feeling Lucky."
        />
        <div id="studio-categories" className="scroll-mt-4 px-4 pt-2.5 pb-1">
          <p className="text-sm text-fg">Visible categories</p>
          <p className="mt-0.5 text-xs text-fg-muted">
            Hidden ones leave the browser; tags you already picked still generate.
          </p>
        </div>
        {TAG_CATEGORIES.filter((c) => c.key !== 'generation').map((cat) => {
          const hidden = draft.studio.tags.hiddenCategories.includes(cat.key);
          return (
            <SettingsToggle
              key={cat.key}
              trailing
              indent
              checked={!hidden}
              onChange={(checked) =>
                setTags((tags) => {
                  const rest = tags.hiddenCategories.filter((k) => k !== cat.key);
                  return { hiddenCategories: checked ? rest : [...rest, cat.key] };
                })
              }
              label={`${cat.label}${cat.nsfw ? ' (NSFW)' : ''}`}
            />
          );
        })}
      </SettingsGroup>

      <SettingsGroup
        id="studio-prompts"
        title="Generation prompts"
        scope={
          <button
            type="button"
            onClick={() => setConfirmingResetAll(true)}
            className="inline-flex min-h-11 items-center gap-1.5 rounded-lg px-2 text-xs font-medium text-fg-muted transition-colors hover:bg-accent-soft hover:text-accent md:min-h-7"
          >
            <RotateCcw className="h-3.5 w-3.5" aria-hidden />
            Reset to defaults
          </button>
        }
      >
        <p className="px-4 py-2.5 text-xs text-fg-muted">
          Use the chips under each prompt to insert the values the Studio fills in.
        </p>
        {STUDIO_PROMPT_META.map(({ key, label, hint }, index) => (
          <StudioPromptEditor
            key={key}
            id={index === 0 ? 'studio-prompt-editors' : undefined}
            promptKey={key}
            label={label}
            hint={hint}
            value={draft.studio.prompts[key]}
            expanded={!!expandedPrompts[key]}
            onToggle={() => setExpandedPrompts((prev) => ({ ...prev, [key]: !prev[key] }))}
            onChange={(v) => setStudioPrompt(key, v)}
          />
        ))}
      </SettingsGroup>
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

      <SettingsGroup id="studio-vortex" title="Lucky vortex">
        <SettingsToggle
          trailing
          id="studio-lucky-vortex"
          checked={draft.showLuckyVortex}
          onChange={(checked) => setDraft((prev) => ({ ...prev, showLuckyVortex: checked }))}
          label={'Show "I\'m Feeling Lucky" vortex animation'}
          description="Off picks random tags instantly."
        />
      </SettingsGroup>
    </div>
  );
};
