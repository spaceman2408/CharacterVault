import type { PersonaEntry, PersonaLibrary } from '../../db/characterTypes';
import type { Connection } from './connection';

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

async function readEntry(profile: string, raw: unknown): Promise<PersonaEntry> {
  if (!isObject(raw) || typeof raw.key !== 'string' || !raw.key || /[\\/:]/.test(raw.key)
    || typeof raw.name !== 'string' || typeof raw.digest !== 'string' || !raw.digest
    || !isObject(raw.metadata) || (raw.metadata.description != null && typeof raw.metadata.description !== 'string')
    || (raw.metadata.title != null && typeof raw.metadata.title !== 'string')) {
    throw new Error('Invalid SillyTavern persona.');
  }
  return {
    id: crypto.randomUUID(),
    name: raw.name,
    description: raw.metadata.description ?? '',
    ...(raw.metadata.title ? { title: raw.metadata.title } : {}),
    avatar: await decodeAvatar(raw.avatar),
    link: { profile, key: raw.key, digest: raw.digest, metadata: raw.metadata },
  };
}

export interface PersonaPreview {
  items: PersonaEntry[];
  warnings: string[];
}

export async function previewPersonas(connection: Connection): Promise<PersonaPreview> {
  const raw = await connection.request('personas.list');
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

export function linkedEntry(library: PersonaLibrary, incoming: PersonaEntry) {
  const link = incoming.link;
  return link && library.items.find(item => item.link?.profile === link.profile
    && item.link.key.toLowerCase() === link.key.toLowerCase());
}

export function importPersonas(library: PersonaLibrary, items: PersonaEntry[], replace: boolean): PersonaLibrary {
  const next = { ...library, items: [...library.items] };
  for (const incoming of items) {
    const match = linkedEntry(next, incoming);
    if (!match) next.items.push(incoming);
    else if (replace && match.link?.key === incoming.link?.key) {
      next.items[next.items.indexOf(match)] = { ...incoming, id: match.id, avatar: incoming.avatar ?? match.avatar };
    }
  }
  return next;
}

export async function sendPersona(connection: Connection, persona: PersonaEntry, update: boolean) {
  const link = update ? persona.link : undefined;
  if (update && link?.profile !== connection.profile) throw new Error('Connect to the linked profile first.');
  const avatar = persona.avatar ? await (await fetch(persona.avatar)).blob() : undefined;
  const portraitDigest = avatar && Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', await avatar.arrayBuffer())))
    .map(byte => byte.toString(16).padStart(2, '0')).join('');
  const result = await connection.request('personas.save', {
    key: link?.key, digest: link?.digest, name: persona.name, description: persona.description, title: persona.title ?? '',
    avatar: portraitDigest === link?.sentPortraitDigest ? undefined : avatar,
  });
  const saved = await readEntry(connection.profile, result);
  if ((link && link.key !== saved.link?.key) || saved.name !== persona.name || saved.description !== persona.description ||
    (saved.title ?? '') !== (persona.title ?? '')) {
    throw new Error('Unexpected response. Verify the persona in SillyTavern before retrying.');
  }
  // SillyTavern may resize a portrait on upload. Keep the Vault original without resending it on text edits.
  if (saved.link && portraitDigest) {
    saved.link.sentPortraitDigest = portraitDigest;
    saved.avatar = persona.avatar;
  }
  return saved;
}
