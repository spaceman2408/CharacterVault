// CharacterVault Companion for SillyTavern
// Pairs SillyTavern with CharacterVault to exchange character cards and personas, and adds
// "Send to CharacterVault" to the character export menu.

import { installCompanion } from './connection.js';

const EXTENSION_NAME = 'CharacterVaultCompanion';
const SETTINGS_KEY = 'CharacterVaultCompanion';
const TOAST_TITLE = 'CharacterVault Companion';
const DEFAULT_VAULT_URL = 'https://vault.charactervault.app/';
const EXPORT_FORMAT = 'cvc-send';

/**
 * @returns {{ vaultUrl: string, fastTransfersOrigin?: string }} Settings object
 */
function getSettings() {
    const { extensionSettings } = SillyTavern.getContext();
    const settings = extensionSettings[SETTINGS_KEY] ??= {};
    // Empty means the hosted CharacterVault
    settings.vaultUrl ??= '';
    return settings;
}

/**
 * @returns {string} CharacterVault base URL
 */
function getVaultBaseUrl() {
    return getSettings().vaultUrl || DEFAULT_VAULT_URL;
}

/**
 * @returns {number|string|null} Index of the character open in the editor, or null
 */
function getSelectedCharacterId() {
    const { characterId } = SillyTavern.getContext();
    return characterId === undefined || characterId === null ? null : characterId;
}

let companion;

async function sendToCharacterVault() {
    const characterId = getSelectedCharacterId();
    if (characterId === null || !SillyTavern.getContext().characters[characterId]) {
        toastr.warning('Open a character first.', TOAST_TITLE);
        return;
    }
    if (!companion.connected()) {
        toastr.warning('Click here to connect to CharacterVault, then send again.', TOAST_TITLE, {
            onclick: () => document.getElementById('cvc_connect')?.click(),
        });
        return;
    }
    const sending = toastr.info('Sending to CharacterVault…', TOAST_TITLE, { timeOut: 0, extendedTimeOut: 0 });
    try {
        const name = await companion.sendCard(characterId);
        toastr.success(`Added ${name} to CharacterVault.`, TOAST_TITLE);
    } catch (error) {
        console.error(`[${EXTENSION_NAME}] Send failed:`, error);
        toastr.error(error.message, TOAST_TITLE);
    } finally {
        toastr.clear(sending);
    }
}

function addExportOption() {
    const exportPopup = $('#export_format_popup');
    if (exportPopup.find(`[data-format="${EXPORT_FORMAT}"]`).length > 0) return;
    exportPopup.append(`
        <div class="export_format list-group-item" data-format="${EXPORT_FORMAT}" title="Send this character to the paired CharacterVault">Send to CharacterVault</div>`);
}

/**
 * Closes SillyTavern's export menu through its own toggle, so its open/closed flag stays in
 * sync. Hiding the menu directly leaves the flag set, and the next Export click does nothing.
 */
function closeExportMenu() {
    const exportPopup = $('#export_format_popup');
    if (exportPopup.is(':visible')) {
        $('#export_button').trigger('click');
    }
    exportPopup.hide();
}

function interceptExportClicks() {
    // SillyTavern's delegated .export_format handler saves the character before exporting,
    // which can fail with EPERM, and doesn't know this format. Catch the click in the capture
    // phase so its handler never runs for our option.
    const exportPopup = document.getElementById('export_format_popup');
    if (!exportPopup) return;
    if (exportPopup._cvcHandler) {
        exportPopup.removeEventListener('click', exportPopup._cvcHandler, true);
    }
    const handler = function (e) {
        const target = e.target.closest('.export_format');
        if (!target || target.dataset.format !== EXPORT_FORMAT) return;
        e.preventDefault();
        e.stopPropagation();
        e.stopImmediatePropagation();
        closeExportMenu();
        void sendToCharacterVault();
    };
    exportPopup._cvcHandler = handler;
    exportPopup.addEventListener('click', handler, true);
}

/**
 * Validates a user-entered CharacterVault URL
 * @param {string} value
 * @returns {string} Normalized URL, or '' for the default
 * @throws {Error} If the URL isn't a valid http(s) URL
 */
function normalizeVaultUrl(value) {
    const trimmed = value.trim();
    if (!trimmed) return '';

    const url = new URL(trimmed);
    if (url.protocol !== 'http:' && url.protocol !== 'https:') {
        throw new Error('The URL must start with http:// or https://');
    }
    url.hash = '';
    return url.href === DEFAULT_VAULT_URL ? '' : url.href;
}

function injectSettings() {
    if ($('#cvc_settings').length > 0) return;

    const settings = getSettings();

    const settingsHtml = `
        <div id="cvc_settings">
            <div class="inline-drawer">
                <div class="inline-drawer-toggle inline-drawer-header">
                    <b>CharacterVault Companion</b>
                    <div class="inline-drawer-icon fa-solid fa-circle-chevron-down down"></div>
                </div>
                <div class="inline-drawer-content">
                    <div class="cvc-settings">
                        <section aria-label="CharacterVault connection">
                            <div class="cvc-state" role="status">
                                <i id="cvc_indicator" aria-hidden="true" class="fa-solid fa-circle"></i>
                                <b id="cvc_state">Disconnected</b>
                                <small id="cvc_connection">Connect to exchange character cards and personas.</small>
                            </div>
                            <label for="cvc_vault_url">CharacterVault URL</label>
                            <div class="cvc-settings-url">
                                <input id="cvc_vault_url" class="text_pole" type="url" inputmode="url"
                                    autocomplete="off" spellcheck="false" placeholder="${DEFAULT_VAULT_URL}">
                                <button type="button" id="cvc_vault_url_reset" class="menu_button"
                                    aria-label="Reset CharacterVault URL" title="Reset to ${DEFAULT_VAULT_URL}">
                                    <i class="fa-solid fa-rotate-left" aria-hidden="true"></i>
                                </button>
                            </div>
                            <small>Use the same host as SillyTavern. Ports can differ.</small>
                            <div class="cvc-actions">
                                <button type="button" class="menu_button menu_button_icon" id="cvc_connect">
                                    <i class="fa-solid fa-link" aria-hidden="true"></i><span>Connect to CharacterVault</span>
                                </button>
                                <a id="cvc_url_link" class="menu_button menu_button_icon" target="_blank" rel="noopener" title="Open Vault without connecting" aria-label="Open Vault without connecting">
                                    <i class="fa-solid fa-arrow-up-right-from-square" aria-hidden="true"></i>
                                </a>
                            </div>
                        </section>
                        <section aria-label="Transfer approval">
                            <label class="checkbox_label" for="cvc_fast">
                                <input id="cvc_fast" type="checkbox" aria-describedby="cvc_risk">
                                <b>Fast transfers (YOLO)</b>
                            </label>
                            <small id="cvc_risk">Enable in both apps to let Vault read personas and the open card, add cards and update personas without prompting.</small>
                            <small>Only trust your own Vault at <strong id="cvc_trusted_origin"></strong>.</small>
                        </section>
                        <section aria-label="Persona recovery">
                            <button type="button" class="menu_button menu_button_icon" id="cvc_recover"
                                aria-expanded="false" aria-controls="cvc_recovery">
                                <i class="fa-solid fa-clock-rotate-left" aria-hidden="true"></i><span>View interrupted updates</span>
                            </button>
                            <div id="cvc_recovery" role="status" hidden></div>
                        </section>
                    </div>
                </div>
            </div>
        </div>
    `;

    $('#extensions_settings').append(settingsHtml);
    companion = installCompanion(getVaultBaseUrl, getSettings);

    const urlInput = $('#cvc_vault_url');
    const urlLink = $('#cvc_url_link');

    const showUrl = () => {
        urlInput.val(settings.vaultUrl);
        urlLink.attr('href', getVaultBaseUrl());
        const origin = new URL(getVaultBaseUrl()).origin;
        $('#cvc_trusted_origin').text(origin);
        $('#cvc_fast').prop('checked', settings.fastTransfersOrigin === origin);
    };

    const saveUrl = (value) => {
        try {
            const next = normalizeVaultUrl(value);
            if (next !== settings.vaultUrl) {
                companion.disconnect();
                delete settings.fastTransfersOrigin;
                settings.vaultUrl = next;
            }
        } catch (error) {
            toastr.warning(`Invalid CharacterVault URL: ${error.message}`, TOAST_TITLE);
        }
        showUrl();
        SillyTavern.getContext().saveSettingsDebounced();
    };

    showUrl();
    urlInput.on('change', () => saveUrl(String(urlInput.val())));
    $('#cvc_vault_url_reset').on('click', () => saveUrl(''));
}

function init() {
    injectSettings();
    addExportOption();
    interceptExportClicks();

    // Re-add our option if something rebuilds the export menu
    const exportPopup = document.getElementById('export_format_popup');
    if (exportPopup) {
        new MutationObserver(addExportOption).observe(exportPopup, { childList: true });
    }

    console.log(`[${EXTENSION_NAME}] Extension loaded`);
}

jQuery(init);
