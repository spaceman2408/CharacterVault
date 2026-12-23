import type { PersonaEntry, PersonaLibrary } from '../../db/characterTypes';
import { showEphemeralToast } from '../../utils/ephemeralToast';
import { checkPersona, commitPersonas, readPersonaEntry, readPersonaVault } from '../chat/personaVault';
import type { Connection } from './connection';
import { sameTavernProfile } from '../../utils/tavernProfile';

function isObject(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === 'object' && !Array.isArray(value);
}

async function decodeAvatar(value: unknown): Promise<string | undefined> {
  if (value === undefined) return undefined;
  if (!(value instanceof Blob) || !/^image\/(png|jpeg|webp|gif)$/.test(value.type) || value.size > 10 * 1024 * 1024) {
    throw new Error('Unsupported portrait type or size.');
  }
  const bitmap = await createImageBitmap(value);
  bitmap.close();
  return new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error('Could not read portrait.'));
    reader.readAsDataURL(value);
  });
}

async function digestOf(blob: Blob) {
  return Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', await blob.arrayBuffer())))
    .map(byte => byte.toString(16).padStart(2, '0')).join('');
}

async function readEntry(profile: string, raw: unknown): Promise<PersonaEntry> {
  if (!isObject(raw) || typeof raw.key !== 'string' || !raw.key || /[\\/:]/.test(raw.key)
    || typeof raw.name !== 'string' || typeof raw.digest !== 'string' || !raw.digest
    || !isObject(raw.metadata) || (raw.metadata.description != null && typeof raw.metadata.description !== 'string')
    || (raw.metadata.title != null && typeof raw.metadata.title !== 'string')) {
    throw new Error('Invalid SillyTavern persona.');
  }
  const avatar = await decodeAvatar(raw.avatar);
  return {
    id: crypto.randomUUID(),
    name: raw.name,
    description: raw.metadata.description ?? '',
    ...(raw.metadata.title ? { title: raw.metadata.title } : {}),
    avatar,
    link: {
      profile, key: raw.key, digest: raw.digest, name: raw.name, metadata: raw.metadata,
      ...(avatar ? { portraitDigest: await digestOf(raw.avatar as Blob) } : {}),
    },
  };
}

export interface PersonaPreview {
  items: PersonaEntry[];
  warnings: string[];
}

export async function previewPersonas(connection: Connection): Promise<PersonaPreview> {
  const raw = await connection.request('personas.list');
  // Portraits in this list are thumbnails.
  if (!isObject(raw) || !Array.isArray(raw.items)) throw new Error('Invalid SillyTavern library.');
  const warnings = Array.isArray(raw.warnings) ? raw.warnings.filter(w => typeof w === 'string') : [];
  const items: PersonaEntry[] = [];
  const seen = new Set<string>();
  for (const item of raw.items) {
    try {
      const entry = await readEntry(connection.profile, item);
      const key = entry.link!.key.toLowerCase();
      if (seen.has(key)) throw new Error('Duplicate key.');
      seen.add(key);
      items.push(entry);
    } catch {
      warnings.push('Skipped a duplicate or invalid persona. Check portrait format and size (10 MB max).');
    }
  }
  return { items, warnings };
}

export async function fetchPersonas(connection: Connection, chosen: PersonaEntry[]): Promise<PersonaEntry[]> {
  const items: PersonaEntry[] = [];
  for (const { link } of chosen) {
    const entry = await readEntry(connection.profile, await connection.request('personas.get', { key: link!.key }));
    if (entry.link!.key !== link!.key) throw new Error('Unexpected response. Import again.');
    items.push(entry);
  }
  return items;
}

export function linkedEntry(library: PersonaLibrary, incoming: PersonaEntry) {
  const link = incoming.link;
  if (!link) return undefined;
  const matches = library.items.filter(item => item.link?.key.toLowerCase() === link.key.toLowerCase()
    && sameTavernProfile(item.link.profile, link.profile));
  return matches.find(item => item.link?.profile === link.profile) ?? matches[0];
}

export function importPersonas(library: PersonaLibrary, items: PersonaEntry[], replace: boolean): PersonaLibrary {
  const next = { ...library, items: [...library.items] };
  for (const incoming of items) {
    const match = linkedEntry(next, incoming);
    if (!match) next.items.push(incoming);
    else if (replace && match.link?.key === incoming.link?.key) {
      next.items[next.items.indexOf(match)] = { ...incoming, id: match.id, avatar: incoming.avatar ?? match.avatar, lastOpenedAt: match.lastOpenedAt };
    }
  }
  return next;
}

type PersonaStatus = 'added' | 'updated' | 'unchanged' | 'conflict';

/** Without a value from the last transfer there is no telling which side changed, so a difference counts as both. */
function compare(base: string | undefined, vault: string, tavern: string) {
  const differs = vault !== tavern;
  return { vault: differs && vault !== base, tavern: differs && tavern !== base };
}

/** Merges a persona sent from SillyTavern into its linked one. A conflict means the Vault copy has edits of its own. */
export async function mergePersona(match: PersonaEntry, incoming: PersonaEntry, replace: boolean): Promise<{ status: PersonaStatus; entry: PersonaEntry }> {
  const base = match.link!;
  const next = incoming.link!;
  const text = (value: unknown) => typeof value === 'string' ? value : '';
  const fields = [
    compare(base.name, match.name, incoming.name),
    compare(text(base.metadata.description), match.description, incoming.description),
    compare(text(base.metadata.title), match.title ?? '', incoming.title ?? ''),
  ];
  let portrait = { vault: false, tavern: false };
  if (next.portraitDigest) {
    const current = match.avatar && await digestOf(await (await fetch(match.avatar)).blob());
    const same = current === next.portraitDigest;
    portrait = {
      vault: !!current && !same && current !== (base.sentPortraitDigest ?? base.portraitDigest),
      tavern: !same && next.portraitDigest !== base.portraitDigest,
    };
  }
  const changes = [...fields, portrait];
  const link = { ...next, ...(base.sentPortraitDigest ? { sentPortraitDigest: base.sentPortraitDigest } : {}) };
  if (!changes.some(change => change.tavern)) return { status: 'unchanged', entry: { ...match, link } };
  if (!replace && changes.some(change => change.vault)) return { status: 'conflict', entry: match };
  if (!portrait.vault && !portrait.tavern) return { status: 'updated', entry: { ...incoming, id: match.id, avatar: match.avatar, link, lastOpenedAt: match.lastOpenedAt } };
  return { status: 'updated', entry: { ...incoming, id: match.id, lastOpenedAt: match.lastOpenedAt } };
}

export async function receiveTavernPersona(payload: unknown, profile: string): Promise<{ status: PersonaStatus }> {
  if (!isObject(payload)) throw new Error('Expected a SillyTavern persona.');
  const incoming = await readEntry(profile, payload.persona);
  const linked = linkedEntry(await readPersonaVault(false), incoming);
  if (!linked) {
    await commitPersonas(current => {
      if (linkedEntry(current, incoming)) throw new Error('This persona was just added. Send it again.');
      return importPersonas(current, [incoming], false);
    });
    showEphemeralToast({ type: 'success', title: `Added ${incoming.name || 'a persona'} from SillyTavern` });
    return { status: 'added' };
  }
  if (linked.link!.key !== incoming.link!.key) throw new Error('Another persona in your Vault uses this image filename.');
  if (linked.link!.digest === incoming.link!.digest) return { status: 'unchanged' };
  const match = await readPersonaEntry(linked.id);
  if (!match) throw new Error('This persona changed in CharacterVault. Send it again.');
  const { status, entry } = await mergePersona(match, incoming, payload.replace === true);
  if (status !== 'conflict') {
    await commitPersonas(current => {
      checkPersona(current, match);
      return { ...current, items: current.items.map(item => item.id === match.id ? entry : item) };
    });
  }
  if (status === 'updated') showEphemeralToast({ type: 'success', title: `Updated ${entry.name || 'a persona'} from SillyTavern` });
  return { status };
}

export async function sendPersona(connection: Connection, persona: PersonaEntry, update: boolean) {
  const link = update ? persona.link : undefined;
  if (update && !sameTavernProfile(link?.profile, connection.profile)) throw new Error('Connect to the linked profile first.');
  const avatar = persona.avatar ? await (await fetch(persona.avatar)).blob() : undefined;
  const portraitDigest = avatar && await digestOf(avatar);
  const result = await connection.request('personas.save', {
    key: link?.key, digest: link?.digest, name: persona.name, description: persona.description, title: persona.title ?? '',
    avatar: portraitDigest === link?.sentPortraitDigest ? undefined : avatar,
  });
  const saved = await readEntry(connection.profile, result);
  if ((link && link.key !== saved.link?.key) || saved.name !== persona.name || saved.description !== persona.description ||
    (saved.title ?? '') !== (persona.title ?? '')) {
    throw new Error('Unexpected response. Verify the persona in SillyTavern before retrying.');
  }
  // The same file may also be linked through the other local address, and a library can't hold one link twice.
  if (link && saved.link) saved.link.profile = link.profile;
  // SillyTavern may resize a portrait on upload. Keep the Vault original without resending it on text edits.
  if (saved.link && portraitDigest) {
    saved.link.sentPortraitDigest = portraitDigest;
    saved.avatar = persona.avatar;
  }
  return saved;
}
