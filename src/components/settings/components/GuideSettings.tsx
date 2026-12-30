import React, { useRef } from 'react';
import {
  CHAT_PERSONS,
  DEFAULT_GUIDE_PROMPT,
  DEFAULT_PERSON_PROMPTS,
  type ChatPerson,
  type ChatSettings,
} from '../../../db/characterTypes';
import type { SettingsTabProps } from '../types';
import { PromptModelBindingSelect } from './PromptModelBindingSelect';
import { EditedBadge, ResetPromptButton } from './ResetPromptButton';
import { SettingsGroup } from './SettingsGroup';
import { SettingsRow } from './SettingsRow';
import { SettingsToggle } from './SettingsToggle';

const PERSON_LABELS: Record<ChatPerson, string> = { first: '1st person', second: '2nd person', third: '3rd person' };

function GuidePrompt({ id, label, value, fallback, onChange }: {
  id: string;
  label: string;
  value: string | undefined;
  fallback: string;
  onChange: (value: string | undefined) => void;
}) {
  const ref = useRef<HTMLTextAreaElement>(null);
  return (
    <div id={`${id}-row`} className="scroll-mt-4 px-4 py-3">
      <div className="mb-2 flex min-h-6 items-center gap-2">
        <label htmlFor={id} className="text-sm text-fg">{label}</label>
        {value !== undefined && (
          <>
            <EditedBadge />
            <span className="ml-auto">
              <ResetPromptButton label={label} defaultValue={fallback} textareaRef={ref} onReset={() => onChange(undefined)} />
            </span>
          </>
        )}
      </div>
      <textarea
        ref={ref}
        id={id}
        rows={2}
        value={value ?? fallback}
        onChange={(e) => onChange(e.target.value === fallback ? undefined : e.target.value)}
        className="field-sizing-content min-h-18 w-full resize-y rounded-lg border border-border-strong bg-surface px-3 py-2.5 text-base text-fg outline-none! focus:ring-2 focus:ring-accent/50 sm:text-sm"
      />
    </div>
  );
}

export const GuideSettings: React.FC<Pick<SettingsTabProps, 'draft' | 'setDraft' | 'helpers'>> = ({ draft, setDraft, helpers }) => {
  const { guides, guidePrompt, guideModel, impersonatePerson: person, personPrompts } = draft.chat;
  const update = (patch: Partial<ChatSettings>) =>
    setDraft((prev) => ({ ...prev, chat: { ...prev.chat, ...patch } }));

  return (
    <SettingsGroup id="chat-guides" title="Guides" scope="All presets">
      <SettingsToggle
        trailing
        id="chat-guides-on"
        label="Guide buttons"
        description="Steer the next reply with what's in the message box."
        checked={guides}
        onChange={(checked) => update({ guides: checked })}
      />
      {guides && (
        <>
          {helpers && (
            <div id="chat-guide-model-row" className="scroll-mt-4 px-4 py-3">
              <PromptModelBindingSelect
                heading="Model for guides and Impersonate"
                bare
                binding={guideModel}
                globalAi={draft.ai}
                modelsByBaseUrl={helpers.modelsByBaseUrl}
                onChange={(binding) => update({ guideModel: binding })}
                onFetch={helpers.fetchModelsForUrl}
                isFetching={guideModel?.baseUrl ? helpers.isFetchingModelsForUrl(guideModel.baseUrl) : false}
                fetchError={guideModel?.baseUrl ? helpers.modelFetchErrorForUrl(guideModel.baseUrl) : null}
              />
            </div>
          )}
          <GuidePrompt
            id="chat-guide-prompt"
            label="Guide prompt"
            value={guidePrompt}
            fallback={DEFAULT_GUIDE_PROMPT}
            onChange={(value) => update({ guidePrompt: value })}
          />
          <SettingsRow id="chat-person-row" label="Impersonate in" htmlFor="chat-person">
            <select
              id="chat-person"
              value={person}
              onChange={(e) => update({ impersonatePerson: e.target.value as ChatPerson })}
              className="min-h-11 rounded-lg border border-border-strong bg-surface px-3 text-sm font-medium text-fg outline-none! focus:ring-2 focus:ring-accent/50 md:min-h-9"
            >
              {CHAT_PERSONS.map((id) => <option key={id} value={id}>{PERSON_LABELS[id]}</option>)}
            </select>
          </SettingsRow>
          <GuidePrompt
            key={person}
            id="chat-person-prompt"
            label={`${PERSON_LABELS[person]} prompt`}
            value={personPrompts?.[person]}
            fallback={DEFAULT_PERSON_PROMPTS[person]}
            onChange={(value) => update({ personPrompts: { ...personPrompts, [person]: value } })}
          />
          <p className="px-4 py-3 text-xs text-fg-muted">
            {'{{input}}'} is what you typed. The {PERSON_LABELS[person]} prompt is added after the Impersonate prompt.
          </p>
        </>
      )}
    </SettingsGroup>
  );
};
