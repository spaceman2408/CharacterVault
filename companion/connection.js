import { prepareCard } from './card.js';
import { createTransfers } from './transfers.js';

const version = fetch(new URL('./manifest.json', import.meta.url)).then(response => response.json()).then(manifest => manifest.version);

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
        row.className = 'cvc-actions';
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
    const button = document.getElementById('cvc_connect');
    const status = document.getElementById('cvc_connection');
    const fast = document.getElementById('cvc_fast');
    const storageKey = 'cv.companion.pair';
    let current;
    let owner = !navigator.locks;
    const allowed = origin => new URL(getVaultBaseUrl()).origin === origin && getSettings().fastTransfersOrigin === origin;

    function showState(title, detail, action, icon) {
        document.getElementById('cvc_state').textContent = title;
        document.getElementById('cvc_indicator').dataset.state = title;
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

    const recovery = document.getElementById('cvc_recover');
    recovery.addEventListener('click', async () => {
        const container = document.getElementById('cvc_recovery');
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
        try { localStorage.removeItem(storageKey); } catch { /* Storage is optional. */ }
        if (!current) return;
        const { timer, frame, port, sending } = current;
        clearTimeout(timer);
        sending?.finish(new Error('Disconnected from CharacterVault.'));
        port?.postMessage({ type: 'disconnect' });
        port?.close();
        setTimeout(() => frame.remove(), 100);
        current = null;
        showState('Disconnected', message, 'Connect to CharacterVault', 'link');
    }

    button.addEventListener('click', () => {
        if (current) return disconnect();
        if (!owner) {
            status.textContent = 'Use the SillyTavern tab that opened first.';
            return;
        }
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
        startRelay(url, session, popup);
        showState('Connecting', 'Approve the connection in ' + url.origin + '.', 'Cancel connection', 'xmark');
    });

    function startRelay(url, session, popup, saved) {
        const params = new URLSearchParams({ origin: location.origin, session });
        const frame = document.createElement('iframe');
        frame.hidden = true;
        frame.title = 'CharacterVault connection';
        frame.src = new URL('companion-relay.html#' + params, url).href;
        const timer = saved ? undefined : setTimeout(() => disconnect('Connection timed out. Use the same hostname and scheme on both sites, or use clipboard export.'), 120000);
        current = { popup, frame, session, origin: url.origin, timer, saved };
        document.body.append(frame);
    }

    window.addEventListener('message', async event => {
        const link = current;
        if (!link || link.port || event.origin !== link.origin || event.data?.session !== link.session) return;
        const relay = event.source === link.frame.contentWindow;
        if (relay && event.data.type === 'cv-relay') {
            event.source.postMessage({ type: 'cv-relay-init', session: link.session, resume: link.saved?.resume }, link.origin);
            return;
        }
        if ((!relay && event.source !== link.popup) || event.data.type !== 'cv-connect' || !event.ports[0]) return;
        const port = link.port = event.ports[0];
        if (!relay) link.frame.remove();
        clearTimeout(link.timer);
        try {
            const [app, personas, user, backups, extensionVersion] = await Promise.all([
                import('/script.js'), import('/scripts/personas.js'), import('/scripts/user.js'), openBackups(), version,
            ]);
            if (current !== link) return;
            const transfers = createTransfers({
                app, personas, user, backups, origin: link.origin, prepareCard,
                allowFastTransfers: allowed,
                context: () => SillyTavern.getContext(), connected: () => current === link,
            });
            if (link.saved && link.saved.profile !== transfers.profile) {
                return disconnect('Profile changed. Connect again to approve this profile.');
            }
            if (relay && !link.saved) {
                const saved = { resume: crypto.randomUUID(), profile: transfers.profile, url: getVaultBaseUrl() };
                try {
                    localStorage.setItem(storageKey, JSON.stringify(saved));
                    link.saved = saved;
                } catch { /* Keep a one-time connection if storage is blocked. */ }
            }
            function ready() {
                if (location.origin + '/' + encodeURIComponent(user.getCurrentUserHandle()) !== transfers.profile) {
                    return disconnect('Profile changed. Connect again.');
                }
                clearTimeout(link.timer);
                link.vaultOpen = true;
                showState('Connected', link.origin, 'Disconnect', 'link-slash');
                port.postMessage({ type: 'ready', origin: location.origin, profile: transfers.profile,
                    resume: link.saved?.resume, fastTransfers: allowed(link.origin), version: extensionVersion });
            }
            let busy = false;
            port.onmessage = async ({ data }) => {
                if (current !== link) return;
                if (data?.type === 'disconnect') {
                    return disconnect(typeof data.reason === 'string' ? data.reason.slice(0, 200) : undefined);
                }
                if (data?.type === 'resume') return ready();
                if (data?.type === 'card-result') {
                    if (link.sending?.id === data.id) {
                        link.sending.finish(typeof data.error === 'string' ? new Error(data.error) : null, data.name);
                    }
                    return;
                }
                if (data?.type === 'pause') {
                    link.vaultOpen = false;
                    link.sending?.finish(new Error('CharacterVault closed. Check your Vault before sending again.'));
                    clearTimeout(link.timer);
                    if (!link.saved) link.timer = setTimeout(() => disconnect('Vault tab closed. Connect again.'), 120000);
                    showState('Connecting', 'Waiting for CharacterVault…', 'Disconnect', 'link-slash');
                    return;
                }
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
            ready();
        } catch {
            disconnect('Unable to load the SillyTavern companion functions. Check your version.');
        }
    });
    window.addEventListener('pagehide', () => {
        if (current && !current.saved) disconnect();
    });
    function restore() {
        owner = true;
        try {
            const saved = JSON.parse(localStorage.getItem(storageKey));
            if (saved?.resume && saved.url === getVaultBaseUrl()) {
                startRelay(new URL(saved.url), crypto.randomUUID(), null, saved);
                showState('Connecting', 'Waiting for CharacterVault…', 'Disconnect', 'link-slash');
            } else showState('Disconnected', 'Connect to exchange character cards and personas.', 'Connect to CharacterVault', 'link');
        } catch { /* Fall back to manual connection. */ }
    }
    if (navigator.locks) {
        showState('Disconnected', 'Open in another SillyTavern tab.', 'Connect to CharacterVault', 'link');
        // Holding the lock for the page's lifetime keeps one tab per profile answering the paired Vault.
        navigator.locks.request(storageKey, () => {
            restore();
            return new Promise(() => {});
        }).catch(restore);
    } else restore();
    async function sendCard(characterId) {
        const link = current;
        if (!link?.port || !link.vaultOpen) throw new Error('Open CharacterVault first.');
        if (link.sending) throw new Error('Another card is still sending.');
        const id = crypto.randomUUID();
        const result = new Promise((resolve, reject) => {
            const timeout = setTimeout(() => link.sending?.finish(new Error('CharacterVault did not respond. Check your Vault before sending again.')), 120000);
            link.sending = {
                id,
                finish(error, name) {
                    clearTimeout(timeout);
                    link.sending = null;
                    if (error) reject(error);
                    else resolve(typeof name === 'string' && name ? name : 'the character');
                },
            };
        });
        try {
            const payload = await prepareCard(characterId);
            if (current !== link || !link.vaultOpen) throw new Error('CharacterVault disconnected. Send again.');
            link.port.postMessage({ type: 'card', id, payload });
        } catch (error) {
            link.sending?.finish(error);
        }
        return result;
    }

    return { disconnect, sendCard, connected: () => !!current?.port && !!current.vaultOpen };
}
