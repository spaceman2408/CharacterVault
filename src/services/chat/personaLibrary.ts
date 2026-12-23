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

export function activePersona(library: PersonaLibrary): PersonaEntry {
  return library.items.find(item => item.id === library.activeId) ?? fallbackPersona(library.items);
}

export function chatPersona(library: PersonaLibrary, personaId?: string): PersonaEntry {
  return (personaId && library.items.find(item => item.id === personaId)) || activePersona(library);
}

export function withPersonaLibrary(chat: ChatSettings, library: PersonaLibrary): ChatSettings {
  return { ...chat, personaLibrary: library, persona: readPersona(activePersona(library)) };
}
