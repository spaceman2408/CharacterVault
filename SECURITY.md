# Security Policy

## Reporting a vulnerability

Please don't report security issues in public issues, pull requests, or Discord channels.

[Report it privately on GitHub](https://github.com/spaceman2408/CharacterVault/security/advisories/new) instead. Only the maintainer can see the report. If you can't use GitHub, message spaceman2408 directly on [Discord](https://discord.gg/T9jbbArPrF) and we'll find a private way to share details.

Please include:

- What the issue is and what an attacker could do with it
- Steps to reproduce, or a sample card, lorebook, or file that triggers it
- The browser you used, and whether you tested the hosted site, a local build, or Docker
- For the Companion, your SillyTavern and extension versions

Please test with your own vault and pairing, not other people's, and don't flood the hosted relay.

You'll get a reply within a week, often sooner. This is a one-person project, so please allow reasonable time for a fix before you disclose publicly. You'll be credited in the release notes unless you'd rather not be.

## Supported versions

Only the latest release gets fixes. That's the version on [vault.charactervault.app](https://vault.charactervault.app) and the `main` branch. For the SillyTavern Companion, it's the latest version of the extension.

Bugs that are only on [staging](https://staging.charactervault.app) are welcome too. Report them the same way.

## Scope

CharacterVault runs in your browser. It has no accounts and no server that stores your cards, so most of the risk is in what the app does with files and text it didn't write itself. The one server of its own is the Companion relay, which passes on encrypted transfers and stores nothing.

In scope:

- **The web app** (`src/`): for example, script injection through an imported card, a lorebook, a persona, Creator Notes, a chat message, or AI replies; a linked image in Chat that loads without a click; a way around the Creator Notes preview sandbox; or a crafted PNG, JSON, or ZIP file that crashes or takes over the app.
- **Vega, the AI agent** (`src/agent/`): for example, text hidden in a card or lorebook that gets Vega to delete something without your confirmation, or to change an item you don't have open without your review.
- **The SillyTavern Companion** (`src/services/companion/`, `public/companion-relay.html`, and the [extension](https://github.com/spaceman2408/SillyTavern-CharacterVaultCompanion)): for example, a site that pairs without your approval, a way around the matching code, a transfer that skips SillyTavern's approval while **Fast transfers** is off, or a crafted transfer that takes over either app. Report extension issues here too.
- **The Companion relay** (`relay/`): for example, reading or changing a transfer, or joining someone else's pairing.
- **The Docker image** (`Dockerfile`, `docker/`): for example, a default that exposes more than the app.
- **API key handling**: keys leaking to anyone other than the provider you set up, or into exports when you didn't opt in.
- **The docs and landing sites**, if a bug there could affect users.

Out of scope:

- Problems at your AI provider, or with content a model generates
- Vega making a bad edit, or following text in a card, when you still had to approve the result or it only changed the item you were working on
- Bugs in SillyTavern itself. Report those to [SillyTavern](https://github.com/SillyTavern/SillyTavern)
- What a paired app can do after you turn on **Fast transfers** in both apps
- Creator Notes loading images, fonts, or styles from other sites. That's expected, and the [Privacy notice](https://vault.charactervault.app/docs/privacy#imported-cards-and-remote-content) explains it
- Anything that needs someone who already controls your browser or device
- Cloudflare's own infrastructure. Report those to [Cloudflare](https://www.cloudflare.com/disclosure/)
- Missing security headers or version disclosure with no clear attack

## How your data is handled

See the [Privacy notice](https://vault.charactervault.app/docs/privacy) for what's stored locally, what goes to your AI provider, and what the Companion relay can see.
