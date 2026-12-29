# Privacy

This notice describes how the **CharacterVault** web app handles information when you use the hosted site or a self-hosted copy.

CharacterVault is open source under the [GNU General Public License v3.0](https://github.com/spaceman2408/CharacterVault/blob/main/LICENSE). This page is about privacy, not the software license.

## Summary

- Characters, lorebooks, personas, chats, and settings are stored **in your browser** (IndexedDB and related local storage).
- CharacterVault does **not** provide accounts, cloud sync, or a backend that stores your library.
- Optional **AI features** send content to the provider **you** configure; that is outside CharacterVault’s control.
- The optional [SillyTavern Companion](#companion) may pass transfers through a small relay. They are encrypted, and the relay stores nothing.
- The Creator Notes preview can load images, fonts, and styles from other sites. See [Imported cards and remote content](#imported-cards-and-remote-content).
- The public app is served from **Cloudflare Pages**; Cloudflare may process standard website access data under their policies.

## Local data

Everything you make is kept locally in your browser: characters and their images, standalone lorebooks and their links, [personas](/features/personas), roleplay [chats](/features/chat), snapshots, app settings, optional **custom AI context** notes, and **Orion/Vega conversations**. It is not uploaded to a CharacterVault server, because the core app has no such server.

What leaves the browser when you export:

| Data | Card or lorebook file | Vault backup ZIP |
| :--- | :--- | :--- |
| Characters and lorebooks | Yes | Yes |
| Personas | No (each has its own **Export JSON**) | Yes |
| Roleplay chats | No | Only if you tick **Include chats** |
| Custom AI context, lorebook links | No | Yes |
| Orion/Vega conversations, snapshots | No | No |

Clearing site data, or switching to another browser or device, leaves your library behind. Safari can also [delete it after 7 days without a visit](/features/import-export#safari). Keep a [vault backup](/features/import-export#vault-backup) somewhere safe. A backup with chats holds your private roleplay messages, so store it accordingly.

A vault or settings backup can include **API keys** only if you opt in on export. Treat that file as a secret: anyone with it can use your provider quota.

## Hosted site (Cloudflare Pages)

The official app is [vault.charactervault.app](https://vault.charactervault.app). The marketing site is [charactervault.app](https://charactervault.app). Both are hosted on **Cloudflare Pages**. The only other server is the [Companion relay](#companion), which also runs on Cloudflare.

Browser storage is **origin-scoped**. Cards and settings saved on an older GitHub Pages URL (`spaceman2408.github.io`) stay there; they do not appear on `vault.charactervault.app`. Export a vault backup from the old origin and **Import** that ZIP on the current app if you need to move a library.

Like most static sites, hosting may involve normal web request metadata (for example IP address, user agent, and requested URLs). That processing is governed by [Cloudflare’s Privacy Policy](https://www.cloudflare.com/privacypolicy/), not by a CharacterVault database of user accounts.

If you run CharacterVault yourself (local build or your own host), only that host’s operators and your browser apply.

## AI features (optional)

AI tools (Chat, Orion, Vega, the AI toolbar, AI Creation Studio, and similar) only work after you configure a provider (API base URL, key, and model, or a sign-in flow such as NanoGPT where offered).

When you use those features, text and context you send (for example selected sections of a card, enabled custom context notes, your persona, chat messages and summaries, Vega catalogs and field or entry bodies it reads, or generation prompts) are transmitted to **that provider** so a model can respond. These requests go straight from your browser to the provider. CharacterVault does not run an AI backend in between.

- Your provider’s privacy policy and terms apply to that traffic.
- API keys and related credentials are stored **locally** in your browser settings, not on CharacterVault servers.

## SillyTavern Companion (optional) {#companion}

The [Companion](/features/companion) moves characters, personas, and lorebooks between SillyTavern and your vault. It does nothing until you connect the two apps.

- **Same hostname** (such as both on `localhost`): transfers stay inside your browser.
- **Different hostnames** (such as SillyTavern on `localhost` and the hosted vault): transfers pass through a relay at your vault's own address. They are encrypted in your browser with a key only your two apps have. The relay can't read them and doesn't store them.

The relay does see normal connection data. It uses your IP address to limit how many connections one address can open. On the hosted app it runs on Cloudflare. If you host the vault yourself, it runs on your own server.

The pairing, including your SillyTavern address and that key, is saved in your browser. **Disconnect** in either app removes it.

## Imported cards and remote content

A card’s **Creator Notes** can name images, fonts, or styles hosted on other sites. When the Creator Notes preview loads them, each load reveals your IP address to that site, and that you opened the card.

**Settings → Editor → Warn about remote content in Creator Notes preview** is on by default. It shows a notice above the preview when the notes load content from other sites. It does not block the loads. Scripts in Creator Notes never run. See [Creator Notes Preview](/features/creator-notes).

In Chat, linked images don't load on their own. Choosing **Load image** contacts the site that hosts it.

## What we do not do

For the standard browser app and public Cloudflare Pages build, CharacterVault maintainers do not:

- Require an account to use core library and editor features
- Sell your characters, chats, or settings
- Run a CharacterVault cloud store of your library

Third-party sites and extensions you choose to use (SillyTavern, model hosts, browsers, and so on) have their own policies.

## Cookies and similar storage

CharacterVault uses browser storage needed to run the app (for example IndexedDB for your library, and local settings such as theme or dismissed UI hints). It is not an advertising product and does not load third-party ad trackers as part of the core app.

## Children

CharacterVault is a general-purpose creative tool. It is not directed at children, and we do not knowingly collect personal information from children through a CharacterVault account system (there is no such system).

## Changes

This notice may be updated as the project changes. The current version lives in the repository and on the docs site. Material changes should be reflected there when the site is redeployed.

## Contact

Questions or concerns: open an issue on the [CharacterVault GitHub repository](https://github.com/spaceman2408/CharacterVault).

---

*This page is informational and is not legal advice.*
