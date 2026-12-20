import { v4 as uuid } from 'uuid';
import { characterDb } from '../../db/CharacterDatabase';
import type { PersonaEntry, PersonaLibrary } from '../../db/characterTypes';
import { characterSettingsService } from '../CharacterSettingsService';
import { normalizeChatSettings } from './chatPresets';
import { normalizePersonaLibrary, withPersonaLibrary } from './personaLibrary';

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
  return characterDb.transaction('rw', characterDb.settings, characterDb.personaPortraits, async () => {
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
  return { ...current, items, activeId: current.activeId === original.id ? items[0].id : current.activeId };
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
