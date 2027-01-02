import { useLayoutEffect, useRef, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { ArrowUp, ChevronDown } from 'lucide-react';
import { useCharacterContext, useLorebookContext } from '../../context';
import type { ChatOwnerType } from '../../db/characterTypes';
import { readPersonaVault } from '../../services/chat/personaVault';
import { AGENT_NAME } from '../../utils/agentName';
import { labeledName } from '../../utils/vaultLabel';

export interface AskTarget {
  type: ChatOwnerType;
  id: string;
  name: string;
}

const NEW_CARD = 'New card';
const KIND: Record<ChatOwnerType, string> = { character: 'Card', lorebook: 'Lorebook', persona: 'Persona' };
const HINT: Record<ChatOwnerType, string> = {
  character: 'Write two more greetings…',
  lorebook: 'Add three more places…',
  persona: 'Make them a bit older…',
};
// shortcut: only the first matches are listed, page the list if people scroll it instead of searching
const MAX_MATCHES = 50;

function TargetPicker({ onPick }: { onPick: (target: AskTarget | null) => void }) {
  const { characterListItems } = useCharacterContext();
  const { lorebookListItems } = useLorebookContext();
  const personas = useLiveQuery(async () => (await readPersonaVault(false)).items, []);
  const [query, setQuery] = useState('');
  const wanted = query.trim().toLowerCase();
  const items: AskTarget[] = [
    ...characterListItems.map((item) => ({ type: 'character' as const, id: item.id, name: labeledName(item) })),
    ...lorebookListItems.map(({ id, name }) => ({ type: 'lorebook' as const, id, name })),
    ...(personas ?? []).map(({ id, name }) => ({ type: 'persona' as const, id, name: name.trim() || 'User' })),
  ].filter(({ name }) => name.toLowerCase().includes(wanted)).slice(0, MAX_MATCHES);
  const row = 'flex w-full items-center justify-between gap-2 rounded-xl px-2 py-1.5 text-left hover:bg-accent-soft';
  return (
    <>
      <input
        autoFocus
        type="search"
        value={query}
        onChange={(event) => setQuery(event.target.value)}
        placeholder="Find a card, lorebook, persona"
        aria-label="Find a card, lorebook or persona"
        className="mt-2 w-full shrink-0 rounded-full border border-border-strong bg-bg px-3 py-1 text-base outline-none! focus:border-accent sm:text-sm"
      />
      <ul className="-mx-2 mt-1.5 -mb-1 max-h-40 min-h-0 overflow-y-auto overscroll-contain">
        {NEW_CARD.toLowerCase().includes(wanted) && (
          <li><button type="button" className={row} onClick={() => onPick(null)}>{NEW_CARD}</button></li>
        )}
        {items.map((item) => (
          <li key={`${item.type}:${item.id}`}>
            <button type="button" className={row} onClick={() => onPick(item)}>
              <span className="truncate">{item.name}</span>
              <span className="shrink-0 text-xs text-fg-muted">{KIND[item.type]}</span>
            </button>
          </li>
        ))}
      </ul>
    </>
  );
}

interface VegaAskProps {
  text: string;
  onText: (text: string) => void;
  /** Null makes a new card. */
  target: AskTarget | null;
  /** Left out when an item is open, since the message is about that one. */
  onTarget?: (target: AskTarget | null) => void;
  focusOnOpen: boolean;
  onSend: () => void;
  onHide?: () => void;
}

export function HideVega({ onHide, className = '' }: { onHide: () => void; className?: string }) {
  return (
    <button
      type="button"
      onClick={onHide}
      className={`shrink-0 rounded-full px-2 py-1 text-xs text-fg-muted hover:bg-accent-soft hover:text-fg ${className}`}
    >
      Hide {AGENT_NAME}
    </button>
  );
}

/** The text box in the mascot's bubble. It has no chat: the message goes to the item's own chat. */
export function VegaAsk({ text, onText, target, onTarget, focusOnOpen, onSend, onHide }: VegaAskProps) {
  const [picking, setPicking] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  useLayoutEffect(() => { if (focusOnOpen) inputRef.current?.focus(); }, [focusOnOpen]);
  return (
    <>
      <form
        className="mt-2 flex shrink-0 gap-1.5 rounded-full border border-border-strong bg-bg p-1 focus-within:border-accent"
        onSubmit={(event) => {
          event.preventDefault();
          if (text.trim()) onSend();
        }}
      >
        <input
          ref={inputRef}
          value={text}
          onChange={(event) => onText(event.target.value)}
          placeholder={target ? HINT[target.type] : 'A grumpy blacksmith…'}
          aria-label={`Tell ${AGENT_NAME} what you want`}
          autoComplete="off"
          className="min-w-0 flex-1 bg-transparent py-0.5 pl-2.5 text-base outline-none! sm:text-sm"
        />
        <button
          type="submit"
          disabled={!text.trim()}
          aria-label="Send"
          className="flex size-8 shrink-0 items-center justify-center rounded-full bg-accent text-accent-fg disabled:bg-muted disabled:text-fg-subtle"
        >
          <ArrowUp className="size-4" />
        </button>
      </form>
      {onTarget && picking ? (
        <TargetPicker
          onPick={(picked) => {
            onTarget(picked);
            setPicking(false);
            inputRef.current?.focus();
          }}
        />
      ) : (onTarget || onHide) && (
        <div className="mt-2 flex shrink-0 items-center gap-2">
          {onTarget && (
            <button
              type="button"
              onClick={() => setPicking(true)}
              title="Change what this is for"
              className="flex min-w-0 items-center gap-1 rounded-full bg-accent-soft px-2.5 py-1 text-xs hover:bg-hover"
            >
              <span className="truncate">{target?.name ?? NEW_CARD}</span>
              <ChevronDown className="size-3.5 shrink-0" />
            </button>
          )}
          {/* Hiding him would lose what is typed. */}
          {onHide && <HideVega onHide={onHide} className={`-mr-1 ml-auto ${text.trim() ? 'invisible' : ''}`} />}
        </div>
      )}
    </>
  );
}
