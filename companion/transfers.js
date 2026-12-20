function check(condition, message) {
    if (!condition) throw new Error(message);
}

async function hash(blob) {
    const bytes = await crypto.subtle.digest('SHA-256', await blob.arrayBuffer());
    return Array.from(new Uint8Array(bytes), byte => byte.toString(16).padStart(2, '0')).join('');
}

function validKey(key) {
    return typeof key === 'string' && !/[\\/:*?"<>|\x00-\x1f]/.test(key) && /\.(png|jpe?g|webp|gif)$/i.test(key);
}

async function readImage(path) {
    const response = await fetch(path, { cache: 'no-store' });
    if (response.status === 404) return undefined;
    check(response.ok, 'Could not read a SillyTavern avatar.');
    return response.blob();
}

function snapshot(settings, key) {
    const name = settings.personas[key];
    const metadata = settings.persona_descriptions[key] ?? {};
    check(typeof name === 'string' && metadata && typeof metadata === 'object' && !Array.isArray(metadata),
        'Invalid persona. Reload SillyTavern and inspect the source.');
    return { name, metadata: structuredClone(metadata) };
}

function personaState(settings) {
    return JSON.stringify([settings.personas, settings.persona_descriptions]);
}

async function entry(settings, key) {
    const data = snapshot(settings, key);
    const avatar = await readImage('/User%20Avatars/' + encodeURIComponent(key));
    const digest = await hash(new Blob([JSON.stringify([key, data]), avatar ?? '']));
    return { ...data, key, avatar, digest };
}

export function createTransfers({ app, personas, user, context, connected, origin, backups, allowFastTransfers }) {
    const handle = user.getCurrentUserHandle();
    const profile = location.origin + '/' + encodeURIComponent(handle);
    const userSettings = () => context().powerUserSettings;
    const checkSession = () => check(connected() && app.settingsReady && user.getCurrentUserHandle() === handle,
        'The SillyTavern session changed. Reconnect before transferring.');

    async function verifyAccount() {
        checkSession();
        const response = await fetch('/api/users/me', { headers: context().getRequestHeaders(), cache: 'no-store' });
        check(response.ok && (await response.json()).handle === handle, 'SillyTavern account changed. Reload and reconnect.');
        checkSession();
    }

    async function approve(fastTransfers, text) {
        if (fastTransfers === true && allowFastTransfers?.(origin) === true) return verifyAccount();
        const { callGenericPopup, POPUP_TYPE, POPUP_RESULT } = context();
        const content = document.createElement('p');
        content.style.whiteSpace = 'pre-wrap';
        content.textContent = origin + '\n\n' + text;
        const answer = await callGenericPopup(content, POPUP_TYPE.CONFIRM, '', { defaultResult: POPUP_RESULT.NEGATIVE });
        check(answer === POPUP_RESULT.AFFIRMATIVE, 'Transfer cancelled in SillyTavern.');
        await verifyAccount();
    }

    async function post(path, body) {
        const multipart = body instanceof FormData;
        const response = await fetch(path, {
            method: 'POST', headers: context().getRequestHeaders({ omitContentType: multipart }),
            body: multipart ? body : JSON.stringify(body),
        });
        check(response.ok, 'SillyTavern rejected the request. Check the profile before retrying.');
        return response;
    }

    async function persisted() {
        const response = await post('/api/settings/get', {});
        return JSON.parse((await response.json()).settings);
    }

    async function list(fastTransfers) {
        const settings = userSettings();
        const keys = Object.keys(settings.personas);
        await approve(fastTransfers, 'Share ' + keys.length + ' personas, including images, descriptions, and linked metadata with CharacterVault?');
        const items = [];
        const warnings = [];
        const seen = new Set();
        for (const key of keys) {
            checkSession();
            if (!validKey(key) || seen.has(key.toLowerCase())) {
                warnings.push('Skipped an unsupported or conflicting avatar filename.');
                continue;
            }
            seen.add(key.toLowerCase());
            const item = await entry(settings, key);
            if (!item.avatar) warnings.push('A persona is missing its image: ' + key);
            items.push(item);
        }
        const orphanCount = Object.keys(settings.persona_descriptions).filter(key => !Object.hasOwn(settings.personas, key)).length;
        if (orphanCount) warnings.push(orphanCount + ' descriptions do not have a matching persona.');
        await verifyAccount();
        return { items, warnings };
    }

    async function upload(key, image) {
        check(/\.png$/i.test(key), 'Save as new to change a non-PNG avatar.');
        const form = new FormData();
        form.append('avatar', image, 'avatar.png');
        form.append('overwrite_name', key);
        const response = await post('/api/avatars/upload', form);
        check((await response.json()).path === key, 'Unexpected avatar filename. Inspect SillyTavern before retrying.');
    }

    async function save({ key, digest, avatar, name, description, title = '' }, fastTransfers) {
        check(typeof name === 'string' && name.trim() && typeof description === 'string', 'Provide a persona name and description.');
        check(typeof title === 'string', 'Invalid persona title.');
        check(avatar === undefined || (avatar instanceof Blob && avatar.size && /^image\/(png|jpeg|webp|gif)$/.test(avatar.type)),
            'Use a PNG, JPEG, WebP, or GIF portrait.');
        const update = key !== undefined;
        check(update ? validKey(key) && typeof digest === 'string' : digest === undefined, 'Missing or invalid persona link.');
        const settings = userSettings();
        const conflict = 'Persona changed. Reload SillyTavern and re-import before updating.';
        if (update) check(Object.hasOwn(settings.personas, key), conflict);
        else key = 'cv-' + crypto.randomUUID() + '.png';
        await approve(fastTransfers, (update ? 'Update persona ' + key + ' in SillyTavern?' : 'Create a new SillyTavern persona?') +
            '\n\n' + name + (title ? ' · ' + title : '') + '\n' + description.slice(0, 500) + (description.length > 500 ? '…' : '') +
            (avatar ? '\nIncludes a portrait.' : ''));
        const saved = await persisted();
        const before = personaState(settings);
        check(before === personaState(saved.power_user), conflict);
        const old = update ? await entry(settings, key) : null;
        if (update) {
            check(old.digest === digest, conflict);
        } else {
            check(!Object.hasOwn(settings.personas, key) && !Object.hasOwn(settings.persona_descriptions, key) &&
                !(await personas.getUserAvatars(false)).includes(key), 'Avatar filename collision. Try again.');
        }
        const image = avatar ?? (old?.avatar ? undefined : await readImage('/' + app.default_user_avatar));
        check(old?.avatar || image, 'Select a portrait first.');
        const replace = image && (!old?.avatar || await hash(image) !== await hash(old.avatar));
        const ensureCurrent = () => {
            checkSession();
            check(settings === userSettings() && before === personaState(settings), conflict);
        };
        const recoveryKey = profile + '/' + key + '/' + crypto.randomUUID();
        if (old) {
            ensureCurrent();
            await backups.setItem(recoveryKey, old);
        }
        ensureCurrent();
        try {
            if (replace) await upload(key, image);
            ensureCurrent();
            if (update) {
                settings.personas[key] = name;
                const { title: _previous, ...metadata } = old.metadata;
                settings.persona_descriptions[key] = { ...metadata, description, ...(title ? { title } : {}) };
                if (personas.user_avatar === key) {
                    app.setUserName(name, { toastPersonaNameChange: false });
                    settings.persona_description = description;
                    personas.setPersonaDescription();
                }
            } else {
                await personas.initPersona(key, name, description, title);
            }
            await app.saveSettings();
            const after = await persisted();
            check(JSON.stringify(snapshot(after.power_user, key)) === JSON.stringify(snapshot(settings, key)) &&
                after.power_user.personas[key] === name && after.power_user.persona_descriptions[key].description === description &&
                (after.power_user.persona_descriptions[key].title ?? '') === title &&
                (after.user_avatar !== key || (after.username === name && after.power_user.persona_description === description)),
                'Unable to verify saved persona.');
            if (replace && update) {
                await fetch(app.getThumbnailUrl('persona', key), { cache: 'reload' });
                if (personas.user_avatar === key) personas.initUserAvatar(key);
            }
            await personas.getUserAvatars(true, key);
            const result = await entry(settings, key);
            check(result.avatar, 'Portrait missing after upload.');
            if (old) await backups.removeItem(recoveryKey);
            return result;
        } catch {
            throw new Error('Save could not be verified. Inspect SillyTavern before retrying.' +
                (old ? ' Download the previous persona from Companion settings.' : ' A new portrait may already exist.'));
        }
    }

    async function run(method, payload, fastTransfers) {
        checkSession();
        if (method === 'personas.list') return list(fastTransfers);
        if (method === 'personas.save') return save(payload, fastTransfers);
        if (method === 'character.get') {
            const selected = () => context().characters[context().characterId]?.avatar;
            const avatar = selected();
            check(avatar, 'Open a SillyTavern character first.');
            await approve(fastTransfers, 'Send the saved character card ' + avatar + ' to CharacterVault?');
            check(selected() === avatar, 'Selected character changed.');
            const response = await post('/api/characters/export', { format: 'png', avatar_url: avatar });
            const blob = await response.blob();
            check(blob.type === 'image/png' && selected() === avatar, 'Could not export the selected PNG.');
            return new File([blob], avatar, { type: 'image/png' });
        }
        if (method === 'character.add') {
            check(context().characterCards?.import, 'This SillyTavern version does not support character import.');
            check(payload instanceof File && ((payload.type === 'image/png' && /\.png$/i.test(payload.name)) ||
                (payload.type === 'application/json' && /\.json$/i.test(payload.name))), 'Expected a character PNG or JSON file.');
            await approve(fastTransfers, 'Import ' + payload.name + ' as a new SillyTavern character?');
            const [filename] = await context().characterCards.import([payload]);
            check(filename, 'No character was imported.');
            return filename;
        }
        throw new Error('Unsupported transfer.');
    }
    return { profile, run };
}
