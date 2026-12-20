import { afterEach, describe, expect, it, vi } from 'vitest';
import { createTransfers } from './transfers.js';

afterEach(() => vi.unstubAllGlobals());

function fixture(allowFastTransfers) {
    vi.stubGlobal('location', { origin: 'http://127.0.0.1:8000' });
    vi.stubGlobal('document', { createElement: () => ({ style: {} }) });
    const powerUserSettings = {
        personas: { 'one.png': 'Same', 'two.png': 'Same' },
        persona_descriptions: {
            'one.png': { description: 'A', role: 2, connections: [{ type: 'character', id: 'a' }], extra: 123 },
            'two.png': { description: 'B' },
        },
        persona_description: 'A',
    };
    const saved = { power_user: structuredClone(powerUserSettings), username: 'Same', user_avatar: 'one.png' };
    const app = {
        settingsReady: true,
        saveSettings: vi.fn(async () => { saved.power_user = structuredClone(powerUserSettings); }),
        setUserName: vi.fn(name => { saved.username = name; }),
        default_user_avatar: 'default.png',
        getThumbnailUrl: (_, key) => '/thumbnails/' + key,
    };
    const personas = {
        user_avatar: 'one.png',
        setPersonaDescription: vi.fn(),
        initUserAvatar: vi.fn(),
        getUserAvatars: vi.fn(async () => ['one.png']),
        initPersona: vi.fn(async (key, name, description) => {
            powerUserSettings.personas[key] = name;
            powerUserSettings.persona_descriptions[key] = { description };
        }),
    };
    const context = {
        powerUserSettings, getRequestHeaders: () => ({}), characterId: 0, characters: [{ avatar: 'test.png' }],
        POPUP_TYPE: { CONFIRM: 2 }, POPUP_RESULT: { AFFIRMATIVE: 1, NEGATIVE: 0 }, callGenericPopup: vi.fn(async () => 1),
        characterCards: { import: vi.fn(async () => ['test_1.png']) },
    };
    const backups = { setItem: vi.fn(), removeItem: vi.fn() };
    const user = { getCurrentUserHandle: () => 'demo' };
    const images = new Map([['one.png', new Blob(['before'], { type: 'image/png' })]]);
    vi.stubGlobal('fetch', vi.fn(async (path, init) => {
        if (path === '/api/users/me') return Response.json({ handle: 'demo' });
        if (path === '/api/settings/get') return Response.json({ settings: JSON.stringify(saved) });
        if (path === '/api/avatars/upload') {
            const key = init.body.get('overwrite_name');
            images.set(key, init.body.get('avatar'));
            return Response.json({ path: key });
        }
        if (path === '/api/characters/export' || path === '/default.png') return new Response(images.get('one.png'));
        const img = images.get(path.split('/').at(-1));
        return img ? new Response(img) : new Response(null, { status: 404 });
    }));
    const prepareCard = vi.fn(async () => ({ source: 'st', character: { spec: 'chara_card_v2', data: { name: 'Test' } }, avatar: null }));
    const { run } = createTransfers({ app, personas, user, context: () => context, connected: () => true, origin: 'https://vault.test', backups, allowFastTransfers, prepareCard });
    return { run, app, personas, images, context, backups, saved };
}

describe('SillyTavern companion', () => {
    it('requires both opt-ins for each request to the configured origin', async () => {
        let trusted = '';
        const { run, context } = fixture(origin => trusted === origin);
        await run('character.get', null, true);
        trusted = 'https://other.test';
        await run('character.get', null, true);
        trusted = 'https://vault.test';
        await run('character.get');
        await run('character.get', null, 'true');
        expect(context.callGenericPopup).toHaveBeenCalledTimes(4);
        const card = await run('character.get', null, true);
        expect(card.source).toBe('st');
        await run('character.add', new File(['{}'], 'test.json', { type: 'application/json' }), true);
        expect(context.callGenericPopup).toHaveBeenCalledTimes(4);
        trusted = '';
        await run('character.get', null, true);
        expect(context.callGenericPopup).toHaveBeenCalledTimes(5);
    });

    it('still checks account and persona conflicts when both sides allow fast transfers', async () => {
        const { run, saved, app, context } = fixture(() => true);
        const { items } = await run('personas.list', null, true);
        saved.power_user.personas['one.png'] = 'Another tab';
        await expect(run('personas.save', { ...items[0], description: 'Changed' }, true)).rejects.toThrow('Persona changed');
        fetch.mockResolvedValueOnce(Response.json({ handle: 'someone-else' }));
        await expect(run('character.get', null, true)).rejects.toThrow('account changed');
        expect(context.callGenericPopup).not.toHaveBeenCalled();
        expect(app.saveSettings).not.toHaveBeenCalled();
    });

    it('distinguishes identical names, warns on missing portraits and preserves metadata and active mirrors', async () => {
        const { run, saved, backups, personas } = fixture();
        const { items, warnings } = await run('personas.list');
        expect(items.map(item => item.key)).toEqual(['one.png', 'two.png']);
        expect(warnings).toHaveLength(1);
        const result = await run('personas.save', { ...items[0], name: 'Edited', description: 'Updated' });
        expect(result.metadata).toEqual({ ...items[0].metadata, description: 'Updated' });
        expect(result.digest).not.toBe(items[0].digest);
        expect(saved.username).toBe('Edited');
        expect(saved.power_user.persona_description).toBe('Updated');
        expect(saved.power_user.personas['two.png']).toBe('Same');
        expect(personas.setPersonaDescription).toHaveBeenCalled();
        expect(backups.removeItem).toHaveBeenCalled();
    });

    it('declines stale portraits and concurrent server changes before writing', async () => {
        const { run, saved, images, app } = fixture();
        const { items } = await run('personas.list');
        const payload = { ...items[0], description: 'Updated' };
        images.set('one.png', new Blob(['changed'], { type: 'image/png' }));
        await expect(run('personas.save', payload)).rejects.toThrow('Persona changed');
        saved.power_user.personas['one.png'] = 'Other tab';
        const refreshed = (await run('personas.list')).items[0];
        await expect(run('personas.save', { ...refreshed, description: 'Updated' })).rejects.toThrow('Persona changed');
        expect(app.saveSettings).not.toHaveBeenCalled();
    });

    it('keeps a recovery copy on unverified writes', async () => {
        const { run, app, backups } = fixture();
        const { items } = await run('personas.list');
        app.saveSettings.mockResolvedValueOnce(undefined);
        await expect(run('personas.save', { ...items[0], description: 'Changed' })).rejects.toThrow('could not be verified');
        expect(backups.setItem).toHaveBeenCalledWith(expect.any(String), items[0]);
        expect(backups.removeItem).not.toHaveBeenCalled();
    });

    it('blocks updates if another persona changed in storage since the tab loaded', async () => {
        const { run, app, saved } = fixture();
        const { items } = await run('personas.list');
        saved.power_user.personas['two.png'] = 'External change';
        await expect(run('personas.save', { ...items[0], description: 'Edit' })).rejects.toThrow('Persona changed');
        expect(app.saveSettings).not.toHaveBeenCalled();
    });

    it('creates a new avatar without selecting it', async () => {
        const { run, saved } = fixture();
        const result = await run('personas.save', { name: 'Same', description: 'New' });
        expect(result.key).toMatch(/^cv-.*\.png$/);
        expect(result.metadata.description).toBe('New');
        expect(saved.user_avatar).toBe('one.png');
    });

    it('uploads and refreshes a replaced portrait without losing the linked key', async () => {
        const { run, personas } = fixture();
        const { items } = await run('personas.list');
        const avatar = new Blob(['replacement'], { type: 'image/png' });
        const result = await run('personas.save', { ...items[0], description: 'Changed', avatar });
        expect(result.key).toBe('one.png');
        expect(await result.avatar.text()).toBe('replacement');
        expect(personas.initUserAvatar).toHaveBeenCalledWith('one.png');
    });

    it('requires explicit approval, sends the live card package and imports new cards', async () => {
        const { run, context } = fixture();
        context.callGenericPopup.mockResolvedValueOnce(0);
        await expect(run('personas.list')).rejects.toThrow('cancelled');
        expect(await run('character.get')).toMatchObject({ source: 'st', character: { data: { name: 'Test' } } });
        const file = new File(['png'], 'test.png', { type: 'image/png' });
        expect(await run('character.add', file)).toBe('test_1.png');
        expect(context.characterCards.import).toHaveBeenCalledWith([file]);
        const json = new File(['{}'], 'test.json', { type: 'application/json' });
        await run('character.add', json);
        expect(context.characterCards.import).toHaveBeenCalledWith([json]);
        context.callGenericPopup.mockImplementationOnce(async () => { context.characterId = 1; return 1; });
        await expect(run('character.get')).rejects.toThrow('Selected character changed');
    });
});
