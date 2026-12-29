import type { CharacterBook, CharacterSpec, PersonaEntry } from '../../db/characterTypes';
import { createEmptyCharacterBook } from '../../db/characterTypes';
import { characterDb } from '../../db/CharacterDatabase';
import { itemWord } from '../../services/agentReviewStore';
import { saveCard, saveLorebook, snapshotCard, snapshotLorebook } from '../../services/backgroundSaves';
import { commitPersonas, readPersonaVault } from '../../services/chat/personaVault';
import { openInAnotherTab } from '../../utils/editingLocks';
import { showEphemeralToast } from '../../utils/ephemeralToast';
import type { PersonaReview } from '../hosts/persona/createHost';
import type { ItemEdit } from '../hosts/vault/edits';
import { applyCharacterReview, applyLorebookReview, reviewCharacterChanges, reviewLorebookChanges } from '../review/diff';
import { applyPersonaReview, personaChanges } from '../review/persona';
import type {
  AgentReviewChange, AppliedCharacterReview, CharacterReviewPayload, LorebookReviewPayload, ReviewDecisions,
} from '../review/types';
import { saveReview, type SaveRules } from './saves';
import type { ReviewResult } from './types';

type Card = { spec: CharacterSpec; book: CharacterBook };

const cardRules = (id: string): SaveRules<CharacterReviewPayload, Card, AppliedCharacterReview> => ({
  type: 'character',
  id,
  changes: reviewCharacterChanges,
  apply: applyCharacterReview,
  write: (build) => saveCard(id, (latest) => build(latest) ?? {}),
});

const lorebookRules = (id: string): SaveRules<LorebookReviewPayload, CharacterBook, CharacterBook> => ({
  type: 'lorebook',
  id,
  changes: reviewLorebookChanges,
  apply: applyLorebookReview,
  write: (build) => saveLorebook(id, build),
});

const personaRules = (id: string): SaveRules<PersonaReview, PersonaEntry, PersonaEntry> => ({
  type: 'persona',
  id,
  changes: personaChanges,
  apply: (pending, decisions, latest) => applyPersonaReview(latest, personaChanges(pending, latest), decisions),
  write: async (build) => {
    let found = false;
    await commitPersonas((current) => {
      const latest = current.items.find((item) => item.id === id);
      if (!latest) return current;
      found = true;
      const next = build(latest);
      return next ? { ...current, items: current.items.map((item) => (item.id === id ? next : item)) } : current;
    });
    return found;
  },
});

export interface OtherReview extends ItemEdit {
  changes: AgentReviewChange[];
  /** The item is gone, so there is nothing to change. */
  deleted: boolean;
}

/** What a waiting edit would change in the item as it is now. */
export async function loadOtherReview(edit: ItemEdit): Promise<OtherReview> {
  const { id, payload } = edit;
  if (edit.type === 'character') {
    const card = await characterDb.getCharacter(id);
    if (!card) return { ...edit, changes: [], deleted: true };
    const latest = { spec: card.data.spec, book: card.data.characterBook ?? createEmptyCharacterBook(card.name) };
    return { ...edit, name: card.name, changes: reviewCharacterChanges(payload as CharacterReviewPayload, latest), deleted: false };
  }
  if (edit.type === 'lorebook') {
    const lorebook = await characterDb.getLorebook(id);
    if (!lorebook) return { ...edit, changes: [], deleted: true };
    return { ...edit, name: lorebook.name, changes: reviewLorebookChanges(payload as LorebookReviewPayload, lorebook.book), deleted: false };
  }
  const persona = (await readPersonaVault(false)).items.find((item) => item.id === id);
  if (!persona) return { ...edit, changes: [], deleted: true };
  return { ...edit, name: persona.name, changes: personaChanges(payload as PersonaReview, persona), deleted: false };
}

/** Saves the approved changes to an item that is not open. `busy` means nothing was written yet. */
export async function applyOtherReview(
  { type, id, name, payload, changes }: OtherReview,
  decisions: ReviewDecisions,
  renumbered: Map<number, number>,
): Promise<ReviewResult | 'busy'> {
  if (await openInAnotherTab(id).catch(() => false)) {
    showEphemeralToast({
      type: 'error',
      title: `“${name}” was not saved`,
      message: `This ${itemWord(type)} is open in another tab. Close it there, then apply again.`,
      durationMs: 6000,
    });
    return 'busy';
  }
  if (type === 'character') {
    await snapshotCard(id);
    return saveReview(cardRules(id), payload as CharacterReviewPayload, changes, decisions, renumbered);
  }
  if (type === 'lorebook') {
    await snapshotLorebook(id);
    return saveReview(lorebookRules(id), payload as LorebookReviewPayload, changes, decisions, renumbered);
  }
  return saveReview(personaRules(id), payload as PersonaReview, changes, decisions, renumbered);
}
