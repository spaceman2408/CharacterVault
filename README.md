<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="public/CharacterVaultLogoDark.svg">
    <img src="public/CharacterVaultLogo.svg" alt="CharacterVault" width="400">
  </picture>
</p>

<p align="center">
  <strong>Write roleplay character cards, build their worlds, and chat with them, all in your browser</strong>
</p>

<p align="center">
  SillyTavern compatible • No server required • No account needed
</p>

<p align="center">
  <a href="https://vault.charactervault.app/"><strong>Try it online</strong></a> •
  <a href="https://charactervault.app">Website</a> •
  <a href="https://vault.charactervault.app/docs/">Docs</a> •
  <a href="https://vault.charactervault.app/docs/whats-new">What's New</a> •
  <a href="https://discord.gg/T9jbbArPrF">Discord</a>
</p>

<p align="center">
  <a href="https://github.com/spaceman2408/CharacterVault/releases"><img src="https://img.shields.io/github/v/release/spaceman2408/CharacterVault?label=release" alt="Latest release"></a>
  <a href="LICENSE"><img src="https://img.shields.io/badge/license-GPL--3.0-blue" alt="License: GPL-3.0"></a>
  <a href="https://discord.gg/T9jbbArPrF"><img src="https://img.shields.io/badge/discord-join-5865F2?logo=discord&logoColor=white" alt="Discord"></a>
</p>

<p align="center">
  <img src="landing/assets/screenshots/library.webp" alt="The CharacterVault library with character cards, tags, and tabs for lorebooks and personas" width="900">
</p>

---

## What it does

### Write

- **Full card editor**: every V2/V3 field, including description, personality, scenario, greetings, example dialogue, system prompt, and creator notes
- **Lorebook editor**: all SillyTavern entry fields, for books on a card or standalone books in the vault
- **Recursion map**: a fullscreen map of which entries unlock which. Inspect entries, edit keys in place, and bulk-edit flags
- **Creator Notes**: HTML and CSS with a live preview that blocks scripts and warns when the notes load content from other sites

### Chat

- **Talk to your characters**: chat with a card right where you write it. Fix the card and the next reply uses the change
- **Swipes and branches**: ask for another reply, or branch from any message and come back to either path later
- **Guides**: type what should happen and have the next reply, a new swipe, a rewrite, or your own turn follow it
- **Personas**: a library of who you are, with a portrait and description. Lock one to a chat, or switch whenever you like
- **Summaries**: fold older messages into a summary so long stories still fit. The originals can always be restored
- **Full control of the prompt**: lorebooks, author's notes, and prompt presets, plus an inspector that shows what the AI reads

### Write with AI (optional)

- **Orion**: a chat assistant for brainstorming and writing help on the card or book you have open
- **Vega**: an AI agent that writes the open card or lorebook for you. You can review a diff before anything lands
- **AI toolbar**: enhance, rephrase, shorten, lengthen, or fix selected text in place, or add your own buttons
- **AI Creation Studio**: generate a full card from a concept or a set of tags

### Organize

- **Library**: characters, lorebooks, and personas in one place, all searchable. Characters and lorebooks also have tags, favorites, bulk actions, and token counts
- **Shared lorebooks**: link one standalone book to several characters. Edit it once and they all get the change
- **Import & export**: PNG cards with embedded data, JSON cards, and standalone lorebook JSON. Works with SillyTavern and any frontend that reads the same formats
- **SillyTavern Companion**: pair your vault with SillyTavern, then send characters, personas, and lorebooks both ways with the [Companion extension](https://github.com/spaceman2408/SillyTavern-CharacterVaultCompanion)

### Keep it safe

- **Snapshots**: save points you can compare side by side and restore as a whole card or one section at a time
- **Vault backup**: one ZIP with your cards, lorebooks, personas, and settings, plus your chats if you want them. Import the ZIP to restore
- **Local storage**: your library is stored only in your browser's IndexedDB. Nothing leaves it unless you use AI features, which talk to the provider you configure, or send something to SillyTavern

<table>
  <tr>
    <td width="50%"><img src="landing/assets/screenshots/editor.webp" alt="The card editor with a first message open, the AI Context panel, and Orion"></td>
    <td width="50%"><img src="landing/assets/screenshots/chat.webp" alt="A chat with a character, with the Branches panel open"></td>
  </tr>
  <tr>
    <td align="center">Card editor and Orion</td>
    <td align="center">Chat and branches</td>
  </tr>
  <tr>
    <td><img src="landing/assets/screenshots/agent-review.webp" alt="Reviewing Vega's edits before they are applied"></td>
    <td><img src="landing/assets/screenshots/ai-studio.webp" alt="A finished character in AI Creation Studio"></td>
  </tr>
  <tr>
    <td align="center">Reviewing Vega's edits</td>
    <td align="center">AI Creation Studio</td>
  </tr>
  <tr>
    <td><img src="landing/assets/screenshots/lorebooks.webp" alt="The lorebook library with linked characters"></td>
    <td><img src="landing/assets/screenshots/recursion-map.webp" alt="The recursion map with one entry selected"></td>
  </tr>
  <tr>
    <td align="center">Lorebook library</td>
    <td align="center">Recursion map</td>
  </tr>
</table>

---

## AI is bring-your-own-key

Every AI feature is optional. The editor, lorebooks, import, export, and snapshots all work without it. Chatting with characters needs a provider or a local model.

To turn AI on, add any OpenAI-compatible endpoint in **Settings → AI**. Presets are included for NanoGPT (with sign-in), OpenRouter, OpenAI, Gemini, DeepSeek, Synthetic, and local servers like LM Studio. Requests go straight from your browser to your provider. CharacterVault has no AI server of its own. See [Privacy](https://vault.charactervault.app/docs/privacy). See [AI Setup](https://vault.charactervault.app/docs/configuration/ai-setup).

---

## Quick start

### Use it online

Open **[vault.charactervault.app](https://vault.charactervault.app)**. There's nothing to install and no sign-up.

### Run it locally

```bash
git clone https://github.com/spaceman2408/CharacterVault
cd CharacterVault
npm install
npm run dev
```

Then open `http://localhost:3000`.

### Run it with Docker

No Node needed, only [Docker Desktop](https://www.docker.com/products/docker-desktop/) (or Docker Engine with Compose).

```bash
git clone https://github.com/spaceman2408/CharacterVault
cd CharacterVault
docker compose up -d
```

Then open `http://localhost:8484`. The first start builds the image, which takes a minute or two. It restarts with Docker after that. Docs are at `http://localhost:8484/docs/`.

- **Different port:** set `CHARACTERVAULT_PORT`, e.g. `CHARACTERVAULT_PORT=9000 docker compose up -d`, or put `CHARACTERVAULT_PORT=9000` in a `.env` file next to `docker-compose.yml`.
- **Update:** `git pull`, then `docker compose up -d --build`.
- **Stop:** `docker compose down`. Your cards are not in the container, so stopping or rebuilding it loses nothing.

It only listens on this computer. Your data lives in your browser for that exact address, so cards from the hosted site or another port won't show up there. To move them, click **Backup** in the library header on the old address, then **Import** the ZIP on the new one. Tick **Include chats** to bring your character chats along. Snapshots and your chats with Orion and Vega stay behind.

---

## Documentation

The full docs are at **[vault.charactervault.app/docs](https://vault.charactervault.app/docs/)**:

- [Getting started](https://vault.charactervault.app/docs/)
- [Lorebook editor](https://vault.charactervault.app/docs/features/lorebook-editor) and recursion map
- [Vega](https://vault.charactervault.app/docs/features/ai-agent) and [AI setup](https://vault.charactervault.app/docs/configuration/ai-setup)
- [Import & export](https://vault.charactervault.app/docs/features/import-export)
- [Chat](https://vault.charactervault.app/docs/features/chat)
- [Personas](https://vault.charactervault.app/docs/features/personas)
- [SillyTavern Companion](https://vault.charactervault.app/docs/features/companion)
- [Snapshots & history](https://vault.charactervault.app/docs/features/snapshots-history)
- [FAQ](https://vault.charactervault.app/docs/faq) · [Changelog](https://vault.charactervault.app/docs/changelog)

---

## Troubleshooting

**AI buttons are disabled?** Select some text first. Every button except **Custom** stays dimmed until you do.

**Still dimmed?** The toolbar says why. If the selection is too long, select less text or raise **Context length** in **Settings → AI → Sampler**. If Max tokens is not below Context length, fix that in the same place.

**Something else?** Check the [FAQ](https://vault.charactervault.app/docs/faq), ask on [Discord](https://discord.gg/T9jbbArPrF), or [open an issue](https://github.com/spaceman2408/CharacterVault/issues).

---

## Contributing

Bug reports and ideas are welcome on [GitHub Issues](https://github.com/spaceman2408/CharacterVault/issues) or [Discord](https://discord.gg/T9jbbArPrF). For anything large, please open an issue first. See [CONTRIBUTING.md](CONTRIBUTING.md) for setup, checks, and PR guidelines.

---

## Privacy

Your cards, lorebooks, personas, and chats stay in your browser. See the [Privacy](https://vault.charactervault.app/docs/privacy) notice for hosting and optional AI details.

## Support

CharacterVault is free and always will be. If it saves you time, you can support development on [Ko-fi](https://ko-fi.com/spaceman2408).

[![ko-fi](https://ko-fi.com/img/githubbutton_sm.svg)](https://ko-fi.com/P8U227ZLA4)

New to NanoGPT or Synthetic? Signing up with a referral link also helps the project, and you get a perk too:

- [NanoGPT](https://nano-gpt.com/r/6YU364c4): 5% off your usage.
- [Synthetic](https://synthetic.new/?referral=eZOSi642hhtJQM7): $10 in subscription credit when you subscribe (doesn't stack with other offers).

## Credits

Chat guides are inspired by [Guided Generations](https://github.com/Samueras/GuidedGenerations-Extension) by Samueras (GPL-3.0). The default guide prompts are adapted from it.

Chat summaries are inspired by [Inline Summary](https://github.com/Kristyku/InlineSummary) by KristyKu. The code and prompt are our own.

## License

GNU General Public License v3.0. See [LICENSE](LICENSE).

---

<p align="center">Vibecoded with ❤️ by spaceman2408 for the AI roleplay community</p>
