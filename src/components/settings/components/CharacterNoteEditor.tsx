import React, { useCallback, useEffect, useRef, useState } from 'react';
import { useCharacterContext } from '../../../context';
import { characterDb } from '../../../db';
import type { Character, LorebookDepthRole } from '../../../db/characterTypes';
import { characterNote, withCharacterNote, type CharacterNote } from '../../../services/chat/characterNote';
import { registerPageHideFlush } from '../../../utils/pageHideFlush';
import { NumberField } from '../../editor/lorebook/NumberField';
import { DEPTH_ROLE_OPTIONS } from '../../editor/lorebook/constants';

const SAVE_DELAY_MS = 500;
const controlClass =
  'min-h-11 rounded-lg border border-border-strong bg-surface px-3 text-sm text-fg outline-none! focus:ring-2 focus:ring-accent/50 md:min-h-9';

/** Edits the open chat's card, not the settings draft, so it saves itself. */
export function CharacterNoteEditor({ characterId, onError }: {
  characterId: string;
  onError: (message: string) => void;
}): React.ReactElement | null {
  const { updateCharacter } = useCharacterContext();
  const [character, setCharacter] = useState<Character>();
  const [note, setNote] = useState<CharacterNote>();
  const pending = useRef<CharacterNote | null>(null);
  const timer = useRef<number | undefined>(undefined);

  useEffect(() => {
    let live = true;
    void characterDb.getCharacter(characterId).then((loaded) => {
      if (!live || !loaded) return;
      setCharacter(loaded);
      setNote(characterNote(loaded));
    });
    return () => {
      live = false;
    };
  }, [characterId]);

  const save = useCallback(async () => {
    window.clearTimeout(timer.current);
    const next = pending.current;
    if (!next) return;
    pending.current = null;
    try {
      const latest = await characterDb.getCharacter(characterId);
      if (!latest) return;
      const { extensions } = withCharacterNote(latest, next);
      await updateCharacter(characterId, { data: { extensions } });
    } catch {
      onError("Could not save the character's note");
    }
  }, [characterId, onError, updateCharacter]);

  const saveRef = useRef(save);
  useEffect(() => {
    saveRef.current = save;
  }, [save]);
  useEffect(() => () => void saveRef.current(), []);

  // An async read-then-write is cut off when the page unloads.
  useEffect(() => registerPageHideFlush(() => {
    if (!pending.current || !character) return;
    characterDb.putCharacterBeforeUnload({
      ...character,
      data: withCharacterNote(character, pending.current),
      updatedAt: new Date().toISOString(),
    });
  }), [character]);

  if (!character || !note) return null;

  const change = (patch: Partial<CharacterNote>) => {
    const next = { ...note, ...patch };
    setNote(next);
    pending.current = next;
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => void save(), SAVE_DELAY_MS);
  };

  return (
    <div id="chat-character-note-row" className="scroll-mt-4 px-4 py-3">
      <label htmlFor="chat-character-note" className="block text-sm text-fg">Character&apos;s note</label>
      <p className="mb-2 text-xs text-fg-muted">Saved on {character.name}&apos;s card, not in this preset.</p>
      <textarea
        id="chat-character-note"
        value={note.text}
        onChange={(e) => change({ text: e.target.value })}
        rows={3}
        className="field-sizing-content min-h-18 w-full resize-y rounded-lg border border-border-strong bg-surface px-3 py-2.5 text-base text-fg outline-none! focus:ring-2 focus:ring-accent/50 sm:text-sm"
      />
      <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-2 text-sm text-fg-muted">
        <label className="flex items-center gap-2">
          Depth
          <NumberField
            value={note.depth}
            fallback={4}
            min={0}
            max={1000}
            ariaLabel="Character's note depth"
            onCommit={(depth) => change({ depth })}
            className={`${controlClass} w-20`}
          />
        </label>
        <label className="flex items-center gap-2">
          Role
          <select
            value={note.role}
            onChange={(e) => change({ role: Number(e.target.value) as LorebookDepthRole })}
            aria-label="Character's note role"
            className={controlClass}
          >
            {DEPTH_ROLE_OPTIONS.map((option) => (
              <option key={option.value} value={option.value}>{option.label}</option>
            ))}
          </select>
        </label>
      </div>
    </div>
  );
}
