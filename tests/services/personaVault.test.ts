import { describe, expect, it } from 'vitest';
import { copyPersona, deletePersona, readPersonaFile, savePersona } from '../../src/services/chat/personaVault';

const original = {
  id: 'a', name: 'Sam', description: 'Pilot', avatar: 'data:image/png;base64,AAAA',
  link: { profile: 'local', key: 'a.png', metadata: {}, digest: 'first' },
};
const other = { id: 'b', name: 'Sam', description: 'Sailor' };
const library = { version: 1 as const, items: [original, other], activeId: original.id };

describe('Persona Vault', () => {
  it('duplicates the portrait and description with an independent identity and no link', () => {
    const entry = copyPersona(original);
    expect(entry.id).not.toBe(original.id);
    expect(entry.link).toBeUndefined();
    expect(entry.avatar).toBe(original.avatar);
    expect(entry.description).toBe(original.description);
    expect(savePersona(library, entry, false).activeId).toBe(original.id);
    expect(savePersona(library, entry, true).activeId).toBe(entry.id);
    expect(library.items).toHaveLength(2);
  });

  it('updates only the selected record and refuses to overwrite stale edits', () => {
    const change = { ...original, description: 'Flight instructor' };
    const updated = savePersona(library, change, false, original);
    expect(updated.items).toEqual([change, other]);
    expect(() => savePersona(updated, original, false, original)).toThrow(/changed/);
    expect(() => deletePersona(updated, original)).toThrow(/changed/);
  });

  it('keeps a valid selection when deleting the active entry and protects the last entry', () => {
    const next = deletePersona(library, original);
    expect(next.activeId).toBe(other.id);
    expect(() => deletePersona(next, other)).toThrow(/at least one/);
  });

  it('hands over to the first persona by name when the active one is deleted', () => {
    const items = [original, { ...other, name: 'Zoe' }, { id: 'c', name: 'alex', description: '' }, { id: 'd', name: '', description: '' }];
    expect(deletePersona({ ...library, items }, original).activeId).toBe('c');
  });

  it('discards embedded links and identifiers when importing a portable copy', async () => {
    const encoded = { kind: 'charactervault-persona', version: 1, persona: { ...original, avatar: undefined } };
    const file = new File([JSON.stringify(encoded)], 'copy.persona.json');
    const copy = await readPersonaFile(file);
    expect(copy.id).not.toBe(original.id);
    expect(copy.name).toBe(original.name);
    expect(copy.link).toBeUndefined();
    await expect(readPersonaFile(new File(['{}'], 'wrong.json'))).rejects.toThrow(/CharacterVault/);
  });
});
