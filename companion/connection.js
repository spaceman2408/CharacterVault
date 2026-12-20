import { createTransfers } from './transfers.js';

async function openBackups() {
    const { localforage } = await import('/lib.js');
    return localforage.createInstance({ name: 'CharacterVault_InterruptedUpdates' });
}

async function showBackups(container) {
    const user = await import('/scripts/user.js');
    const prefix = location.origin + '/' + encodeURIComponent(user.getCurrentUserHandle()) + '/';
    const backups = await openBackups();
    const keys = (await backups.keys()).filter(key => key.startsWith(prefix));
    container.textContent = keys.length ? 'Download the originals before retrying. Restore fields and portrait in Persona Management.' : 'No interrupted updates.';
    for (const id of keys) {
        const previous = await backups.getItem(id);
        if (!previous) continue;
        const { key, name, metadata, avatar } = previous;
        const row = document.createElement('div');
        row.className = 'charvault-actions';
        const label = document.createElement('b');
        label.textContent = name + ' (' + key + ')';
        row.append(label);
        function download(blob, label, filename) {
            const button = document.createElement('button');
            button.className = 'menu_button menu_button_icon';
            button.type = 'button';
            button.textContent = label;
            button.onclick = () => {
                const link = document.createElement('a');
                link.download = filename;
                link.href = URL.createObjectURL(blob);
                link.click();
                setTimeout(() => URL.revokeObjectURL(link.href), 30000);
            };
            row.append(button);
        }
        const json = JSON.stringify({ personas: { [key]: name }, persona_descriptions: { [key]: metadata } }, null, 2);
        download(new Blob([json], { type: 'application/json' }), 'Persona JSON', key + '.json');
        if (avatar) download(avatar, 'Portrait', key);
        container.append(row);
    }
}

export function installCompanion(getVaultBaseUrl, getSettings) {
    const button = document.getElementById('charvault_connect');
    const status = document.getElementById('charvault_connection');
    const fast = document.getElementById('charvault_fast');
    let current;
    const allowed = origin => new URL(getVaultBaseUrl()).origin === origin && getSettings().fastTransfersOrigin === origin;

    function showState(title, detail, action, icon) {
        document.getElementById('charvault_state').textContent = title;
        document.getElementById('charvault_indicator').dataset.state = title;
        status.textContent = detail;
        button.querySelector('span').textContent = action;
        button.querySelector('i').className = 'fa-solid fa-' + icon;
    }

    fast.addEventListener('change', () => {
        const settings = getSettings();
        if (fast.checked) settings.fastTransfersOrigin = new URL(getVaultBaseUrl()).origin;
        else delete settings.fastTransfersOrigin;
        SillyTavern.getContext().saveSettingsDebounced();
        if (current?.port) current.port.postMessage({ type: 'preferences', fastTransfers: allowed(current.origin) });
    });

    const recovery = document.getElementById('charvault_recover');
    recovery.addEventListener('click', async () => {
        const container = document.getElementById('charvault_recovery');
        container.hidden = !container.hidden;
        recovery.setAttribute('aria-expanded', String(!container.hidden));
        recovery.querySelector('span').textContent = container.hidden ? 'View interrupted updates' : 'Hide interrupted updates';
        if (container.hidden) return;
        container.textContent = 'Looking for local backups…';
        try {
            await showBackups(container);
        } catch {
            container.textContent = 'Could not open local recovery storage.';
        }
    });

    function disconnect(message = 'Connect to exchange character cards and personas.') {
        if (!current) return;
        const { timer, frame, port } = current;
        clearTimeout(timer);
        port?.postMessage({ type: 'disconnect' });
        port?.close();
        setTimeout(() => frame.remove(), 100);
        current = null;
        showState('Disconnected', message, 'Connect to CharacterVault', 'link');
    }

    button.addEventListener('click', () => {
        if (current) return disconnect();
        const url = new URL(getVaultBaseUrl());
        if (!window.isSecureContext || (url.protocol !== 'https:' &&
            !(url.protocol === 'http:' && ['localhost', '127.0.0.1', '[::1]'].includes(url.hostname)))) {
            status.textContent = 'Connect using HTTPS or localhost on both sites.';
            return;
        }
        const session = crypto.randomUUID();
        const params = new URLSearchParams({ origin: location.origin, session });
        url.hash = '/companion?' + params;
        const popup = window.open(url.href, '_blank');
        if (!popup) {
            status.textContent = 'Allow popups for SillyTavern and try again.';
            return;
        }
        const frame = document.createElement('iframe');
        frame.hidden = true;
        frame.title = 'CharacterVault connection';
        frame.src = new URL('companion-relay.html#' + params, url).href;
        const timer = setTimeout(() => disconnect('Connection timed out. Use the same hostname and scheme on both sites, or use clipboard export.'), 120000);
        current = { popup, frame, session, origin: url.origin, timer };
        document.body.append(frame);
        showState('Connecting', 'Approve the connection in ' + url.origin + '.', 'Cancel connection', 'xmark');
    });

    window.addEventListener('message', async event => {
        const link = current;
        if (!link || link.port || event.origin !== link.origin || event.data?.session !== link.session) return;
        const relay = event.source === link.frame.contentWindow;
        if (relay && event.data.type === 'cv-relay') {
            event.source.postMessage({ type: 'cv-relay-init', session: link.session }, link.origin);
            return;
        }
        if ((!relay && event.source !== link.popup) || event.data.type !== 'cv-connect' || !event.ports[0]) return;
        const port = link.port = event.ports[0];
        if (!relay) link.frame.remove();
        clearTimeout(link.timer);
        try {
            const [app, personas, user, backups] = await Promise.all([
                import('/script.js'), import('/scripts/personas.js'), import('/scripts/user.js'), openBackups(),
            ]);
            if (current !== link) return;
            const transfers = createTransfers({
                app, personas, user, backups, origin: link.origin,
                allowFastTransfers: allowed,
                context: () => SillyTavern.getContext(), connected: () => current === link,
            });
            let busy = false;
            port.onmessage = async ({ data }) => {
                if (current !== link) return;
                if (data?.type === 'disconnect') return disconnect();
                if (typeof data?.id !== 'string') return;
                const { id, method, payload } = data;
                if (busy) return port.postMessage({ id, error: 'Another transfer is in progress.' });
                busy = true;
                try {
                    const result = await transfers.run(method, payload, data.fastTransfers);
                    if (current === link) port.postMessage({ id, result });
                } catch (error) {
                    port.postMessage({ id, error: error.message });
                } finally {
                    busy = false;
                }
            };
            showState('Connected', link.origin + ' · Keep both tabs open.', 'Disconnect', 'link-slash');
            port.postMessage({ type: 'ready', origin: location.origin, profile: transfers.profile, fastTransfers: allowed(link.origin) });
        } catch {
            disconnect('Unable to load the SillyTavern companion functions. Check your version.');
        }
    });
    window.addEventListener('pagehide', () => disconnect());
    return disconnect;
}
