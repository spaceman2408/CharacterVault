import { beforeEach, expect, it, vi } from 'vitest';
import type { PersonaEntry, PersonaLibrary } from '../../src/db/characterTypes';
import { commitPersonas, readPersonaVault, savePersona } from '../../src/services/chat/personaVault';
import { normalizePersonaLibrary } from '../../src/services/chat/personaLibrary';
import { receiveTavernPersona, sendPersona } from '../../src/services/companion/personas';
import type { Connection } from '../../src/services/companion/connection';

vi.mock('../../src/utils/ephemeralToast', () => ({ showEphemeralToast: vi.fn() }));
vi.mock('../../src/services/chat/personaVault', async importOriginal => {
  let library: PersonaLibrary = { version: 1, activeId: 'first', items: [{ id: 'first', name: 'Sam', description: '' }] };
  return {
    ...await importOriginal<object>(),
    readPersonaVault: async (portraits: boolean) => ({
      ...library, items: library.items.map(({ avatar, ...item }) => portraits && avatar ? { ...item, avatar } : item),
    }),
    readPersonaEntry: async (id: string) => library.items.find(item => item.id === id),
    commitPersonas: async (update: (current: PersonaLibrary) => PersonaLibrary) => { library = normalizePersonaLibrary(update(library)); },
  };
});

const profile = 'http://127.0.0.1:8000/fixture';
const image = (text: string) => new Blob([text], { type: 'image/png' });
const dataUrl = (text: string) => 'data:image/png;base64,' + btoa(text);

class Reader {
  result = '';
  onload?: () => void;
  readAsDataURL(blob: Blob) {
    void blob.text().then(text => { this.result = `data:${blob.type};base64,` + btoa(text); this.onload?.(); });
  }
}
vi.stubGlobal('FileReader', Reader);
vi.stubGlobal('createImageBitmap', vi.fn(async () => ({ close() {} })));

let key = '';
const persona = (changes: object = {}) => ({
  key, name: 'Zachary', digest: 'one', metadata: { description: 'Owns a conglomerate.' }, avatar: image('face'), ...changes,
});
const receive = (changes?: object, replace = false) => receiveTavernPersona({ persona: persona(changes), replace }, profile);
const stored = async () => (await readPersonaVault(true)).items.filter(item => item.link?.key === key);
const edit = async (changes: Partial<PersonaEntry>) => {
  const [entry] = await stored();
  await commitPersonas(current => savePersona(current, { ...entry, ...changes }, false, entry));
};

beforeEach(() => { key = crypto.randomUUID() + '.png'; });

it('adds a persona once and leaves it alone while SillyTavern has nothing new', async () => {
  const { activeId } = await readPersonaVault(false);
  expect(await receive()).toEqual({ status: 'added' });
  expect((await readPersonaVault(false)).activeId).toBe(activeId);
  await edit({ description: 'Edited here.' });
  expect(await receive()).toEqual({ status: 'unchanged' });
  expect(await stored()).toMatchObject([{ name: 'Zachary', description: 'Edited here.', avatar: dataUrl('face') }]);
});

it('updates text and portrait in place', async () => {
  await receive();
  const [{ id }] = await stored();
  const changes = { digest: 'two', name: 'Zach', metadata: { description: 'New.', title: 'CEO' }, avatar: image('smile') };
  expect(await receive(changes)).toEqual({ status: 'updated' });
  expect(await stored()).toMatchObject([{ id, name: 'Zach', description: 'New.', title: 'CEO', avatar: dataUrl('smile'), link: { digest: 'two' } }]);
});

it('keeps the link current when only SillyTavern metadata changed', async () => {
  await receive();
  await edit({ name: 'Mine' });
  expect(await receive({ digest: 'two', metadata: { description: 'Owns a conglomerate.', depth: 4 } })).toEqual({ status: 'unchanged' });
  expect(await stored()).toMatchObject([{ name: 'Mine', link: { digest: 'two', metadata: { depth: 4 } } }]);
});

it.each([{ name: 'Mine' }, { description: 'Mine' }, { title: 'Mine' }, { avatar: dataUrl('mine') }])(
  'asks before replacing an edit made in the Vault: %o', async changes => {
    await receive();
    await edit(changes);
    const next = { digest: 'two', metadata: { description: 'New.' } };
    expect(await receive(next)).toEqual({ status: 'conflict' });
    expect(await stored()).toMatchObject([{ ...changes, link: { digest: 'one' } }]);
    expect(await receive(next, true)).toEqual({ status: 'updated' });
    expect(await stored()).toMatchObject([{ name: 'Zachary', description: 'New.', avatar: dataUrl('face'), link: { digest: 'two' } }]);
    expect((await stored())[0].title ?? '').toBe('');
  });

it('keeps the original portrait of a persona SillyTavern re-encoded', async () => {
  const entry: PersonaEntry = { id: crypto.randomUUID(), name: 'Zachary', description: 'Owns a conglomerate.', avatar: dataUrl('original') };
  const request = vi.fn(async () => persona());
  const { link } = await sendPersona({ profile, request } as unknown as Connection, entry, false);
  await commitPersonas(current => savePersona(current, { ...entry, link }, false));
  expect(await receive({ digest: 'two', metadata: { description: 'New.' } })).toEqual({ status: 'updated' });
  expect(await stored()).toMatchObject([{ description: 'New.', avatar: dataUrl('original') }]);
  expect(await receive({ digest: 'three', metadata: { description: 'New.' }, avatar: image('other') })).toEqual({ status: 'updated' });
  expect(await stored()).toMatchObject([{ avatar: dataUrl('other') }]);
});

it('rejects a malformed persona', async () => {
  await expect(receive({ key: '../x.png' })).rejects.toThrow('Invalid SillyTavern persona');
  await expect(receiveTavernPersona(null, profile)).rejects.toThrow();
});

it('treats localhost and 127.0.0.1 as one SillyTavern', async () => {
  const other = 'http://localhost:8000/fixture';
  await receive();
  const changes = { digest: 'two', name: 'Zach' };
  expect(await receiveTavernPersona({ persona: persona(changes) }, other)).toEqual({ status: 'updated' });
  const [entry] = await stored();
  expect(entry).toMatchObject({ name: 'Zach', link: { profile: other } });

  const request = vi.fn(async () => persona({ digest: 'three', name: 'Zed' }));
  const saved = await sendPersona({ profile, request } as unknown as Connection, { ...entry, name: 'Zed', description: 'Owns a conglomerate.' }, true);
  expect(request).toHaveBeenCalledWith('personas.save', expect.objectContaining({ key, digest: 'two' }));
  expect(saved.link).toMatchObject({ profile: other, digest: 'three' });
});
