import { DEFAULT_PERSONA_AGENT, PERSONA_LENGTHS, type PersonaAgentSettings } from '../../../db/characterTypes';
import type { SettingsTabProps } from '../types';
import { SettingsGroup } from './SettingsGroup';
import { SettingsRow } from './SettingsRow';

const input = 'min-w-0 rounded-lg border border-border-strong bg-bg px-2 py-1.5 text-sm text-fg';

export function PersonaAgentPreferences({ draft, setDraft, onEdit }: SettingsTabProps & { onEdit: (id: string) => void }) {
  const { length, customTokens, skillId } = draft.personaAgent;
  const selected = draft.agentSkills.find(skill => skill.id === skillId);
  const update = (patch: Partial<PersonaAgentSettings>) => setDraft(prev => ({
    ...prev, personaAgent: { ...prev.personaAgent, ...patch },
  }));
  const skillHint = !draft.agentSkillsEnabled ? 'Turn on Use skills below to apply writing instructions.'
    : !selected ? 'Choose a skill to include its instructions in every persona request.'
    : selected.enabled === false ? 'This skill is switched off. Enable it below to use it.'
    : !selected.name.trim() || !selected.content.trim() ? 'Add a name and instructions to use this skill.'
    : 'Included automatically in every persona request.';

  return (
    <SettingsGroup id="agent-persona" title="Writing personas">
      <div id="persona-length" className="space-y-2 px-4 py-3">
        <h4 className="text-sm font-medium">Preferred description length</h4>
        <div role="group" aria-label="Preferred description length" className="grid grid-cols-2 gap-1 rounded-xl bg-muted p-1 sm:grid-cols-4">
          {(['compact', 'balanced', 'detailed', 'custom'] as const).map(option => (
            <button type="button" key={option} aria-pressed={length === option}
              className="rounded-lg px-2 py-2 text-sm font-medium capitalize hover:bg-hover aria-pressed:bg-surface aria-pressed:text-accent aria-pressed:shadow-sm"
              onClick={() => update({ length: option })}>
              {option}{' '}
              <span className="block text-xs font-normal normal-case text-fg-muted">
                {option === 'custom' ? 'Set a target' : PERSONA_LENGTHS[option] + ' tokens'}
              </span>
            </button>
          ))}
        </div>
        {length === 'custom' && (
          <label className="flex items-center gap-3 text-sm">Target tokens
            <input className={input + ' w-28'} type="number" min={1} step={1} value={customTokens || ''}
              onChange={event => {
                const value = event.target.valueAsNumber;
                update({ customTokens: Number.isSafeInteger(value) && value > 0 ? value : 0 });
              }}
              onBlur={() => { if (!customTokens) update({ customTokens: DEFAULT_PERSONA_AGENT.customTokens }); }} />
          </label>
        )}
        <p className="text-xs text-fg-muted">This is a guide. Ask for a different length in chat at any time.</p>
      </div>
      <SettingsRow wide id="persona-writing" label="Writing skill" htmlFor="persona-writing-skill" description={skillHint}>
        <div className="flex max-w-full items-center gap-2">
          <select id="persona-writing-skill" className={input + ' flex-1'} value={selected?.id ?? ''}
            onChange={event => update({ skillId: event.target.value })}>
            <option value="">None</option>
            {draft.agentSkills.map(skill => <option key={skill.id} value={skill.id}>
              {skill.name || 'Unnamed skill'}{skill.enabled === false ? ' (off)' : ''}
            </option>)}
          </select>
          {selected && <button type="button" className="shrink-0 text-xs font-medium text-accent hover:underline"
            onClick={() => onEdit(selected.id)}>Edit skill</button>}
        </div>
      </SettingsRow>
    </SettingsGroup>
  );
}
