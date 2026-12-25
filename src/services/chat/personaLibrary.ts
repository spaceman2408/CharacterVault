import { v4 as uuid } from 'uuid';
import type { ChatPersona, ChatSettings, PersonaEntry, PersonaLibrary, PersonaLink } from '../../db/characterTypes';

function readPersona(raw?: Partial<ChatPersona>): ChatPersona {
  return {
    name: typeof raw?.name === 'string' ? raw.name : '',
    description: typeof raw?.description === 'string' ? raw.description : '',
  };
}

function validLink(link: PersonaLink | undefined): link is PersonaLink {
  return !!link && [link.key, link.profile, link.digest].every(value => typeof value === 'string' && value.length > 0)
    && !!link.metadata && typeof link.metadata === 'object' && !Array.isArray(link.metadata);
}

/** Takes over when no persona is active: the first by name, as the Persona Vault sorts them. */
export function fallbackPersona(items: PersonaEntry[]): PersonaEntry {
  const label = (item: PersonaEntry) => item.name.trim() || 'User';
  return items.reduce((first, item) => (label(item).localeCompare(label(first), undefined, { numeric: true }) < 0 ? item : first));
}

export function normalizePersonaLibrary(raw: PersonaLibrary | undefined, legacy?: ChatPersona): PersonaLibrary {
  if (raw == null) {
    return { version: 1, activeId: 'legacy', items: [{ id: 'legacy', ...readPersona(legacy) }] };
  }
  if (raw.version !== 1 || !Array.isArray(raw.items) || !raw.items.length) {
    throw new Error('Unsupported or empty persona library. Check the backup version.');
  }
  const ids = new Set<string>();
  const links = new Set<string>();
  const items = raw.items.map((item): PersonaEntry => {
    if (typeof item?.id !== 'string' || !item.id || ids.has(item.id)) {
      throw new Error('Missing or duplicate persona ID.');
    }
    ids.add(item.id);
    const entry: PersonaEntry = { id: item.id, ...readPersona(item) };
    // Libraries saved before titles were editable carry them only in the SillyTavern metadata.
    const title = item.title === undefined ? item.link?.metadata?.title : item.title;
    if (typeof title === 'string') entry.title = title;
    if (typeof item.lastOpenedAt === 'string') entry.lastOpenedAt = item.lastOpenedAt;
    if (item.avatar) {
      if (typeof item.avatar !== 'string' || !/^data:image\/(png|jpeg|webp|gif);base64,/i.test(item.avatar)) {
        throw new Error('Invalid persona portrait. Use PNG, JPEG, GIF or WebP.');
      }
      entry.avatar = item.avatar;
    }
    if (item.link) {
      if (!validLink(item.link)) throw new Error('Invalid SillyTavern persona link.');
      const key = JSON.stringify([item.link.profile, item.link.key.toLowerCase()]);
      if (links.has(key)) throw new Error('Duplicate SillyTavern persona link.');
      links.add(key);
      entry.link = item.link;
    }
    return entry;
  });
  return { version: 1, activeId: ids.has(raw.activeId) ? raw.activeId : fallbackPersona(items).id, items };
}

const samePersona = (a: PersonaEntry, b: PersonaEntry) =>
  a.name === b.name && a.description === b.description && (a.title ?? '') === (b.title ?? '') && a.avatar === b.avatar;

const withoutUnusedStarter = (items: PersonaEntry[]) =>
  items.filter(item => item.id !== 'legacy' || !samePersona(item, { id: '', name: '', description: '' }));

/**
 * Adds a backup's personas. The vault's own are never changed or removed: when both have
 * a different version of the same persona, the backup's becomes a new one.
 */
export function restorePersonas(current: PersonaLibrary, backup: PersonaLibrary): PersonaLibrary {
  if (!withoutUnusedStarter(current.items).length) return backup;
  const kept = current.items;
  const linkKey = ({ link }: PersonaEntry) => link && JSON.stringify([link.profile, link.key.toLowerCase()]);
  const links = new Set(kept.map(linkKey));
  const items = [...kept];
  let { activeId } = backup;
  for (const item of withoutUnusedStarter(backup.items)) {
    const sameId = kept.find(own => own.id === item.id);
    const match = sameId && kept.find(own => samePersona(own, item));
    const id = match?.id ?? (sameId ? uuid() : item.id);
    if (!match) items.push({ ...item, id, link: links.has(linkKey(item)) ? undefined : item.link });
    if (item.id === backup.activeId) activeId = id;
  }
  if (!items.some(item => item.id === activeId)) activeId = current.activeId;
  return { version: 1, activeId, items };
}

export function activePersona(library: PersonaLibrary): PersonaEntry {
  return library.items.find(item => item.id === library.activeId) ?? fallbackPersona(library.items);
}

export function chatPersona(library: PersonaLibrary, personaId?: string): PersonaEntry {
  return (personaId && library.items.find(item => item.id === personaId)) || activePersona(library);
}

export function withPersonaLibrary(chat: ChatSettings, library: PersonaLibrary): ChatSettings {
  return { ...chat, personaLibrary: library, persona: readPersona(activePersona(library)) };
}
