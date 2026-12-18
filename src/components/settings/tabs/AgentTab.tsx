import React from 'react';
import { PromptModelBindingSelect } from '../components/PromptModelBindingSelect';
import { SettingsGroup } from '../components/SettingsGroup';
import { SettingsToggle } from '../components/SettingsToggle';
import type { SettingsTabProps } from '../types';
import { SkillsTab } from './SkillsTab';

export const AgentTab: React.FC<SettingsTabProps> = (props) => {
  const { draft, setDraft, helpers } = props;

  return (
    <div className="space-y-6">
      <SettingsGroup id="agent-model" title="Model">
        <div className="px-4 py-3">
          <p className="mb-3 text-xs text-fg-muted">
            Uses the model from AI unless you pick another. Keys stay in AI.
          </p>
          {helpers && (
            <PromptModelBindingSelect
              heading="Model for Agent"
              bare
              binding={draft.agentModel}
              globalAi={draft.ai}
              modelsByBaseUrl={helpers.modelsByBaseUrl}
              onChange={(binding) => setDraft((prev) => ({ ...prev, agentModel: binding }))}
              onFetch={helpers.fetchModelsForUrl}
              isFetching={
                draft.agentModel?.baseUrl
                  ? helpers.isFetchingModelsForUrl(draft.agentModel.baseUrl)
                  : false
              }
              fetchError={
                draft.agentModel?.baseUrl
                  ? helpers.modelFetchErrorForUrl(draft.agentModel.baseUrl)
                  : null
              }
            />
          )}
        </div>
      </SettingsGroup>

      <SettingsGroup id="agent-edits" title="Edits">
        <SettingsToggle
          trailing
          id="agent-review"
          checked={draft.requireAgentReview}
          onChange={(checked) => setDraft((prev) => ({ ...prev, requireAgentReview: checked }))}
          label="Review agent edits before applying"
          description="Stages card and lorebook edits so you can change, approve or deny each one. Snapshots are still taken when you apply."
        />
        <SettingsToggle
          trailing
          id="agent-keep-edits"
          checked={draft.agentKeepEdits}
          onChange={(checked) => setDraft((prev) => ({ ...prev, agentKeepEdits: checked }))}
          label="Remember earlier edits in the chat"
          description="Sends the text of earlier edits with each message, so follow-ups find them. Costs more tokens."
        />
      </SettingsGroup>

      <section id="agent-skills" className="scroll-mt-4">
        <SkillsTab {...props} />
      </section>
    </div>
  );
};
