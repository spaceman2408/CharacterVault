# Companion — CharacterVault ↔ SillyTavern

The Companion links a CharacterVault tab to a SillyTavern profile so personas, character cards and lorebooks move between them without files. It has two halves in two repositories:

| Half | Where | Owns |
|------|-------|------|
| Vault side | This repo: `src/services/companion/`, `public/companion-relay.html`, `src/pages/CompanionPage.tsx` | Pairing approval, the connection store, import/export into the Vault DB |
| SillyTavern extension | Separate repo `SillyTavern-CharacterVaultCompanion` (installed under SillyTavern's `public/scripts/extensions/third-party/`) | Starting the pairing, the relay iframe host, reading/writing SillyTavern personas and characters |

The old `SillyTavern-CharacterVaultExport` extension is a different, older product (clipboard export). Do not change it to fix Companion behavior, and do not confuse the two.

Change both halves together when the message protocol changes. The extension's own `AGENTS.md` describes its side.

## Layout (Vault side)

| Path | Role |
|------|------|
| `connection.ts` | Pairing, resume, the message protocol, version check, `useCompanion()` store, incoming cards. No React UI. |
| `room.ts` | The encrypted relay channel used when the two apps are different sites, and the pairing code. The extension's `room.js` is a direct conversion; change this file first and convert again. |
| `relay/worker.js` (repo root) | Cloudflare Worker with one Durable Object per pairing. Forwards encrypted frames and stores nothing. Must answer at `<vault>/companion-room/`. Live on `vault.` and `staging.charactervault.app` through `relay/wrangler.toml`; it deploys on its own with `wrangler deploy --config relay/wrangler.toml`, not with the Pages build. |
| `relay/local.mjs` (repo root) | The same relay for self-hosted Vaults. `vite.config.ts` attaches it to the dev and preview servers, `relay/docker.mjs` runs it in the Docker image behind nginx. Keep it in step with `worker.js`. |
| `personas.ts` | `personas.list` / `personas.save` payload validation, preview and import into the persona library, `sendPersona`, and `receiveTavernPersona` / `mergePersona` for a persona sent from SillyTavern. |
| `characters.ts` | `sendCharacter` / `exportToTavern` (Vault → ST), `importTavernCard` / `receiveTavernCard` (ST → Vault), `CHARACTERS_CHANGED` event. |
| `lorebooks.ts` | `lorebooks.*` payload validation, name matching, `importTavernLorebooks` (ST → Vault), `sendLorebook` (Vault → ST), `receiveTavernLorebook` for one sent from SillyTavern, `LOREBOOKS_CHANGED` event. |
| `public/companion-relay.html` | Tiny page served from the Vault origin and framed by SillyTavern. Bridges SillyTavern's `MessagePort` to a same-site `BroadcastChannel`. Keep it dependency-free. |
| `pages/CompanionPage.tsx` | `#/companion`: approval of an invitation, introduction, connection status, personas, cards, lorebooks, approvals. |
| `components/companion/CompanionGuide.tsx` | Setup steps, troubleshooting and send buttons, with screenshots in `assets/companion/`. Retake them when the extension's panel or buttons change. |
| `hooks/usePersonaVault.tsx` | Persona dialogs, including send/import through the connection. |
| `hooks/useTavernLorebooks.tsx` | Lorebook import dialog, export and its name-clash prompt. |
| `hooks/useCompanionNotice.ts` | When the library shows `CompanionCard`: introduce (once, never while paired) or update (after a refused version). |
| `main.tsx` | `receivePushes` for cards, personas and lorebooks, then `restoreCompanion()` at startup. |

## How a connection works

1. SillyTavern opens `<vault>/#/companion?origin=<st origin>&session=<uuid>` and frames `companion-relay.html` from the Vault origin.
2. The user approves in the Vault. `connectCompanion` sends `cv-connect` with the session.
3. SillyTavern answers `ready` with `profile` (`<st origin>/<user handle>`), `version`, `resume` and its fast-transfer setting. The Vault refuses versions below `MIN_COMPANION_VERSION` and sends `disconnect` with a reason.
4. Both sides store the pairing in `localStorage` key `cv.companion.pair` (Vault: `{origin, session, profile}`; ST: `{resume, profile, url}`). On the next page load either side resumes on its own; no approval or timeout while a pairing is saved.

The iframe's `BroadcastChannel` reaches the Vault only when scheme and hostname match (ports may differ). `localhost` and `127.0.0.1` are different sites: browsers partition the iframe, and SillyTavern's `Cross-Origin-Opener-Policy` cuts `window.opener`. For different sites:

1. SillyTavern adds a random 256-bit `key` to the invitation. It sits after `#`, so it never reaches a server. Both apps show a code derived from it, because the origin in a link is not proof of who made it.
2. Both sides open a WebSocket to `<vault>/companion-room/<id>`, where the id is derived from the key. Every frame is AES-GCM encrypted with another key derived from it.
3. The relay reports how many tabs each side has open. `room.ts` turns that into `peer` and `pause` messages, and reports `progress` so that a slow transfer does not time out. The rest of the protocol is the same.
4. The pairing keeps its `key` in both apps, and `resume` stays the original session.

## Protocol

Requests from the Vault: `{id, method, payload, fastTransfers}`; replies `{id, result}` or `{id, error}`. One request at a time; 120 s timeout.

| Method | Direction | Result |
|--------|-----------|--------|
| `personas.list` | ST → Vault | Persona entries with thumbnail `Blob`s |
| `personas.get` | ST → Vault | `{key}` → one full persona entry, after an approved `personas.list` |
| `personas.save` | Vault → ST | Saved entry; `key`+`digest` present means update the linked persona |
| `character.get` | ST → Vault | Card package of the character open in ST |
| `character.add` | Vault → ST | Imports a PNG/JSON card as a new ST character |
| `lorebooks.list` | ST → Vault | `{names}` of the World Info files |
| `lorebooks.get` | ST → Vault | `{names}` → `{items: [{name, data}], warnings}`, `data` in ST's World Info format |
| `lorebooks.save` | Vault → ST | `{name, data, clash?}` → `{name}`, or `{exists}` with nothing written when the name is taken and `clash` (`replace`/`copy`) is missing |

Pushed by SillyTavern: `{type:'card', id, payload}` (Send to CharacterVault). Exactly one Vault tab imports it (Web Lock `cv.companion.card` with `ifAvailable`, plus the last id in `localStorage` `cv.companion.card`) and answers `{type:'card-result', id, name|error}`. Card package: `{source:'st', character:{spec:'chara_card_v2', …}, avatar: dataURL|null}`.

`{type:'persona', id, payload: {persona, replace}}` (Send to CharacterVault in Persona Management) takes the same path with one `personas.list` entry and answers `{type:'card-result', id, status|error}`: `added`, `updated`, `unchanged`, or `conflict` when the Vault copy was edited since the last transfer. A conflict writes nothing; SillyTavern asks and sends again with `replace: true`.

`{type:'lorebook', id, payload: {name, data, clash?}}` (Send to CharacterVault in World Info) answers with the same statuses. `conflict` also covers a lorebook that only shares the name; SillyTavern resends with `clash` `replace` or `copy`. An update is refused while that lorebook or a character linked to it is open in an editor (`utils/editingLocks.ts`).

Lifecycle messages: `pause` (ST page closed → Vault shows reconnecting), `pause` with `vault:true` (a Vault tab closed → other Vault tabs re-send hello), `disconnect` (optional `reason`, forgets the pairing), `preferences` (ST fast-transfer toggle).

## Rules

- Treat every payload from SillyTavern as untrusted: validate shape, filenames (`/[\\/:]/` rejected), image type and size before writing to IndexedDB. Keep validation in `personas.ts` / `characters.ts` / `lorebooks.ts`, not in components.
- Fast transfers skip SillyTavern's confirmation only when both apps enable it for that profile (`fastTransfers(connection)`). Never bypass the ST prompt otherwise.
- A persona link (`link: {profile, key, digest}`) is the identity in SillyTavern. Updates send the old `digest`; ST rejects stale ones. Only update a link on the same `profile` as the connection, compared with `sameTavernProfile` so `localhost` and `127.0.0.1` count as one.
- Do not forget the pairing on timeouts or "paired again elsewhere"; only an explicit disconnect or a refused version forgets it.
- Lorebooks match by filename. `tavern` on a Vault lorebook records the file it was last exchanged with and a digest of both versions, which tells a push whether the Vault copy has edits of its own. Ask before replacing edits or an unlinked lorebook on either side, and snapshot a Vault lorebook before replacing it.
- After importing a character, dispatch `CHARACTERS_CHANGED` so open libraries refresh.
- Character-card data must stay SillyTavern V2 compatible in both directions.
- Hide Companion-only actions (e.g. Export to SillyTavern) unless `useCompanion()` is connected and not `reconnecting`.

## Testing

- Unit: `tests/services/companionConnection.test.ts`, `tests/services/personaLibrary.test.ts`, `tests/components/vault/PersonaVaultView.test.tsx`. Run `npm test` plus lint and build.
- Live: use an isolated SillyTavern install with the extension copied in, on the same hostname as the Vault dev server for the direct path and on another one for the relay. Playwright's default flags switch storage partitioning off, so start the browser without them. Never test against a user's real SillyTavern data or clear its storage. Transfers write real personas and characters on both sides, so only send test data.
