import { characterDb } from '../../db/CharacterDatabase';
import type { CharacterBook, LorebookListItem, VaultLorebook } from '../../db/characterTypes';
import { dropOpenCharacterPayload, dropOpenLorebookPayload } from '../../utils/workspaceExclusive';
import { lorebookAttachmentService, sameLorebookContent } from '../LorebookAttachmentService';
import { importLorebook } from '../LorebookConverter';
import { lorebookFileStem, lorebookService } from '../LorebookService';
import { lorebookSnapshotService } from '../LorebookSnapshotService';
import { CHARACTERS_CHANGED } from './characters';
import type { Connection } from './connection';

export const LOREBOOKS_CHANGED = 'cv:lorebooks-changed';

export type NameClash = 'replace' | 'copy';

export interface TavernLorebook {
  name: string;
  book: CharacterBook;
}

function isObject(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === 'object' && !Array.isArray(value);
}

function validName(value: unknown): value is string {
  return typeof value === 'string' && !!value.trim() && !/[\\/:]/.test(value);
}

function validEntry(value: unknown) {
  const text = (field: unknown) => field == null || typeof field === 'string';
  const list = (field: unknown) => field == null || (Array.isArray(field) && field.every(item => typeof item === 'string'));
  return isObject(value) && typeof value.uid === 'number' && text(value.content) && text(value.comment)
    && list(value.key) && list(value.keysecondary);
}

export async function listTavernLorebooks(connection: Connection): Promise<string[]> {
  const raw = await connection.request('lorebooks.list');
  if (!isObject(raw) || !Array.isArray(raw.names)) throw new Error('Invalid SillyTavern library.');
  return [...new Set(raw.names.filter(validName))].sort((a, b) => a.localeCompare(b, undefined, { numeric: true }));
}

export async function fetchTavernLorebooks(connection: Connection, names: string[]) {
  const raw = await connection.request('lorebooks.get', { names });
  if (!isObject(raw) || !Array.isArray(raw.items)) throw new Error('Invalid SillyTavern library.');
  const items: TavernLorebook[] = [];
  for (const item of raw.items) {
    if (!isObject(item) || !validName(item.name) || !names.includes(item.name) || items.some(({ name }) => name === item.name)
      || !isObject(item.data) || !isObject(item.data.entries) || !Object.values(item.data.entries).every(validEntry)) continue;
    const book = importLorebook(item.data);
    if (book) items.push({ name: item.name, book });
  }
  return { items, skipped: names.filter(name => !items.some(item => item.name === name)) };
}

const fileKey = (name: string) => lorebookFileStem(name).toLowerCase();

/** Vault names can hold characters SillyTavern's filenames cannot, so compare both as filenames. */
export function matchingLorebooks<T extends Pick<LorebookListItem, 'name'>>(items: T[], name: string): T[] {
  return items.filter(item => fileKey(item.name) === fileKey(name));
}

/** World Info files have no description or book settings of their own, so empty ones keep the Vault's. */
function mergeBook(existing: VaultLorebook, incoming: CharacterBook): CharacterBook {
  const filled = Object.entries(incoming).filter(([, value]) => value !== undefined && value !== '');
  return {
    ...existing.book,
    ...Object.fromEntries(filled),
    name: existing.book.name,
    extensions: { ...existing.book.extensions, ...incoming.extensions },
    entries: incoming.entries,
  };
}

async function replaceLorebook(id: string, incoming: CharacterBook) {
  const existing = await characterDb.getLorebook(id);
  if (!existing) throw new Error('A lorebook changed. Import again.');
  const book = mergeBook(existing, incoming);
  if (sameLorebookContent(book, existing.book)) return;
  await lorebookSnapshotService.createFromLorebook(existing, 'auto');
  const updated = await lorebookService.update(id, { book, description: book.description || existing.description });
  await lorebookAttachmentService.writeVaultToLinkedCharacters(id, updated);
}

function freeName(name: string, taken: { name: string }[]) {
  let candidate = name;
  for (let index = 2; matchingLorebooks(taken, candidate).length; index++) candidate = `${name} (${index})`;
  return candidate;
}

/** Replaces only when exactly one Vault lorebook has the name; otherwise it adds a copy. */
export async function importTavernLorebooks(incoming: TavernLorebook[], clash: NameClash): Promise<void> {
  const before = await lorebookService.listItems();
  const taken: { name: string }[] = [...before];
  const replaced = new Set<string>();
  // An editor left open behind this page would save its old copy over the import.
  dropOpenCharacterPayload();
  dropOpenLorebookPayload();
  try {
    for (const { name, book } of incoming) {
      const matches = matchingLorebooks(before, name);
      if (clash === 'replace' && matches.length === 1 && !replaced.has(matches[0].id)) {
        replaced.add(matches[0].id);
        await replaceLorebook(matches[0].id, book);
        continue;
      }
      const free = freeName(name, taken);
      await lorebookService.create({ name: free, description: book.description, book: { ...book, name: free } });
      taken.push({ name: free });
    }
  } finally {
    window.dispatchEvent(new Event(LOREBOOKS_CHANGED));
    if (replaced.size) window.dispatchEvent(new Event(CHARACTERS_CHANGED));
  }
}

/** Without `clash`, a name already used in SillyTavern comes back as `exists` and nothing is written. */
export async function sendLorebook(connection: Connection, lorebook: VaultLorebook, clash?: NameClash) {
  const result = await connection.request('lorebooks.save', {
    name: lorebookFileStem(lorebook.name),
    // Through JSON, so SillyTavern gets exactly what a file import would hold.
    data: JSON.parse(await lorebookService.exportToSTBlob(lorebook).blob.text()),
    clash,
  });
  if (isObject(result) && !clash && typeof result.exists === 'string') return { exists: result.exists };
  if (isObject(result) && typeof result.name === 'string') return { name: result.name };
  throw new Error('Check World Info in SillyTavern to verify the export.');
}
