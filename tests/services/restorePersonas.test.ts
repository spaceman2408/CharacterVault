import { describe, expect, it } from 'vitest';
import type { PersonaEntry, PersonaLibrary } from '../../src/db/characterTypes';
import { normalizePersonaLibrary, restorePersonas } from '../../src/services/chat/personaLibrary';

const link = { profile: 'local', key: 'wren.png', digest: 'd', metadata: {} };
const starter: PersonaEntry = { id: 'legacy', name: '', description: '' };
const wren: PersonaEntry = { id: 'wren', name: 'Wren', description: 'A mapmaker.', avatar: 'data:image/png;base64,b2xk', link };
const keeper: PersonaEntry = { id: 'keeper', name: 'Keeper', description: '' };
const library = (items: PersonaEntry[], activeId = items[0].id): PersonaLibrary => ({ version: 1, activeId, items });

describe('restorePersonas', () => {
  it('takes the whole backup when the vault only has the unused starter', () => {
    const backup = library([wren, starter], 'wren');
    expect(restorePersonas(library([starter]), backup)).toEqual(backup);
  });

  it('keeps personas the backup does not have', () => {
    const merged = restorePersonas(library([keeper, wren, starter]), library([wren, starter], 'wren'));
    expect(merged.items).toEqual([keeper, wren, starter]);
    expect(merged.activeId).toBe('wren');
  });

  it('keeps the starter persona active when it was active on both sides', () => {
    const merged = restorePersonas(library([keeper, starter], 'legacy'), library([wren, starter], 'legacy'));
    expect(merged).toEqual(library([keeper, starter, wren], 'legacy'));
  });

  it('keeps both versions of a persona changed since the backup, once', () => {
    const edited = { ...wren, description: 'A sailor now.' };
    const backup = library([wren]);
    const merged = restorePersonas(library([edited]), backup);
    expect(merged.items[0]).toEqual(edited);
    expect(merged.items[1]).toMatchObject({ name: 'Wren', description: 'A mapmaker.', avatar: wren.avatar });
    expect(merged.items[1].id).not.toBe('wren');
    expect(merged.activeId).toBe(merged.items[1].id);
    expect(() => normalizePersonaLibrary(merged)).not.toThrow();
    expect(restorePersonas(merged, backup)).toEqual(merged);
  });

  it('keeps the active persona when the backup only has the unused starter', () => {
    expect(restorePersonas(library([keeper]), library([starter]))).toEqual(library([keeper]));
  });

  it('does not link two personas to the same SillyTavern one', () => {
    const merged = restorePersonas(library([{ ...keeper, link }]), library([wren]));
    expect(merged.items[1].link).toBeUndefined();
    expect(() => normalizePersonaLibrary(merged)).not.toThrow();
  });
});
