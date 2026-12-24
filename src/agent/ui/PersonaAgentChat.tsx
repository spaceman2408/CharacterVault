import { useEffect, useMemo, useRef, useState } from 'react';
import { Bot, Settings, Users, X } from 'lucide-react';
import { useCharacterContext } from '../../context';
import { characterDb } from '../../db';
import { DEFAULT_SETTINGS, type PersonaEntry, type PersonaLibrary } from '../../db/characterTypes';
import { activeAgentSkills } from '../../services/agentSkills';
import { setPersonaUncreated } from '../../services/chat/personaExists';
import { applyModelBinding } from '../../services/resolveOperationConfig';
import { estimateTokens } from '../../services/AIService';
import { createPersonaHost, type PersonaReview } from '../hosts/persona/createHost';
import { PERSONA_LOOKUP_TOOLS } from '../hosts/persona/schemas';
import { estimateToolTokens } from '../hosts/toolTokens';
import { usageStatus } from '../hosts/lorebook/contextUsage';
import { AgentReviewModal } from '../review/AgentReviewModal';
import { formatReviewOutcome } from '../review/diff';
import { applyPersonaReview, personaChanges } from '../review/persona';
import type { ReviewDecisions } from '../review/types';
import { AgentChatPanel } from './AgentChatPanel';
import { useAgentSession } from './useAgentSession';
import { useWorkingInAnotherTab } from './useAgentWorking';
import { useLeaveWarning } from './useLeaveWarning';
import { usePendingReview } from './usePendingReview';
import { agentSamplerSettings } from './agentSampler';
import { contextMeterHistory, keptEditsOptions } from './loopHistory';
import { formatAgentBusyLabel } from './busyLabel';
import { skillMentions } from './mentions';

const become = 'Become a character';
const world = 'Create in their world';

interface Props {
  draft: PersonaEntry;
  isNew: boolean;
  library: PersonaLibrary;
  visible: boolean;
  onSettings: () => void;
  onClose: () => void;
  onBusy: (busy: boolean) => void;
  onReviewWaiting: (waiting: boolean) => void;
  onApply: (update: (latest: PersonaEntry) => PersonaEntry) => void;
}

export function PersonaAgentChat({ draft, isNew, library, visible, onSettings, onClose, onBusy, onReviewWaiting, onApply }: Props) {
  const { settings, characterListItems: characters } = useCharacterContext();
  const samplerSettings = settings?.sampler ?? DEFAULT_SETTINGS.sampler;
  const aiConfig = applyModelBinding(settings?.ai ?? DEFAULT_SETTINGS.ai, settings?.agentModel);
  const skills = activeAgentSkills(settings);
  const keepEdits = settings?.ui?.agentKeepEdits ?? false;
  const { review, open: reviewOpen, setOpen: setReviewOpen, unsaved, hold, settle } = usePendingReview<PersonaReview>(
    'persona', draft.id, pending => personaChanges(pending, draft).length > 0,
  );
  const [mode, setMode] = useState('');
  const [query, setQuery] = useState('');
  const selectedSource = useRef<{ id: string; copyPortrait: boolean } | undefined>(undefined);
  const hostOptions = {
    draft, isNew, library: library.items, characters, skills,
    preferences: settings?.ui?.personaAgent,
    getCharacter: (id: string) => characterDb.getCharacter(id),
  };
  const createHost = () => createPersonaHost({
    ...hostOptions,
    source: selectedSource.current,
    onReview: pending => {
      session.holdRunForReview(hold(pending));
    },
  });
  const session = useAgentSession({
    aiConfig, samplerSettings, promptSettings: settings?.prompts ?? DEFAULT_SETTINGS.prompts,
    createHost, flushDraft: () => undefined, lookupToolNames: PERSONA_LOOKUP_TOOLS,
    chatOwnerType: 'persona', chatOwnerId: draft.id, chatPanel: 'agent', keepEditsInContext: keepEdits,
  });
  const busy = session.isProcessing || !!review;
  const elsewhere = useWorkingInAnotherTab('persona', draft.id, session.reload);
  useLeaveWarning(session.isProcessing || unsaved);
  // Not undone on leaving: the run may still be going.
  useEffect(() => { setPersonaUncreated(draft.id, isNew); }, [draft.id, isNew]);
  useEffect(() => { onBusy(session.isProcessing); }, [session.isProcessing, onBusy]);
  useEffect(() => { onReviewWaiting(!!review); }, [review, onReviewWaiting]);
  const changes = useMemo(() => review ? personaChanges(review, draft) : [], [review, draft]);
  function finish(decisions: ReviewDecisions | null) {
    if (decisions) onApply(latest => applyPersonaReview(latest, changes, decisions));
    session.noteReviewOutcome(formatReviewOutcome(changes, decisions));
    settle();
  }

  const sampler = agentSamplerSettings(samplerSettings);
  function estimatedTokens() {
    const host = createPersonaHost({ ...hostOptions, onReview: () => undefined });
    const history = contextMeterHistory(session.chatHistory, session.toolEventsByMessageId, PERSONA_LOOKUP_TOOLS,
      session.errorByMessageId, keptEditsOptions(keepEdits, sampler, aiConfig.modelId));
    return estimateTokens(host.buildSystemPrompt({ extraChunks: [] })) + estimateToolTokens(host.tools)
      + history.reduce((sum, message) => sum + estimateTokens(message.content) + 6, 0);
  }
  const tokens = session.livePromptTokens ?? estimatedTokens();
  const limit = sampler.contextLength;
  const percentage = Math.min(100, tokens / limit * 100);
  function openPicker(choice: string) {
    setQuery('');
    setMode(choice);
  }
  const matches = characters.filter(item => item.name.toLowerCase().includes(query.trim().toLowerCase()));
  return (
    <div className="relative h-full">
      <AgentChatPanel
        session={session}
        title="Persona agent"
        headerLeading={<Bot className="size-4 shrink-0 text-accent lg:h-9" />}
        headerActions={<>
          <button type="button" title="Persona agent settings" aria-label="Persona agent settings"
            disabled={busy} className="rounded-lg p-1.5 hover:bg-hover disabled:opacity-50" onClick={onSettings}>
            <Settings className="size-4" />
          </button>
          <button type="button" title="Use a character" aria-label="Use a character"
            disabled={busy || elsewhere || session.isHydrating} className="rounded-lg p-1.5 hover:bg-hover disabled:opacity-50"
            onClick={() => openPicker(become)}><Users className="size-4" /></button>
        </>}
        emptyBody="Describe who you want to play, or start from a character in your vault."
        emptySuggestions={[draft.description ? 'Improve this persona' : 'Help me invent a persona', become, world]}
        onSuggestion={text => {
          if (text === become || text === world) openPicker(text);
          else void session.handleAsk(text);
        }}
        contextLabels={['Persona draft']}
        contextEmptyHint="The agent can look up personas and cards."
        composerHint="Review changes, then save in the editor"
        contextUsage={{ tokens, limit, percentage, status: usageStatus(percentage) }}
        showReasoning={aiConfig.showReasoning ?? true}
        requireReview
        elsewhere={elsewhere}
        pendingCount={changes.length}
        reviewOpen={reviewOpen}
        openReview={() => setReviewOpen(true)}
        lookupTools={PERSONA_LOOKUP_TOOLS}
        busyLabel={session.busyAction ? formatAgentBusyLabel(session.busyAction, []) : ''}
        mentionOptions={() => [
          ...skillMentions(skills),
          ...characters.map(item => ({ label: item.name, detail: 'Character' })),
          ...library.items.map(item => ({ label: item.name, detail: 'Persona' })),
        ]}
        onClose={onClose}
      />
      {mode && (
        <section className="absolute inset-0 flex flex-col gap-3 bg-bg p-4" aria-label="Choose a character"
          onKeyDown={event => { if (event.key === 'Escape') { event.preventDefault(); setMode(''); } }}>
          <div className="flex items-center justify-between">
            <h3 className="font-semibold">Choose a character</h3>
            <button type="button" aria-label="Close character picker" onClick={() => setMode('')}><X className="size-5" /></button>
          </div>
          <div className="flex gap-1 rounded-lg bg-muted p-1">
            {[become, world].map(choice => <button key={choice} type="button" aria-pressed={choice === mode}
              className="flex-1 rounded-md p-2 text-xs aria-pressed:bg-surface aria-pressed:text-accent"
              onClick={() => setMode(choice)}>{choice}</button>)}
          </div>
          <input autoFocus aria-label="Search characters" placeholder="Search characters…" value={query}
            className="rounded-lg border border-border bg-surface p-2" onChange={event => setQuery(event.target.value)} />
          <div className="min-h-0 overflow-y-auto">
            {!matches.length && <p className="text-sm text-fg-muted">No characters found.</p>}
            {matches.map(card => <button type="button" key={card.id} className="flex w-full items-center gap-3 rounded-lg p-2 text-left hover:bg-hover"
              onClick={() => {
                setMode('');
                const source = card.name + ' (character ID ' + card.id + ')';
                selectedSource.current = { id: card.id, copyPortrait: mode === become };
                void session.handleAsk(mode === become
                  ? 'Read ' + source + ' and adapt this draft so I can play as them. Copy their portrait.'
                  : 'Read ' + source + ' and their lorebook. Invent a distinct person in their world for this draft. Leave the portrait alone.')
                  .finally(() => { selectedSource.current = undefined; });
              }}>
              {card.thumbnailData && <img loading="lazy" className="h-12 w-9 rounded object-cover" src={card.thumbnailData} alt="" />}
              {card.name}
            </button>)}
          </div>
        </section>
      )}
      {visible && review && reviewOpen && <AgentReviewModal
        changes={changes} isApplying={false}
        onMinimize={() => setReviewOpen(false)} onDiscard={() => finish(null)} onApply={finish}
      />}
    </div>
  );
}
