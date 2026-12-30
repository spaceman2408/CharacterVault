import type { ActionResult, ParsedAction } from '../../core/types';
import type { CharacterReviewPayload, LorebookReviewPayload } from '../../review/types';
import { fieldLabel, parseGreetingIndex } from '../character/fields';
import { addGreeting, deleteGreeting, replaceInField, replaceInGreeting, updateField, updateGreeting } from '../character/tools';
import { entryName } from '../../../utils/lorebookEntryName';
import {
  addEntry, deleteEntry, findEntryById, replaceInEntry, updateBookSettings, updateEntry,
} from '../lorebook/tools';
import type { PersonaReview } from '../persona/createHost';
import { replaceText } from '../replaceText';
import { flat, itemName } from './names';
import { parsePart, type ItemPart } from './parts';
import { UPDATE_ITEM_TOOL } from './schemas';
import type { VaultItem, VaultItemType } from './source';

export const MAX_ITEMS_CHANGED_PER_RUN = 10;
export const MAX_ITEM_UPDATES_PER_RUN = 100;

/** What a run changed in an item other than the open one. */
export interface ItemEdit {
  type: VaultItemType;
  id: string;
  name: string;
  payload: unknown;
}

/** Resolves to null while another run has the item. */
export type ClaimItem = (type: VaultItemType, id: string) => Promise<(() => void) | null>;

/** One run's changes to items that are not open. Nothing here saves; they only ever go to review. */
export interface VaultEdits {
  update: (item: VaultItem, action: ParsedAction) => Promise<ActionResult>;
  /** The item with this run's changes. */
  current: (item: VaultItem) => VaultItem;
  waiting: () => ItemEdit[];
  /** Lets other runs have the items again. */
  release: () => void;
}

type Edited = { item: VaultItem; what: string; changed: boolean } | { error: string };

const wants = (raw: string | undefined) => /^(true|yes|1)$/i.test(raw?.trim() ?? '');

function outcome(result: ActionResult, item: VaultItem, changed: boolean, what: string): Edited {
  return result.ok ? { item, what, changed } : { error: result.message };
}

function replaceVerb(message: string): string {
  return `Replaced ${/ — replaced (\d+)/.exec(message)?.[1] ?? 1} in`;
}

function editPersona(item: Extract<VaultItem, { type: 'persona' }>, part: ItemPart, edit: EditArgs): Edited {
  if (part.kind !== 'persona') return { error: 'error: a persona has only name, title, and description' };
  const before = item[part.id];
  let text = edit.remove ? '' : edit.action.body;
  let verb = edit.remove ? 'Cleared' : 'Updated';
  if (edit.old != null) {
    const applied = replaceText(before, edit.old, edit.next, false);
    if (!applied.ok) return { error: applied.message };
    text = applied.text;
    verb = `Replaced ${applied.count} in`;
  }
  if (part.id === 'name') text = text.trim();
  if (part.id !== 'title' && !text.trim()) return { error: `error: a persona needs a ${part.id}` };
  return { item: { ...item, [part.id]: text }, what: `${verb} ${part.id}`, changed: text !== before };
}

interface EditArgs {
  action: ParsedAction;
  /** The snippet to replace, when only a snippet changes. */
  old?: string;
  next: string;
  remove: boolean;
}

function editSpec(item: Extract<VaultItem, { type: 'character' }>, part: ItemPart, edit: EditArgs): Edited | undefined {
  const { spec } = item;
  const call = (name: string, headers: Record<string, string>, body = edit.action.body): ParsedAction => ({
    name, headers: { ...headers, ...(edit.old != null && { old: edit.old, new: edit.next }) }, body,
  });
  if (part.kind === 'field') {
    if (part.id === 'name' && (edit.remove || (edit.old == null && !edit.action.body.trim()))) {
      return { error: 'error: a character needs a name' };
    }
    const applied = edit.old != null
      ? replaceInField(spec, call('replace_in_field', { id: part.id }))
      : updateField(spec, call('update_field', { id: part.id }, edit.remove ? '' : undefined));
    const verb = edit.old != null ? replaceVerb(applied.result.message) : edit.remove ? 'Cleared' : 'Updated';
    if (part.id === 'name' && !applied.spec.name.trim()) return { error: 'error: a character needs a name' };
    return outcome(applied.result, { ...item, name: applied.spec.name, spec: applied.spec }, applied.changed, `${verb} ${fieldLabel(part.id)}`);
  }
  if (part.kind === 'new-greeting') {
    const applied = addGreeting(spec, call('add_greeting', {}));
    return outcome(applied.result, { ...item, spec: applied.spec }, applied.changed, `Added greeting ${applied.spec.alternate_greetings?.length ?? 0}`);
  }
  if (part.kind === 'greeting') {
    const headers = { index: part.index };
    const applied = edit.remove ? deleteGreeting(spec, call('delete_greeting', headers))
      : edit.old != null ? replaceInGreeting(spec, call('replace_in_greeting', headers))
        : updateGreeting(spec, call('update_greeting', headers));
    const verb = edit.remove ? 'Deleted' : edit.old != null ? replaceVerb(applied.result.message) : 'Updated';
    const number = (parseGreetingIndex(part.index, spec.alternate_greetings?.length ?? 0) ?? 0) + 1;
    return outcome(applied.result, { ...item, spec: applied.spec }, applied.changed, `${verb} greeting ${number}`);
  }
  return undefined;
}

/** The rest go to the entry tools. */
const OWN_ARGS = new Set(['id', 'part', 'delete', 'old', 'new']);

function editBook(
  item: Exclude<VaultItem, { type: 'persona' }>, original: VaultItem, part: ItemPart, edit: EditArgs,
): Edited | undefined {
  const { book } = item;
  const fields = Object.fromEntries(Object.entries(edit.action.headers).filter(([key]) => !OWN_ARGS.has(key)));
  if (part.kind === 'book') {
    if (edit.old != null) return { error: `error: send the whole ${part.id} as content` };
    if (part.id === 'name' && (edit.remove || !edit.action.body.trim())) return { error: 'error: a lorebook needs a name' };
    const applied = updateBookSettings(book, {
      name: 'update_book_settings', headers: { [part.id]: edit.remove ? '' : edit.action.body.trim() }, body: '',
    });
    return outcome(applied.result, { ...item, book: applied.book }, applied.changed, `Updated ${part.id}`);
  }
  if (part.kind === 'new-entry') {
    const taken = original.type === 'persona' ? [] : original.book.entries.map((entry) => entry.id);
    const applied = addEntry(book, { name: 'add_entry', headers: fields, body: edit.action.body }, new Set(), new Set(taken));
    const added = applied.entryId == null ? undefined : findEntryById(applied.book.entries, applied.entryId);
    return outcome(applied.result, { ...item, book: applied.book }, applied.changed, `Added “${flat(added ? entryName(added) : '')}”`);
  }
  if (part.kind !== 'entry') return undefined;
  const headers = { id: String(part.entry.id) };
  if (edit.old != null && Object.keys(fields).length > 0) {
    return { error: 'error: send old and new alone, and the other fields in another call' };
  }
  const applied = edit.remove ? deleteEntry(book, { name: 'delete_entry', headers, body: '' })
    : edit.old != null
      ? replaceInEntry(book, { name: 'replace_in_entry', headers: { ...headers, old: edit.old, new: edit.next }, body: '' })
      : updateEntry(book, { name: 'update_entry', headers: { ...fields, ...headers }, body: edit.action.body });
  const verb = edit.remove ? 'Deleted' : edit.old != null ? replaceVerb(applied.result.message) : 'Updated';
  const label = flat(entryName(part.entry)) || `entry ${part.entry.id}`;
  return outcome(applied.result, { ...item, book: applied.book }, applied.changed, `${verb} “${label}”`);
}

function editItem(item: VaultItem, original: VaultItem, action: ParsedAction): Edited {
  const rawPart = action.headers.part?.trim() ?? '';
  const part = parsePart(item, rawPart);
  if (!part) {
    return { error: `error: “${itemName(item)}” has no part "${flat(rawPart, 40)}"\nRead it without part for its outline. To add one, use new greeting or new entry.` };
  }
  const edit: EditArgs = {
    action,
    ...(action.headers.old && { old: action.headers.old }),
    next: action.headers.new ?? action.body,
    remove: wants(action.headers.delete),
  };
  const settings = part.kind === 'entry' && Object.keys(action.headers).some((key) => !['id', 'part'].includes(key));
  if (!edit.remove && edit.old == null && !action.body.trim() && !settings) {
    return { error: 'error: content is empty\nTo remove this part, send delete: true.' };
  }
  if (item.type === 'persona') return editPersona(item, part, edit);
  const edited = (item.type === 'character' ? editSpec(item, part, edit) : undefined) ?? editBook(item, original, part, edit);
  return edited ?? { error: 'error: that part cannot be changed' };
}

function payloadOf(original: VaultItem, proposed: VaultItem): CharacterReviewPayload | LorebookReviewPayload | PersonaReview | undefined {
  if (original.type === 'character' && proposed.type === 'character') {
    return {
      originalSpec: original.spec,
      originalBook: original.book,
      ...(proposed.spec !== original.spec && { proposedSpec: proposed.spec }),
      ...(proposed.book !== original.book && { proposedBook: proposed.book }),
    };
  }
  if (original.type === 'lorebook' && proposed.type === 'lorebook') {
    return { originalBook: original.book, proposedBook: proposed.book };
  }
  if (original.type === 'persona' && proposed.type === 'persona') {
    const entry = ({ id, name, title, description }: typeof original) => ({ id, name, title, description });
    return { original: entry(original), proposed: entry(proposed) };
  }
  return undefined;
}

export function createVaultEdits(claim: ClaimItem = async () => () => undefined): VaultEdits {
  const edits = new Map<string, { original: VaultItem; proposed: VaultItem; release: () => void }>();
  let updates = 0;
  const fail = (message: string): ActionResult => ({ ok: false, toolName: UPDATE_ITEM_TOOL, message });

  return {
    current: (item) => edits.get(item.id)?.proposed ?? item,

    async update(item, action) {
      const known = edits.get(item.id);
      if (updates >= MAX_ITEM_UPDATES_PER_RUN) return fail(`limit: max ${MAX_ITEM_UPDATES_PER_RUN} changes to other items per run`);
      if (!known && edits.size >= MAX_ITEMS_CHANGED_PER_RUN) {
        return fail(`limit: max ${MAX_ITEMS_CHANGED_PER_RUN} other items changed per run`);
      }
      const original = known?.original ?? structuredClone(item);
      const edited = editItem(known?.proposed ?? original, original, action);
      if ('error' in edited) return fail(edited.error);
      const where = `in “${itemName(original)}” (${original.type})\nid ${original.id}`;
      if (!edited.changed) return { ok: true, toolName: UPDATE_ITEM_TOOL, message: `No change ${where}` };
      if (known) {
        known.proposed = edited.item;
      } else {
        const release = await claim(original.type, original.id);
        if (!release) return fail(`error: “${itemName(original)}” is being worked on in another chat\nTell the user to try again once that is done.`);
        edits.set(original.id, { original, proposed: edited.item, release });
      }
      updates += 1;
      return {
        ok: true,
        toolName: UPDATE_ITEM_TOOL,
        message: `${edited.what} ${where}\nNot saved yet: the user reviews it after this run.`,
      };
    },

    waiting: () => [...edits.values()].flatMap(({ original, proposed }) => {
      if (JSON.stringify(original) === JSON.stringify(proposed)) return [];
      return [{ type: original.type, id: original.id, name: original.name, payload: payloadOf(original, proposed) }];
    }),

    release() {
      edits.forEach((edit) => edit.release());
      edits.clear();
    },
  };
}
