import { v4 as uuid } from 'uuid';
import { characterDb, thumbnailKey } from '../../db/CharacterDatabase';
import type { PersonaEntry, PersonaLibrary } from '../../db/characterTypes';
import { characterSettingsService } from '../CharacterSettingsService';
import { normalizeChatSettings } from './chatPresets';
import { fallbackPersona, normalizePersonaLibrary, withPersonaLibrary } from './personaLibrary';
import { generatePortraitThumbnail } from '../../utils/thumbnail';

export async function readPersonaVault(portraits: boolean): Promise<PersonaLibrary> {
  const raw = await characterDb.settings.get('app-settings');
  const library = normalizeChatSettings(raw?.chat).personaLibrary;
  if (portraits) {
    const images = await characterDb.personaPortraits.bulkGet(library.items.map(item => item.id));
    library.items.forEach((item, index) => {
      if (images[index]) item.avatar = images[index];
    });
  }
  return library;
}

export function commitPersonas(update: (current: PersonaLibrary) => PersonaLibrary) {
  const tables = [characterDb.settings, characterDb.personaPortraits, characterDb.thumbnails];
  return characterDb.transaction('rw', tables, async () => {
    const settings = await characterSettingsService.getSettings({ includePortraits: true });
    const chat = normalizeChatSettings(settings.chat);
    const next = normalizePersonaLibrary(update(chat.personaLibrary));
    await characterSettingsService.saveSettings({ ...settings, chat: withPersonaLibrary(chat, next) }, chat.personaLibrary);
  });
}

export function checkPersona(current: PersonaLibrary, expected: PersonaEntry) {
  const entry = current.items.find(item => item.id === expected.id);
  if (!entry || entry.name !== expected.name || entry.description !== expected.description || (entry.title ?? '') !== (expected.title ?? '') ||
    entry.avatar !== expected.avatar || entry.link?.digest !== expected.link?.digest ||
    entry.link?.key !== expected.link?.key || entry.link?.profile !== expected.link?.profile) {
    throw new Error('This persona changed in another view. Reopen it to see the latest version.');
  }
}

export function savePersona(current: PersonaLibrary, entry: PersonaEntry, makeActive: boolean, original?: PersonaEntry): PersonaLibrary {
  if (original) checkPersona(current, original);
  const items = original ? current.items.map(item => item.id === original.id ? entry : item) : [entry, ...current.items];
  return { ...current, items, activeId: makeActive ? entry.id : current.activeId };
}

export function deletePersona(current: PersonaLibrary, original: PersonaEntry): PersonaLibrary {
  checkPersona(current, original);
  if (current.items.length < 2) throw new Error('Keep at least one persona.');
  const items = current.items.filter(item => item.id !== original.id);
  return { ...current, items, activeId: current.activeId === original.id ? fallbackPersona(items).id : current.activeId };
}

export function copyPersona(source?: PersonaEntry): PersonaEntry {
  return {
    id: uuid(),
    name: source ? (source.name.trim() || 'User') + ' copy' : '',
    description: source?.description ?? '',
    title: source?.title,
    avatar: source?.avatar,
  };
}

export async function readPersonaFile(file: File): Promise<PersonaEntry> {
  if (file.size > 16 * 1024 * 1024) throw new Error('Choose a persona JSON file smaller than 16 MB.');
  const data = JSON.parse(await file.text());
  if (data?.kind !== 'charactervault-persona' || data.version !== 1 ||
      typeof data.persona?.name !== 'string' || typeof data.persona.description !== 'string') {
    throw new Error('Choose a persona JSON file exported by CharacterVault.');
  }
  const { name, description, avatar, title } = data.persona;
  if (title !== undefined && typeof title !== 'string') throw new Error('Choose a persona JSON file exported by CharacterVault.');
  if (avatar !== undefined) {
    if (typeof avatar !== 'string' || !/^data:image\/(png|jpeg|webp|gif);base64,/i.test(avatar)) {
      throw new Error('This portrait is not a supported image.');
    }
    const image = new Image();
    image.src = avatar;
    await image.decode();
  }
  return { id: uuid(), name, description, avatar, ...(title ? { title } : {}) };
}

export async function readPersonaEntry(id: string): Promise<PersonaEntry | undefined> {
  const entry = (await readPersonaVault(false)).items.find(item => item.id === id);
  const avatar = entry && await characterDb.personaPortraits.get(id);
  return entry && (avatar ? { ...entry, avatar } : entry);
}

/** Changes only the settings row, so no portraits are loaded for it. */
export async function activatePersona(id: string) {
  await characterDb.transaction('rw', characterDb.settings, async () => {
    const settings = await characterSettingsService.getSettings();
    const chat = normalizeChatSettings(settings.chat);
    if (!chat.personaLibrary.items.some(item => item.id === id)) throw new Error('This persona no longer exists.');
    await characterSettingsService.saveSettings({ ...settings, chat: withPersonaLibrary(chat, { ...chat.personaLibrary, activeId: id }) });
  });
}

export async function markPersonaOpened(id: string) {
  await characterDb.settings.update('app-settings', row => {
    const entry = row.chat?.personaLibrary?.items.find(item => item.id === id);
    if (entry) entry.lastOpenedAt = new Date().toISOString();
  });
}

export type PersonaThumbnails = ReadonlyMap<string, string | undefined>;

export async function readPersonaThumbnails(ids: string[]): Promise<PersonaThumbnails> {
  const stored = await characterDb.thumbnails.bulkGet(ids.map(id => thumbnailKey('persona', id)));
  return new Map(ids.map((id, index) => [id, stored[index]?.image]));
}

const generating = new Set<string>();

export async function ensurePersonaThumbnails(ids: string[]) {
  for (const id of ids) {
    if (generating.has(id)) continue;
    generating.add(id);
    try {
      let portrait = await characterDb.personaPortraits.get(id);
      while (portrait) {
        const source: string = portrait;
        let thumbnail = source;
        try {
          const small = await generatePortraitThumbnail(source);
          if (small.length < source.length) thumbnail = small;
        } catch { /* Keep the original when this browser cannot resize it. */ }
        // Goes again when the portrait was replaced meanwhile: calls for it were skipped by `generating`.
        portrait = await characterDb.transaction('rw', characterDb.personaPortraits, characterDb.thumbnails, async () => {
          const latest = await characterDb.personaPortraits.get(id);
          if (latest !== source) return latest;
          await characterDb.thumbnails.put({ image: thumbnail }, thumbnailKey('persona', id));
          return undefined;
        });
      }
    } finally {
      generating.delete(id);
    }
  }
}
