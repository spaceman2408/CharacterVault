import type { CharacterBook, CharacterSpec } from '../../../db/characterTypes';
import { createEmptyCharacterBook } from '../../../db/characterTypes';
import type { ActionResult, ParsedAction } from '../../core/types';
import {
  CHARACTER_AGENT_FIELD_IDS,
  emptyCharacterSpec,
  isCharacterAgentFieldId,
  setFieldValue,
} from '../character/fields';
import { addEntry } from '../lorebook/tools';
import { CREATE_ITEM_TOOL } from './schemas';
import { VAULT_ITEM_TYPES, type VaultDraft, type VaultItemType, type VaultSource } from './source';
import { itemName, sameName } from './names';

export const MAX_CREATES_PER_RUN = 10;

type Parsed<T> = { ok: true; value: T } | { ok: false; message: string };

function parseList(raw: string | undefined): unknown[] | null {
  if (!raw?.trim()) return [];
  try {
    const parsed: unknown = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : null;
  } catch {
    return null;
  }
}

function parseGreetings(raw: string | undefined): string[] {
  const list = parseList(raw);
  return (list ? list.map(String) : [raw!]).filter((greeting) => greeting.trim());
}

function entryHeaders(entry: Record<string, unknown>): Record<string, string> {
  return Object.fromEntries(
    Object.entries(entry)
      .filter(([key, value]) => key !== 'content' && value != null)
      .map(([key, value]) => [key, Array.isArray(value) ? value.join(', ') : String(value)]),
  );
}

function buildBook(name: string, description: string, raw: string | undefined): Parsed<CharacterBook> {
  const entries = parseList(raw);
  if (!entries) return { ok: false, message: 'error: entries must be a list of {name, keys, content}' };
  let book: CharacterBook = { ...createEmptyCharacterBook(name), description };
  for (const [index, entry] of entries.entries()) {
    if (!entry || typeof entry !== 'object') return { ok: false, message: `error: entry ${index + 1} is not {name, keys, content}` };
    const fields = entry as Record<string, unknown>;
    const added = addEntry(book, {
      name: 'add_entry', headers: entryHeaders(fields), body: String(fields.content ?? ''),
    });
    if (!added.result.ok) return { ok: false, message: `error: entry ${index + 1}: ${added.result.message.replace(/^error: /, '')}` };
    book = added.book;
  }
  return { ok: true, value: book };
}

function buildSpec(name: string, description: string, headers: Record<string, string>): CharacterSpec {
  let spec: CharacterSpec = { ...emptyCharacterSpec(), name, description };
  for (const id of CHARACTER_AGENT_FIELD_IDS) {
    if (id !== 'name' && id !== 'description' && headers[id]) spec = setFieldValue(spec, id, headers[id]);
  }
  return { ...spec, alternate_greetings: parseGreetings(headers.alternate_greetings) };
}

function ignoredFields(type: VaultItemType, headers: Record<string, string>): string[] {
  const known = {
    character: ['alternate_greetings', 'entries'],
    lorebook: ['entries'],
    persona: ['title'],
  }[type];
  return Object.keys(headers).filter((key) =>
    !['type', 'name', 'description', ...known].includes(key)
    && !(type === 'character' && isCharacterAgentFieldId(key)));
}

function buildDraft(action: ParsedAction): Parsed<VaultDraft> {
  const { headers } = action;
  const type = VAULT_ITEM_TYPES.find((known) => known === headers.type?.trim().toLowerCase());
  if (!type) return { ok: false, message: `error: type must be ${VAULT_ITEM_TYPES.join(', ')}` };
  const name = headers.name?.trim() ?? '';
  if (!name) return { ok: false, message: 'error: name is empty' };
  const description = headers.description ?? action.body;
  if (type !== 'lorebook' && !description.trim()) return { ok: false, message: 'error: description is empty' };
  if (type === 'persona') return { ok: true, value: { type, name, title: headers.title?.trim() ?? '', description } };

  const book = buildBook(name, type === 'lorebook' ? description : '', headers.entries);
  if (!book.ok) return book;
  if (type === 'lorebook') return { ok: true, value: { type, name, description, book: book.value } };
  const spec = buildSpec(name, description, headers);
  return { ok: true, value: { type, name, spec, book: book.value } };
}

/** Saves a new item right away. Never touches an existing one, so a taken name is refused. */
export async function createItem(source: VaultSource, action: ParsedAction): Promise<ActionResult> {
  const fail = (message: string): ActionResult => ({ ok: false, toolName: CREATE_ITEM_TOOL, message });
  const draft = buildDraft(action);
  if (!draft.ok) return fail(draft.message);
  const { value } = draft;
  const taken = (await source.list()).find((row) => row.type === value.type && sameName(row.name, value.name));
  if (taken) {
    return fail(`error: a ${value.type} named “${itemName(taken)}” already exists\nIts id is ${taken.id}. Use another name, or ask the user.`);
  }
  const id = await source.create(value);
  const entries = value.type === 'persona' ? 0 : value.book.entries.length;
  const size = entries > 0 ? ` (${entries} ${entries === 1 ? 'entry' : 'entries'})` : '';
  const ignored = ignoredFields(value.type, action.headers);
  return {
    ok: true,
    toolName: CREATE_ITEM_TOOL,
    message: [
      `Created ${value.type} “${itemName(value)}”${size}`,
      `id ${id}`,
      'Saved in the vault. Your editing tools still change only the open item.',
      ignored.length > 0 ? `ignored unknown fields: ${ignored.join(', ')}` : '',
    ].filter(Boolean).join('\n'),
  };
}
