# Installation

Character Vault runs entirely in your browser. You can use the hosted version or run it locally.

## Option 1: Use Online (Recommended)

Visit **[https://vault.charactervault.app](https://vault.charactervault.app)** and start using Character Vault immediately. No installation required. The marketing site is **[https://charactervault.app](https://charactervault.app)**.

## Option 2: Run Locally

Running locally lets you develop on the codebase or use the app without an internet connection (AI features still require an API endpoint).

### Prerequisites

- **Node.js** — LTS version from [nodejs.org](https://nodejs.org/)
- **npm** — Comes with Node.js

### Steps

1. **Clone the repository**:

   ```bash
   git clone https://github.com/spaceman2408/CharacterVault
   cd CharacterVault
   ```

2. **Install dependencies**:

   ```bash
   npm install
   ```

3. **Start the development server**:

   ```bash
   npm run dev
   ```

4. **Open in browser** — The terminal will display a local address (typically `http://localhost:3000`).

### Build for Production

```bash
npm run build
```

The production build outputs to the `dist/` directory.

## Connect SillyTavern {#sillytavern-integration}

The **[SillyTavern Companion](/features/companion)** is a free SillyTavern extension that pairs SillyTavern with your vault. You can then send characters, personas, and lorebooks both ways, without saving files. Choose **Companion** at the top of your library for the setup steps, or read the [guide](/features/companion#install-and-connect).

It replaces the older **CharacterVault Export** extension, which only copied characters to your clipboard. That one still works if you have it.

## What's Next?

- [Create your first character](/getting-started/creating-characters)
- [Configure the AI assistant](/configuration/ai-setup)
- [Vega](/features/ai-agent)
