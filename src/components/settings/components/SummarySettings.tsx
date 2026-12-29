import React, { useRef } from 'react';
import { DEFAULT_SUMMARY_PROMPT, SUMMARY_INTERVAL, type ChatSettings } from '../../../db/characterTypes';
import type { SettingsTabProps } from '../types';
import { PromptModelBindingSelect } from './PromptModelBindingSelect';
import { EditedBadge, ResetPromptButton } from './ResetPromptButton';
import { SettingsGroup } from './SettingsGroup';
import { SettingsRow } from './SettingsRow';
import { SettingsToggle } from './SettingsToggle';

export const SummarySettings: React.FC<Pick<SettingsTabProps, 'draft' | 'setDraft' | 'helpers'>> = ({ draft, setDraft, helpers }) => {
  const promptRef = useRef<HTMLTextAreaElement>(null);
  const { summaryPrompt, summaryModel, summaryReminder, summaryInterval } = draft.chat;
  const update = (patch: Partial<ChatSettings>) =>
    setDraft((prev) => ({ ...prev, chat: { ...prev.chat, ...patch } }));
  const setPrompt = (value: string) => update({ summaryPrompt: value === DEFAULT_SUMMARY_PROMPT ? undefined : value });

  return (
    <SettingsGroup id="chat-summaries" title="Summaries" scope="All presets">
      <div id="chat-summary-prompt-row" className="scroll-mt-4 px-4 py-3">
        <div className="mb-2 flex min-h-6 items-center gap-2">
          <label htmlFor="chat-summary-prompt" className="text-sm text-fg">Summary prompt</label>
          {summaryPrompt !== undefined && (
            <>
              <EditedBadge />
              <span className="ml-auto">
                <ResetPromptButton
                  label="summary prompt"
                  defaultValue={DEFAULT_SUMMARY_PROMPT}
                  textareaRef={promptRef}
                  onReset={() => setPrompt(DEFAULT_SUMMARY_PROMPT)}
                />
              </span>
            </>
          )}
        </div>
        <textarea
          ref={promptRef}
          id="chat-summary-prompt"
          rows={8}
          value={summaryPrompt ?? DEFAULT_SUMMARY_PROMPT}
          onChange={(e) => setPrompt(e.target.value)}
          className="w-full resize-y rounded-lg border border-border-strong bg-surface px-3 py-2.5 text-base text-fg outline-none! focus:ring-2 focus:ring-accent/50 sm:text-sm"
        />
      </div>
      {helpers && (
        <div id="chat-summary-model-row" className="scroll-mt-4 px-4 py-3">
          <PromptModelBindingSelect
            heading="Model for summaries"
            bare
            binding={summaryModel}
            globalAi={draft.ai}
            modelsByBaseUrl={helpers.modelsByBaseUrl}
            onChange={(binding) => update({ summaryModel: binding })}
            onFetch={helpers.fetchModelsForUrl}
            isFetching={summaryModel?.baseUrl ? helpers.isFetchingModelsForUrl(summaryModel.baseUrl) : false}
            fetchError={summaryModel?.baseUrl ? helpers.modelFetchErrorForUrl(summaryModel.baseUrl) : null}
          />
          <button
            type="button"
            onClick={() => helpers.openSection('ai')}
            className="mt-3 min-h-11 rounded-lg border border-border-strong px-3 text-sm text-fg transition-colors hover:bg-hover outline-none! focus-visible:ring-2 focus-visible:ring-accent/50 md:min-h-9"
          >
            Open AI settings
          </button>
        </div>
      )}
      <SettingsToggle
        trailing
        id="chat-summary-reminder"
        label="Remind me to summarize"
        checked={summaryReminder}
        onChange={(checked) => update({ summaryReminder: checked })}
      />
      {summaryReminder && (
        <SettingsRow indent label="Every" htmlFor="chat-summary-interval">
          <input
            id="chat-summary-interval"
            type="number"
            min={SUMMARY_INTERVAL.min}
            max={SUMMARY_INTERVAL.max}
            value={summaryInterval || ''}
            onChange={(e) => update({ summaryInterval: Number(e.target.value) })}
            onBlur={() =>
              update({ summaryInterval: Math.min(SUMMARY_INTERVAL.max, Math.max(SUMMARY_INTERVAL.min, Math.round(summaryInterval))) })
            }
            className="min-h-11 w-20 rounded-lg border border-border-strong bg-surface px-3 text-right text-sm tabular-nums text-fg outline-none! focus:ring-2 focus:ring-accent/50 md:min-h-9"
          />
          <span className="text-sm text-fg-muted">messages</span>
        </SettingsRow>
      )}
    </SettingsGroup>
  );
};
