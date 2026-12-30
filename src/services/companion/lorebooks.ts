import { characterDb } from '../../db/CharacterDatabase';
import type { CharacterBook, LorebookListItem, VaultLorebook } from '../../db/characterTypes';
import { editorOpenHere, openInEditor } from '../../utils/editingLocks';
import { showEphemeralToast } from '../../utils/ephemeralToast';
import { dropOpenCharacterPayload, dropOpenLorebookPayload } from '../../utils/workspaceExclusive';
import { sameTavernProfile } from '../../utils/tavernProfile';
import { lorebookAttachmentService, sameLorebookContent } from '../LorebookAttachmentService';
import { importLorebook, normalizeCardBook } from '../LorebookConverter';
import { lorebookFileStem, lorebookService } from '../LorebookService';
import { computeLorebookPayloadHash, lorebookSnapshotService } from '../LorebookSnapshotService';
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

function readWorld(raw: unknown): TavernLorebook | null {
  if (!isObject(raw) || !validName(raw.name) || !isObject(raw.data) || !isObject(raw.data.entries)
    || !Object.values(raw.data.entries).every(validEntry)) return null;
  const book = importLorebook(raw.data);
  return book && { name: raw.name, book };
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
    const world = readWorld(item);
    if (world && names.includes(world.name) && !items.some(({ name }) => name === world.name)) items.push(world);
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

const strings = (value: unknown) => Array.isArray(value) ? value.filter(item => typeof item === 'string') : [];

/** The filter as SillyTavern 1.20 rewrites it on load, or undefined when it filters nothing. */
function currentFilter(filter: unknown) {
  if (Array.isArray(filter)) return filter.length ? filter : undefined;
  if (!isObject(filter)) return undefined;
  const names = strings(filter.names);
  const tags = strings(filter.tags);
  const state = filter.isExclude ? 'excluded' : 'oneOf';
  const items = [
    ...names.map(name => ({ type: 'character', name, state })),
    ...tags.map(name => ({ type: 'tag', name, state: !filter.isExclude && names.length ? 'required' : state })),
  ];
  return items.length ? items : undefined;
}

/**
 * SillyTavern 1.20 changes the stored filter without an edit, so compare every form of it as one.
 * Links made before 2026-12-30 stored "use global" case matching as false, so null still counts as false.
 */
function comparable(book: CharacterBook): CharacterBook {
  return {
    ...book,
    entries: book.entries.map(source => {
      const entry = source.case_sensitive === null ? { ...source, case_sensitive: false } : source;
      if (!entry.extensions || !('characterFilter' in entry.extensions)) return entry;
      const { characterFilter, ...extensions } = entry.extensions;
      const filter = currentFilter(characterFilter);
      return { ...entry, extensions: filter ? { ...extensions, characterFilter: filter } : extensions };
    }),
  };
}

const sameBook = (left: CharacterBook, right: CharacterBook) => sameLorebookContent(comparable(left), comparable(right));

const digestOf = (book: CharacterBook) =>
  computeLorebookPayloadHash({ name: '', tags: [], book: normalizeCardBook(comparable({ ...book, name: '' })) });

async function linkLorebook(lorebook: VaultLorebook, profile: string, { name, book }: TavernLorebook) {
  await characterDb.setLorebookTavernLink(lorebook.id, {
    profile, name, tavernDigest: await digestOf(book), vaultDigest: await digestOf(lorebook.book),
  });
}

async function addLorebook({ name, book }: TavernLorebook, taken: { name: string }[]) {
  const free = freeName(name, taken);
  return lorebookService.create({ name: free, description: book.description, book: { ...book, name: free } });
}

async function replaceLorebook(id: string, incoming: CharacterBook) {
  const existing = await characterDb.getLorebook(id);
  if (!existing) throw new Error('A lorebook changed. Import again.');
  const book = mergeBook(existing, incoming);
  if (sameBook(book, existing.book)) return existing;
  await lorebookSnapshotService.createFromLorebook(existing, 'auto');
  const updated = await lorebookService.update(id, { book, description: book.description || existing.description });
  await lorebookAttachmentService.writeVaultToLinkedCharacters(id);
  return updated;
}

function freeName(name: string, taken: { name: string }[]) {
  let candidate = name;
  for (let index = 2; matchingLorebooks(taken, candidate).length; index++) candidate = `${name} (${index})`;
  return candidate;
}

/** Replaces only when exactly one Vault lorebook has the name; otherwise it adds a copy. */
export async function importTavernLorebooks(incoming: TavernLorebook[], clash: NameClash, profile: string): Promise<void> {
  const before = await lorebookService.listItems();
  const taken: { name: string }[] = [...before];
  const replaced = new Set<string>();
  // An editor left open behind this page would save its old copy over the import.
  dropOpenCharacterPayload();
  dropOpenLorebookPayload();
  try {
    for (const world of incoming) {
      const { name, book } = world;
      const matches = matchingLorebooks(before, name);
      if (clash === 'replace' && matches.length === 1 && !replaced.has(matches[0].id)) {
        replaced.add(matches[0].id);
        await linkLorebook(await replaceLorebook(matches[0].id, book), profile, world);
        continue;
      }
      const created = await addLorebook(world, taken);
      await linkLorebook(created, profile, world);
      taken.push(created);
    }
  } finally {
    window.dispatchEvent(new Event(LOREBOOKS_CHANGED));
    if (replaced.size) window.dispatchEvent(new Event(CHARACTERS_CHANGED));
  }
}

type LorebookStatus = 'added' | 'updated' | 'unchanged' | 'conflict';

/** Without `clash`, a Vault version that would lose something comes back as `conflict` and nothing is written. */
export async function receiveTavernLorebook(payload: unknown, profile: string): Promise<{ status: LorebookStatus }> {
  const world = readWorld(payload);
  if (!world) throw new Error('Expected a SillyTavern lorebook.');
  const clash = (payload as { clash?: unknown }).clash;
  const items = await lorebookService.listItems();
  const links = items.filter(({ tavern }) => tavern?.name === world.name && sameTavernProfile(tavern.profile, profile));
  const linked = links.find(({ tavern }) => tavern?.profile === profile) ?? links[0];
  const named = matchingLorebooks(items, world.name).filter(({ tavern }) => !sameTavernProfile(tavern?.profile, profile));
  const target = linked ?? (named.length === 1 ? named[0] : undefined);
  const existing = target && clash !== 'copy' ? await characterDb.getLorebook(target.id) : undefined;

  if (!existing) {
    await linkLorebook(await addLorebook(world, items), profile, world);
    window.dispatchEvent(new Event(LOREBOOKS_CHANGED));
    showEphemeralToast({ type: 'success', title: `Added ${world.name} from SillyTavern` });
    return { status: 'added' };
  }

  const link = linked && existing.tavern;
  if (link?.tavernDigest === await digestOf(world.book)) return { status: 'unchanged' };
  if (sameBook(mergeBook(existing, world.book), existing.book)) {
    await linkLorebook(existing, profile, world);
    return { status: 'unchanged' };
  }
  if (clash !== 'replace' && link?.vaultDigest !== await digestOf(existing.book)) return { status: 'conflict' };

  // An open editor would save its old copy over the update.
  const cards = await characterDb.getCharacterIdsLinkedToLorebook(existing.id);
  if (await openInEditor([existing.id, ...cards])) {
    throw new Error(`Close ${existing.name} or its linked character in CharacterVault, then send again.`);
  }
  if (!editorOpenHere()) {
    dropOpenCharacterPayload();
    dropOpenLorebookPayload();
  }
  await linkLorebook(await replaceLorebook(existing.id, world.book), profile, world);
  window.dispatchEvent(new Event(LOREBOOKS_CHANGED));
  window.dispatchEvent(new Event(CHARACTERS_CHANGED));
  showEphemeralToast({ type: 'success', title: `Updated ${existing.name} from SillyTavern` });
  return { status: 'updated' };
}

/** Without `clash`, a name already used in SillyTavern comes back as `exists` and nothing is written. */
export async function sendLorebook(connection: Connection, lorebook: VaultLorebook, clash?: NameClash) {
  // Through JSON, so SillyTavern gets exactly what a file import would hold.
  const data: unknown = JSON.parse(await lorebookService.exportToSTBlob(lorebook).blob.text());
  const result = await connection.request('lorebooks.save', { name: lorebookFileStem(lorebook.name), data, clash });
  if (isObject(result) && !clash && typeof result.exists === 'string') return { exists: result.exists };
  if (isObject(result) && typeof result.name === 'string') {
    const sent = readWorld({ name: result.name, data });
    if (sent) await linkLorebook(lorebook, connection.profile, sent);
    return { name: result.name };
  }
  throw new Error('Check World Info in SillyTavern to verify the export.');
}
