import { describe, expect, it, vi } from 'vitest';
import { normalizeChatSettings } from '../../src/services/chat/chatPresets';
import { chatPersona, withPersonaLibrary } from '../../src/services/chat/personaLibrary';
import { importPersonas, previewPersonas, sendPersona } from '../../src/services/companion/personas';
import { parseInvitation, type Connection } from '../../src/services/companion/connection';
import { normalizeBackupData } from '../../src/services/SettingsBackupService';

const origin = 'http://127.0.0.1:8000';
const profile = origin + '/fixture';
const link = { profile, key: 'a.png', digest: 'original', metadata: { description: 'old', extra: { custom: true } } };
const person = { id: 'p1', name: 'Alex', description: 'local', link };
const avatar = 'data:image/png;base64,AAAA';
const library = { version: 1 as const, activeId: person.id, items: [person] };

function connection(result: unknown): Connection {
  return { origin, profile, request: vi.fn().mockResolvedValue(result), disconnect: vi.fn(),
    vaultFast: false, tavernFast: false, setFast: vi.fn() };
}

describe('persona library', () => {
  it.each([{}, { name: 'Alex' }, { description: '  multi\nline  ' }])('migrates partial data idempotently', persona => {
    const chat = normalizeChatSettings({ persona });
    expect(chat.personaLibrary.items).toEqual([{ id: 'legacy', name: '', description: '', ...persona }]);
    expect(normalizeChatSettings(chat)).toEqual(chat);
  });

  it('preserves links, unknown fields, portrait and active selection through backup normalization', () => {
    const entries = { ...library, items: [{ ...person, avatar }] };
    const chat = withPersonaLibrary(normalizeChatSettings({}), entries);
    const restored = normalizeBackupData(JSON.parse(JSON.stringify({ chat }))).chat;
    expect(restored?.personaLibrary).toEqual(entries);
    expect(restored?.persona).toEqual({ name: 'Alex', description: 'local' });
  });

  it('keeps the last opened time through normalization and a SillyTavern replace', () => {
    const lastOpenedAt = '2026-01-01T00:00:00.000Z';
    const opened = { ...library, items: [{ ...person, lastOpenedAt }] };
    expect(normalizeChatSettings({ personaLibrary: opened }).personaLibrary.items[0].lastOpenedAt).toBe(lastOpenedAt);
    expect(importPersonas(opened, [{ ...person, id: 'x' }], true).items[0].lastOpenedAt).toBe(lastOpenedAt);
  });

  it('rejects unsupported library versions and duplicate ids before a restore', () => {
    expect(() => normalizeChatSettings({ personaLibrary: { ...library, version: 2 } })).toThrow();
    expect(() => normalizeChatSettings({ personaLibrary: { ...library, items: [person, person] } })).toThrow();
  });

  it('matches by profile and avatar key, preserves IDs and requires opt-in replacement', () => {
    const edited = { ...person, id: 'other', description: 'remote' };
    const second = { ...person, id: 'second', link: { ...link, profile: 'elsewhere' } };
    const original = { ...library, items: [{ ...person, avatar }] };
    expect(importPersonas(original, [edited], false)).toEqual(original);
    const next = importPersonas(original, [edited, second], true);
    expect(next.items).toEqual([{ ...person, avatar, description: 'remote' }, second]);
    expect(next.activeId).toBe(person.id);
    expect(original.items[0].description).toBe('local');
  });

  it('warns on unsafe and colliding keys and keeps same-name personas separate', async () => {
    const data = { ...link, name: 'Same' };
    const result = await previewPersonas(connection({
      items: [data, { ...data, key: 'A.png' }, { ...data, key: 'b.png' }, { ...data, key: '../x.png' }],
      warnings: ['Missing avatar'],
    }));
    expect(result.items.map(item => item.link?.key)).toEqual(['a.png', 'b.png']);
    expect(result.warnings).toHaveLength(3);
  });

  it('sends the source digest only on linked updates and blocks a different profile', async () => {
    const client = connection({ ...link, digest: 'new', name: person.name, metadata: { description: person.description } });
    await expect(sendPersona(client, { ...person, link: { ...link, profile: 'other' } }, true)).rejects.toThrow();
    expect(client.request).not.toHaveBeenCalled();
    const updated = await sendPersona(client, person, true);
    expect(updated.link?.digest).toBe('new');
    expect(client.request).toHaveBeenCalledWith('personas.save', expect.objectContaining({ key: 'a.png', digest: 'original' }));
    await sendPersona(client, person, false);
    expect(client.request).toHaveBeenLastCalledWith('personas.save', expect.objectContaining({ key: undefined, digest: undefined }));
  });

  it('migrates titles from SillyTavern metadata, keeps a cleared title and sends titles back', async () => {
    const titled = { ...person, link: { ...link, metadata: { ...link.metadata, title: 'Pilot' } } };
    const read = (items: object[]) => normalizeChatSettings({ personaLibrary: { ...library, items } }).personaLibrary.items[0];
    expect(read([titled]).title).toBe('Pilot');
    expect(read([{ ...titled, title: '' }]).title).toBe('');
    const client = connection({ ...link, digest: 'new', name: person.name, metadata: { description: person.description, title: 'Captain' } });
    const saved = await sendPersona(client, { ...person, title: 'Captain' }, true);
    expect(saved.title).toBe('Captain');
    expect(client.request).toHaveBeenCalledWith('personas.save', expect.objectContaining({ title: 'Captain' }));
    await expect(sendPersona(client, { ...person, title: 'Other' }, true)).rejects.toThrow(/Unexpected/);
  });

  it('accepts exact secure and loopback origins with a session only', () => {
    const session = crypto.randomUUID();
    const invitation = (origin: string) => parseInvitation(new URLSearchParams({ origin, session }));
    expect(invitation(origin)).toEqual({ origin, session });
    expect(invitation('https://example.org')).toBeTruthy();
    expect(invitation('https://example.org/path')).toBeNull();
    expect(invitation('http://example.org')).toBeNull();
    expect(parseInvitation(new URLSearchParams({ origin }))).toBeNull();
  });
});

it('uses the chat persona and falls back to the default when it is unset or deleted', () => {
  const lib = { version: 1 as const, activeId: 'p1', items: [person, { id: 'p2', name: 'Sam', description: 'chat' }] };
  expect(chatPersona(lib, 'p2').name).toBe('Sam');
  expect(chatPersona(lib).name).toBe('Alex');
  expect(chatPersona(lib, 'deleted').name).toBe('Alex');
});
