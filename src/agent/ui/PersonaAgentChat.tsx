import { useEffect, useMemo, useState } from 'react';
import { Bot, Settings, Users, X } from 'lucide-react';
import { useCharacterContext } from '../../context';
import { characterDb } from '../../db';
import type { PersonaEntry, PersonaLibrary } from '../../db/characterTypes';
import { setPersonaUncreated } from '../../services/chat/personaExists';
import { createSourceHolder, personaItem } from '../items/persona';
import { AgentChat } from './AgentChat';
import { AGENT_NAME } from '../../utils/agentName';
import { labeledName } from '../../utils/vaultLabel';

const become = 'Become a character';
const world = 'Create in their world';

interface Props {
  draft: PersonaEntry;
  isNew: boolean;
  library: PersonaLibrary;
  visible: boolean;
  onSettings: () => void;
  onClose: () => void;
  onLeave: (leave: () => void) => void;
  onBusy: (busy: boolean) => void;
  onReviewWaiting: (waiting: boolean) => void;
  onApply: (update: (latest: PersonaEntry) => PersonaEntry) => void;
}

/** The agent chat for a persona, with a picker to start from a character. */
export function PersonaAgentChat({ draft, isNew, library, visible, onSettings, onClose, onLeave, onBusy, onReviewWaiting, onApply }: Props) {
  const { settings, characterListItems: characters } = useCharacterContext();
  const preferences = settings?.ui?.personaAgent;
  const [mode, setMode] = useState('');
  const [query, setQuery] = useState('');
  const [source] = useState(createSourceHolder);
  const item = useMemo(() => personaItem({
    draft, isNew, library: library.items, characters, preferences, onApply,
    getCharacter: (id) => characterDb.getCharacter(id),
    getSource: source.get,
    suggestions: [draft.description ? 'Improve this persona' : 'Help me invent a persona', become, world],
  }), [characters, draft, isNew, library.items, onApply, preferences, source]);
  // Not undone on leaving: the run may still be going.
  useEffect(() => { setPersonaUncreated(draft.id, isNew); }, [draft.id, isNew]);

  function openPicker(choice: string) {
    setQuery('');
    setMode(choice);
  }
  const matches = characters.filter(card => labeledName(card).toLowerCase().includes(query.trim().toLowerCase()));
  return (
    <div className="relative h-full">
      <AgentChat
        item={item}
        hidden={!visible}
        onWorking={onBusy}
        onReviewWaiting={onReviewWaiting}
        onClose={onClose}
        onLeave={onLeave}
        headerLeading={<Bot className="size-4 shrink-0 text-accent lg:h-9" />}
        headerActions={chat => <>
          <button type="button" title={`${AGENT_NAME} settings`} aria-label={`${AGENT_NAME} settings`}
            disabled={chat.busy} className="rounded-lg p-1.5 hover:bg-hover disabled:opacity-50" onClick={onSettings}>
            <Settings className="size-4" />
          </button>
          <button type="button" title="Use a character" aria-label="Use a character"
            disabled={!chat.ready} className="rounded-lg p-1.5 hover:bg-hover disabled:opacity-50"
            onClick={() => openPicker(become)}><Users className="size-4" /></button>
        </>}
        onSuggestion={text => {
          if (text !== become && text !== world) return false;
          openPicker(text);
          return true;
        }}
      >
        {chat => mode && (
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
                  const name = card.name + ' (character ID ' + card.id + ')';
                  source.set({ id: card.id, copyPortrait: mode === become });
                  void chat.ask(mode === become
                    ? 'Read ' + name + ' and adapt this draft so I can play as them. Copy their portrait.'
                    : 'Read ' + name + ' and their lorebook entries. Invent a distinct person in their world for this draft. Leave the portrait alone.')
                    .finally(() => source.set(undefined));
                }}>
                {card.thumbnailData && <img loading="lazy" className="h-12 w-9 rounded object-cover" src={card.thumbnailData} alt="" />}
                <span className="min-w-0">
                  <span className="block">{card.name}</span>
                  {card.vaultLabel && <span className="block truncate text-xs text-fg-muted">{card.vaultLabel}</span>}
                </span>
              </button>)}
            </div>
          </section>
        )}
      </AgentChat>
    </div>
  );
}
