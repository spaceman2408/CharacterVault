// Builds the card package CharacterVault imports: the V2 card with its linked lorebook as it is
// now in World Info, plus the full-size avatar.

const LOG_PREFIX = '[CharacterVaultCompanion]';

// PNG text chunk keywords SillyTavern uses to embed the card (V2 and V3)
const CARD_METADATA_KEYWORDS = new Set(['chara', 'ccv3']);
const PNG_SIGNATURE = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];

/**
 * Converts a Blob to a base64 data URL
 * @param {Blob} blob
 * @returns {Promise<string>}
 */
function blobToDataUrl(blob) {
    return new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onloadend = () => resolve(/** @type {string} */ (reader.result));
        reader.onerror = reject;
        reader.readAsDataURL(blob);
    });
}

/**
 * Fetches the card the same way SillyTavern's own JSON export does: read from disk, private
 * fields stripped. Falls back to the in-memory copy if the endpoint is unavailable.
 * @param {number|string} characterId
 * @returns {Promise<object>} Card V2 `data` object
 */
async function fetchCardData(characterId) {
    const context = SillyTavern.getContext();
    const character = context.characters[characterId];

    try {
        const response = await fetch('/api/characters/export', {
            method: 'POST',
            headers: context.getRequestHeaders(),
            body: JSON.stringify({ format: 'json', avatar_url: character.avatar }),
        });
        if (!response.ok) throw new Error(`HTTP ${response.status}`);

        const card = await response.json();
        if (!card?.data || typeof card.data !== 'object') throw new Error('Response has no card data');
        return card.data;
    } catch (error) {
        console.warn(`${LOG_PREFIX} Export endpoint failed, using in-memory card:`, error);
        await context.unshallowCharacter?.(characterId);
        const { data } = context.characters[characterId];
        return data ? structuredClone(data) : { name: character.name };
    }
}

/**
 * Converts World Info entries to a character book. Mirrors SillyTavern's server-side
 * convertWorldInfoToCharacterBook so the result matches what its own export embeds.
 * @param {string} name World Info name
 * @param {object} entries World Info entries, keyed by uid
 * @returns {object} Character book
 */
function convertWorldInfoToCharacterBook(name, entries) {
    return {
        name,
        entries: Object.values(entries).map(entry => ({
            id: entry.uid,
            keys: entry.key,
            secondary_keys: entry.keysecondary,
            comment: entry.comment,
            content: entry.content,
            constant: entry.constant,
            selective: entry.selective,
            insertion_order: entry.order,
            enabled: !entry.disable,
            position: entry.position == 0 ? 'before_char' : 'after_char',
            use_regex: true, // ST keys are always regex
            extensions: {
                ...entry.extensions,
                position: entry.position,
                exclude_recursion: entry.excludeRecursion,
                display_index: entry.displayIndex,
                probability: entry.probability ?? null,
                useProbability: entry.useProbability ?? false,
                depth: entry.depth ?? 4,
                selectiveLogic: entry.selectiveLogic ?? 0,
                outlet_name: entry.outletName ?? '',
                group: entry.group ?? '',
                group_override: entry.groupOverride ?? false,
                group_weight: entry.groupWeight ?? null,
                prevent_recursion: entry.preventRecursion ?? false,
                delay_until_recursion: entry.delayUntilRecursion ?? false,
                scan_depth: entry.scanDepth ?? null,
                match_whole_words: entry.matchWholeWords ?? null,
                use_group_scoring: entry.useGroupScoring ?? false,
                case_sensitive: entry.caseSensitive ?? null,
                automation_id: entry.automationId ?? '',
                role: entry.role ?? 0,
                vectorized: entry.vectorized ?? false,
                sticky: entry.sticky ?? null,
                cooldown: entry.cooldown ?? null,
                delay: entry.delay ?? null,
                match_persona_description: entry.matchPersonaDescription ?? false,
                match_character_description: entry.matchCharacterDescription ?? false,
                match_character_personality: entry.matchCharacterPersonality ?? false,
                match_character_depth_prompt: entry.matchCharacterDepthPrompt ?? false,
                match_scenario: entry.matchScenario ?? false,
                match_creator_notes: entry.matchCreatorNotes ?? false,
                triggers: entry.triggers ?? [],
                ignore_budget: entry.ignoreBudget ?? false,
            },
        })),
    };
}

/**
 * SillyTavern only embeds a linked World Info book into the card when the character is saved,
 * so edits made to the book since then are missing from the stored card. Its own export saves
 * first; this extension doesn't (the save can fail with EPERM on Windows), so rebuild the book
 * from the current World Info instead.
 * @param {object} data Card data, updated in place
 * @returns {Promise<boolean>} Whether the book was rebuilt
 */
async function refreshLinkedLorebook(data) {
    const worldName = data.extensions?.world;
    const context = SillyTavern.getContext();

    // The World Info endpoint returns an empty book for missing names, which would wipe the
    // embedded one, so only rebuild when the book is known to exist.
    if (!worldName || !context.getWorldInfoNames?.().includes(worldName)) {
        return false;
    }

    try {
        const world = await context.loadWorldInfo(worldName);
        if (!world?.entries) return false;
        // Keep book-level settings (token budget, scan depth, ...) that World Info has no place for
        data.character_book = {
            ...data.character_book,
            ...convertWorldInfoToCharacterBook(worldName, world.entries),
        };
        return true;
    } catch (error) {
        console.warn(`${LOG_PREFIX} Could not load linked lorebook "${worldName}":`, error);
        return false;
    }
}

/**
 * @param {string} type PNG chunk type
 * @param {Uint8Array} payload Chunk data
 * @returns {boolean} Whether the chunk holds embedded card data
 */
function isCardMetadataChunk(type, payload) {
    if (type !== 'tEXt' && type !== 'iTXt' && type !== 'zTXt') return false;
    const keywordEnd = payload.indexOf(0);
    if (keywordEnd <= 0 || keywordEnd > 79) return false;
    const keyword = String.fromCharCode(...payload.subarray(0, keywordEnd));
    return CARD_METADATA_KEYWORDS.has(keyword.toLowerCase());
}

/**
 * Removes the card JSON SillyTavern embeds in avatar PNGs. CharacterVault gets the card
 * separately, and the embedded V2 + V3 copies can be larger than the image itself.
 * @param {ArrayBuffer} buffer Image file contents
 * @param {string} type Image MIME type
 * @returns {Blob} The image without card metadata (unchanged if it isn't a valid PNG)
 */
function stripCardMetadata(buffer, type) {
    const bytes = new Uint8Array(buffer);
    const isPng = bytes.length > PNG_SIGNATURE.length && PNG_SIGNATURE.every((byte, i) => bytes[i] === byte);
    if (!isPng) return new Blob([buffer], { type });

    const view = new DataView(buffer);
    const kept = [bytes.subarray(0, PNG_SIGNATURE.length)];
    let offset = PNG_SIGNATURE.length;

    while (offset + 12 <= bytes.length) {
        const length = view.getUint32(offset);
        const end = offset + 12 + length;
        if (end > bytes.length) {
            // Truncated file: leave it for the browser to cope with
            return new Blob([buffer], { type });
        }

        const chunkType = String.fromCharCode(...bytes.subarray(offset + 4, offset + 8));
        if (!isCardMetadataChunk(chunkType, bytes.subarray(offset + 8, offset + 8 + length))) {
            kept.push(bytes.subarray(offset, end));
        }

        offset = end;
        if (chunkType === 'IEND') break;
    }

    return new Blob(kept, { type: 'image/png' });
}

/**
 * Fetches the full-size avatar with the embedded card removed
 * @param {string} avatarFile Avatar file name
 * @returns {Promise<Blob>}
 */
async function fetchAvatar(avatarFile) {
    // Encode: file names can contain characters like '#' that would otherwise truncate the URL
    const response = await fetch(`/characters/${encodeURIComponent(avatarFile)}`, { cache: 'no-cache' });
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    const buffer = await response.arrayBuffer();
    return stripCardMetadata(buffer, response.headers.get('Content-Type') || 'image/png');
}

/**
 * @param {number|string} characterId Index of the character in the characters array
 * @returns {Promise<{ source: 'st', character: object, avatar: string|null }>}
 */
export async function prepareCard(characterId) {
    const character = SillyTavern.getContext().characters[characterId];
    if (!character) throw new Error('Open a SillyTavern character first.');
    const [data, avatar] = await Promise.all([
        fetchCardData(characterId),
        fetchAvatar(character.avatar).catch((error) => {
            console.warn(`${LOG_PREFIX} Could not load avatar:`, error);
            return null;
        }),
    ]);
    data.extensions = { ...data.extensions, fav: false };
    await refreshLinkedLorebook(data);
    // Only the V2 wrapper: the full export also repeats every field at the top level
    return {
        source: 'st',
        character: { spec: 'chara_card_v2', spec_version: '2.0', data },
        avatar: avatar ? await blobToDataUrl(avatar) : null,
    };
}
