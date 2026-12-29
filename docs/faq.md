# Frequently Asked Questions

## General

::: details What is Character Vault?
Character Vault is a browser-based tool for creating, editing, and organizing roleplay character cards. It supports the V2/V3 character card specification and runs in your browser with no account. Your library is stored only in your browser. Two optional features send data out: AI features talk to the provider you configure, and the [SillyTavern Companion](/features/companion) may pass encrypted transfers through a [relay](/privacy#companion). It is compatible with SillyTavern and similar tools.
:::

::: details Do I need to install anything?
No. You can use the hosted version at **[https://vault.charactervault.app](https://vault.charactervault.app)** directly in your browser. No installation required. The marketing site is **[https://charactervault.app](https://charactervault.app)**.

If you prefer to run locally or develop on the codebase, see the [Installation guide](/getting-started/installation).
:::

::: details I used the old GitHub Pages URL. Where did my characters go?
The current app is **[https://vault.charactervault.app](https://vault.charactervault.app)**. Browser storage is tied to the site origin, so a library on `spaceman2408.github.io` does not appear on `vault.charactervault.app`.

To move cards and lorebooks: on the old site, use the vault header **Backup** (ZIP). On the new app, **Import** that ZIP. Cards and lorebooks are added as copies; nothing already in the new library is changed or deleted. Settings in the backup replace this device's settings. API keys come along only if the backup included them. The GitHub Pages build may still load, but it is frozen and no longer updated.
:::

::: details Does the editor have spellcheck?
Yes. The shared editor runs a Hunspell-backed spellchecker (the same engine LibreOffice uses) with an English dictionary bundled. Misspelled words get a wavy-red underline; hover one to see up to eight suggested corrections, click **Ignore word** to skip it for yourself, or click **Add to dictionary** to never have it flagged again. Both the ignore list and your personal dictionary persist in your settings and apply across all your cards.

The checker automatically skips code fences (`` ``` ``), inline `` `code` `` spans, `{{macro}}` placeholders, Markdown image constructs, URLs/emails, HTML tags, numeric tokens, and ALL-CAPS acronyms — so JSON in Extensions and macros in Greetings won't be wrongly flagged. Hyphenated compounds pass when each segment is a valid word.

Toggle it on or off in **Settings → Editor → Spellcheck**. The English dictionary is fetched once on first use and cached locally, so it works offline. Additional languages can be added by bundling new `.aff`/`.dic` pairs.

[Learn more →](/features/editor#spellcheck)
:::

::: details Can I open Markdown image links from the editor?
Yes. Syntax like `![alt](https://…)` is always highlighted. Ctrl+click it (⌘+click on Mac, or tap on a touch screen) to open the URL. You’ll get a leave-app safety warning first. A plain click just places the cursor. Turn this off under **Settings → Editor → Links and previews → Open Markdown image links with Ctrl+click**.

[Learn more →](/features/editor#markdown-image-links)
:::

::: details What can I do with Character Vault?
You can:

- **Edit every field** of a V2/V3 character card: description, personality, greetings, lorebook, creator notes, and extensions
- **Keep standalone lorebooks** in their own library (World Info), with import/export, snapshots, and optional linking to characters (linked books stay in sync)
- **Use AI to help you write** through Orion (chat), **Vega** (writes the open card, lorebook, or persona and can reach the rest of your vault, with an optional review), **AI Creation Studio** (generate a card from a concept or tags), and an AI toolbar with enhance, rephrase, shorten, fix, and other operations
- **[Chat](/features/chat) with your characters** as any of your [personas](/features/personas)
- **Save snapshots** at any point and roll back to previous versions, either the entire card or individual sections
- **Import and export** PNG cards with embedded data and JSON files, compatible with SillyTavern, TavernAI, and other tools
- **Back up the vault** as a ZIP of cards, lorebooks, personas, and settings, and restore it later
- **Stay in control** with local IndexedDB storage, dark and light themes
:::

::: details What is the Lorebook Vault?
The home screen has a **Lorebooks** tab for standalone SillyTavern-compatible world-info books. You can create, import, export, duplicate, snapshot, and edit them without opening a character.

A character can **link** one library book. Several characters can share the same book. After you link, you’ll be asked whether to copy that book onto the character. From then on they stay in sync: edits on the character update the library book and every other linked character as they save, and edits in the Lorebooks workspace update every linked character. Exporting a card includes the lorebook on that character, not the link itself. **Detach** if you want a character to stop following the library book.

[Lorebook Vault →](/features/lorebook-vault) · [Lorebook Editor →](/features/lorebook-editor)
:::

::: details What is the recursion map?
In the lorebook editor, **Options → Map** (or book settings **Map**) shows which entries can unlock others via recursive scanning: if one entry’s content mentions another’s primary keys. From the map you can inspect unlock paths, edit those keys as chips (writes to the real entry), and bulk-set Non-recursable / Prevent further / Delay until recursion. It is an authoring aid, not a full SillyTavern runtime simulator.

[Lorebook Editor → Recursion map](/features/lorebook-editor#recursion-map)
:::

## AI Features

::: details How do I enable AI features?
To use the AI toolbar, Orion, or Vega, you must configure an AI provider:

1. Click the gear icon (**Settings**) in the library header or the workspace header
2. On the **AI** page, pick an **Endpoint**. For NanoGPT you can use **Sign in with NanoGPT** instead of pasting a key
3. Paste your API key
4. Click **Fetch models** and pick a model. Settings save automatically

For step-by-step instructions, see [AI Setup](/configuration/ai-setup). Local servers (LM Studio, KoboldCpp, Ollama) need CORS enabled; see [AI Setup → Local backends](/configuration/ai-setup#local-backends).
:::

::: details Which AI providers can I use?
Character Vault works with any OpenAI-compatible endpoint. Presets are available for:

- **Nano-GPT** — hosted endpoint with provider selection
- **Synthetic** — hosted endpoint with `syn:` aliases and a live usage card
- **OpenRouter** — multi-model gateway with key spend, optional spending cap, host selection, and routing and privacy options
- **OpenAI** and **Google Gemini** — direct endpoints for GPT and Gemini models
- **Minimax** — OpenAI-compatible endpoint
- **Moonshot (Kimi)**, **Z.ai (GLM)**, **Z.ai Coding Plan**, and **DeepSeek** — direct endpoints for those models
- **LM Studio / localhost** — local inference
- **Custom URL** — any compatible endpoint

Each preset saves your API key and model selection separately, so switching between providers restores your saved credentials. To keep an endpoint and model pair under your own name, use [Saved presets](/configuration/ai-setup#saved-presets).
:::

::: details What does the AI toolbar do?
The AI toolbar sits at the top of every text editor and offers several operations:

| Operation | Function |
| :--- | :--- |
| **Enhance** | Elaborate on selected text with more detail |
| **Rephrase** | Rewrite while preserving meaning |
| **Custom** | Type your own instruction for the AI |
| **Shorten** | Condense the selection |
| **Lengthen** | Extend with additional content |
| **Vivid** | Apply descriptive language |
| **Emotion** | Enhance emotional expression |
| **Fix** | Grammar and clarity improvements |

The buttons are customizable: reorder, hide, and re-add them, or create your own custom buttons with their own prompts and models, under **Settings → Prompts**.

Suggestions preview **in the editor as ghost text** at your selection. Accept (`Ctrl+Enter` / `⌘+Enter`) commits the edit; Reject (`Escape`) keeps the original.

See [Text Editor → AI Toolbar](/features/editor#ai-toolbar) for details.
:::

::: details What is Orion?
Orion is a built-in AI assistant that helps you brainstorm, write, and refine character content. You choose what Orion can see as context (pinned card sections and optional custom notes), then chat with it directly.

To use Orion:

1. Open the **AI Context** panel (its icon in the workspace header, tooltip "Show AI Context Panel") and select which sections the AI can see (and optionally add [custom context](/features/ai-context#custom-context))
2. Open the **Ask AI** panel (tooltip "Show Ask AI Panel") and type your question
3. Orion responds using the selected context

Orion uses your configured AI provider and understands Character Vault's features and the V2/V3 specification. See [AI Assistant Orion](/features/ai-assistant).
:::

::: details What is Vega?
**Vega** is an AI agent that **writes** the character, lorebook, or persona you have open. It can also find, create, and change your other items. You ask for a fill or a revision; when the run finishes, those fields and entries update. Orion does not do that.

1. Open **Ask AI** and click the robot icon (**Vega**) at the left of the chat header
2. Optionally enable [custom context](/features/ai-context#custom-context) as source notes
3. Send a request. Changes appear when the run finishes (or after you apply a review, if that setting is on)
4. Use **Snapshots** if you need to roll back

It can use a separate model on **Settings → Vega → Model**. Set **Settings → Editor → Chat panel** to **Vega** if you want Ask AI to open there.

Optional: enable **Settings → Vega → Review Vega's edits before applying**. Writes then open in a word-level diff so you can approve, edit, or deny them before they land. See [Vega](/features/ai-agent).
:::

::: details What are Vega skills?
Skills are instructions Vega loads for one kind of task, such as writing greetings or tightening prose. It picks one when your request matches the skill's **when to use** line and shows **Used skill** on its reply. Type `@` in Vega chat to pick one yourself.

Five ship with the app. Add your own, edit them, or switch them off on **Settings → Vega → Skills**. See [Vega → Skills](/features/ai-agent#skills).
:::

::: details What is AI Creation Studio?
A full-screen flow that generates a new character from a written concept or from tags. Name and description always run; you can skip first message and examples. Prompts, tag categories, favorites, and custom tags live under **Settings → Creation Studio**.

See [AI Creation Studio](/features/ai-creation-studio).
:::

::: details What is custom context?
**Custom context** is free-text notes you paste for one character in the **AI Context** panel, or for one lorebook in its **AI context** block. When enabled, those notes are sent to Orion, Vega, and the AI toolbar. Orion and the toolbar also use any pinned card sections; Vega reads the card with tools and does not use section pins.

- Stored only in this browser, per character or lorebook (IndexedDB)
- Not part of PNG/JSON export or SillyTavern card data
- Soft token warnings if the block is large; requests still respect your context window

See [AI Context → Custom Context](/features/ai-context#custom-context).
:::

::: details Is my API key secure?
Your API key is stored locally in your browser's storage. AI requests go straight from your browser to your provider.

Also be aware that:

- Malicious browser extensions could potentially access it
- Anyone with physical access to your unlocked computer could access it

You can remove your keys at any time with **Clear AI settings** at the bottom of **Settings → AI**. See [AI Setup → Clear AI settings](/configuration/ai-setup#security-notice).

For why keys aren't encrypted, and how to limit the damage from a leaked key, see [API Key Safety](/configuration/api-key-safety).
:::

:::: details What is the NanoGPT sign-in button?
When the **Nano-GPT** endpoint is selected in **Settings → AI**, you'll see a **Sign in with NanoGPT** button below the API key field. It signs you in using OAuth with PKCE (Proof Key for Code Exchange):

1. Click the button — a new window/tab opens to NanoGPT.
2. Approve the request on NanoGPT's site.
3. CharacterVault exchanges the approval for an API key and drops it into the API key field.
4. Your available models are auto-fetched and the model picker is populated.

Your NanoGPT password is never seen by CharacterVault, and no client secret is stored in the app. You can still paste an API key manually at any time — the two flows are interchangeable.

::: warning Browser popups must be allowed
The flow opens a new window or tab. If your browser blocks popups for this site, the button will appear to do nothing. Allow popups for your CharacterVault origin and try again.
:::

::: warning Mobile browser support
Works on **Chrome for Android**. Other mobile browsers may not relay the authorization code back to the app correctly. If sign-in doesn't complete on your phone, paste your NanoGPT API key into the API key field manually.
:::

See [AI Setup → Sign in with NanoGPT](/configuration/ai-setup#sign-in-with-nanogpt-pkce) for the full walkthrough.
::::

## Import & Export

::: details What file formats can I import?
Character Vault accepts:

- **PNG images** — character cards with embedded metadata (from SillyTavern, TavernAI, etc.)
- **JSON files** — flat V2, wrapped V2/V3, or CharacterVault's own export format
- **Vault backup ZIPs** — made with **Backup** in the library header

Click **Import** in the library header, or drag files onto the library. You can import several files at once.

For PNG files, the data is stored in a special metadata chunk inside the image. CharacterVault reads this chunk, parses the JSON, and creates a new character with the image as its avatar.
:::

::: details How do I export a character?
Open a character and click the export (download) icon in the character header, or the export button on its card in the library. You have two options:

- **Export PNG** — embeds the card in the image as a V2 `chara` chunk for the widest compatibility. Works with SillyTavern, CharacterVault, and other compatible apps. The card needs a character image; JPEG, WebP, and other formats are converted to PNG on export.
- **Export JSON** — uses the V3 wrapper (`chara_card_v3`). Includes name, description, personality, scenario, greetings, lorebook, creator information, tags, and notes (but not the character image).

See [Import & Export](/features/import-export) for details.
:::

::: details Can I import directly from SillyTavern?
Yes. Pair the two apps with the **[SillyTavern Companion](/features/companion)**, a free SillyTavern extension. You can then send characters, personas, and lorebooks both ways, without saving files.

You can also export a PNG or JSON card from SillyTavern and **Import** it, or [paste card JSON](/features/import-export#paste-a-card).

The older **CharacterVault Export** extension still works, but the Companion replaces it.
:::

## Snapshots & History

::: details How do snapshots work?
Every character card maintains a local snapshot history. When you open a character, a baseline snapshot is created automatically. You can also create manual snapshots at any time to save your progress.

To access snapshots:

1. Open a character in the workspace
2. Click **Snapshots** in the workspace header
3. Browse the timeline and select a snapshot to compare with your current draft

You can restore the entire card or restore individual sections. Each restore automatically creates a rollback snapshot so you can undo if needed. See [Snapshots & Rollback](/features/snapshots-history).
:::

::: details What types of snapshots exist?

| Badge | When It's Created |
| :--- | :--- |
| **Opened card** | Automatically the first time you open a character card. Only one baseline exists per character; it is protected from deletion. It stays last in the list. |
| **Manual save point** | When you click **Save snapshot** in the Snapshots modal. |
| **Pre-restore save point** | Automatically just before a restore (full card or section) replaces your draft, so you can undo the restore. |
| **Vega auto save point** | Automatically before Vega writes to the card, or when you apply a Vega review. |
| **Find & Replace save point** | Automatically just before a Find & Replace changes the card. |
:::

::: details How many snapshots can I keep?
Each character keeps up to 10 snapshots in total, including the protected "Opened card" baseline. That means the baseline plus the 9 most recent. When the limit is exceeded, the oldest ones are removed automatically.

Storage notes:

- If nothing has changed since the latest snapshot, a new one won't be created
- Snapshot images are memory-optimized — they only store image data when the image actually changed
- Snapshots are local; clearing browser data removes all snapshot history
:::

## Storage & Data

::: details Where is my data stored?
Your library is stored only in your browser, using IndexedDB. It leaves the browser only if you use AI features, which talk to the provider you configure, or the [SillyTavern Companion](/privacy#companion). Local data includes character cards and images, standalone lorebooks, personas, chats, snapshot history, AI configuration and settings, and UI preferences.
:::

::: details How do I back up my vault?
Use **Backup** in the library header for a ZIP of every card, standalone lorebook, persona, and your settings. **Import** that ZIP later to restore. Cards, lorebooks, and personas are added; settings in the backup replace settings on this device. API keys and roleplay chats are not included unless you tick **Include API keys** and **Include chats**.

For settings only, use **Settings → Backup**. Orion/Vega conversations and snapshots are not in either backup. Personas, roleplay chats, and custom AI context can only go in the vault Backup ZIP.

See [Import & Export → Vault backup](/features/import-export#vault-backup).
:::

:::: details What happens if I clear my browser data?
::: warning What happens when you clear your browser data:
Your cache, local storage, IndexedDB will remove all your characters, lorebooks, personas, settings, chats, and snapshot history.
:::

::: danger BACKUP YOUR VAULT
Use the library **Backup** ZIP before clearing browser data. See [Import & Export](/features/import-export#vault-backup).
:::
::::

::: details Can Safari delete my vault?
Yes. Safari can delete a site's saved data if you don't open the site for 7 days. Back up regularly, or on an iPhone or iPad, add CharacterVault to your Home Screen. See [Safari deletes saved data](/features/import-export#safari).
:::

::: details Can I use Character Vault offline?
Partly. The app has no offline install, so you need a connection to load it. Once it is open, it keeps working without a connection: you can create, edit, organize, import, and export characters. For full offline use, [run it locally](/getting-started/installation#option-2-run-locally).

AI features (Chat, Orion, Vega, and the AI toolbar) also need to reach the AI you set up. That takes a connection, unless the model runs on your own computer.
:::

## Troubleshooting

::: details Vega’s tool calls fail or it never writes the card
Vega needs a **current tool-calling / agentic** model. A small chat model, a roleplay finetune, or last year’s instruct weights will invent broken calls or dump prose instead of editing. That is the model, not a CharacterVault setting.

As of August 2026, use something in the **Qwen3.8 / DeepSeek V4 / GLM-5.3 / Kimi K3** class (or current GPT / Claude via a gateway). **Qwen3.8-27B** is a compact hosted example that handles this well. Local works too if the model was trained for tools. **Gemma 4** (including **E2B** / **E4B**) is a real option. Bigger parameters with tool-call training are still more reliable on large jobs. Map Vega on **Settings → Vega → Model** so Orion can stay on a cheaper chat model.

[Vega → Troubleshooting](/features/ai-agent#troubleshooting)
:::

::: details The AI toolbar buttons are disabled
Usually nothing is selected. Every button except **Custom** stays dimmed until you select text, and the toolbar shows "Select text to use AI".

If they are still dimmed with text selected, the toolbar says why:

- **Selection too long** — The selected text exceeds the AI's context window. Select less text or increase **Context length** under **Settings → AI → Sampler**.
- **Max tokens not below Context length** — Lower **Max tokens** or raise **Context length** under **Settings → AI → Sampler**.
:::

::: details My API requests are failing
Common causes include:

- **Missing /v1 in URL** — If your base URL doesn't end in `/v1`, the error message will suggest adding it. This is a common configuration mistake with OpenAI-compatible endpoints.
- **Invalid API key** — Verify your key is correct and hasn't expired. Check your provider's dashboard for status.
- **Wrong model** — Ensure the model ID matches what your provider offers. Use the **Fetch models** button in Settings to see available models.
- **Context length too small** — If you're sending too much content, increase the Context length under **Settings → AI → Sampler**.

See [AI Setup → Troubleshooting](/configuration/ai-setup#troubleshooting-context-warnings) for more.
:::

::: details The context window is too small warning
This appears when your content exceeds the configured context length. Solutions:

- Select less text for AI operations
- Increase **Context length** under **Settings → AI → Sampler**
- Decrease **Max tokens** to leave more room for input

The system reserves a 256-token safety margin automatically.
:::

::: details Can I customize the AI prompts?
Yes, all built-in toolbar operation prompts are customizable:

1. Open **Settings** in the workspace header
2. Go to the **Prompts** page
3. Edit the prompt template for any operation

Each prompt must include `${text}` as a placeholder (the selected or full editor content). The Custom operation also requires `${instruction}`. See [Text Editor → Customizing AI Operation Prompts](/features/editor#customizing-ai-operation-prompts).
:::

::: details How do I add my own toolbar button?
On **Settings → Prompts**, use **New custom button** under **Add buttons**. Give it a label, icon, and color, then write a prompt template containing `${text}`. The button appears at the end of every editor toolbar and can have its own model mapping, just like the built-ins. See [Text Editor → Custom Buttons](/features/editor#custom-buttons).
:::

::: details Can each toolbar button use a different model?
Yes. On **Settings → Prompts**, expand any operation and set **Model for this prompt**. You can keep **Default (AI settings)** or point that op at another endpoint (any provider preset, LM Studio, a saved custom endpoint, or a custom URL) and model. Add keys on the **AI** page first. Custom buttons you create get the same picker inside their button editor.

Chat, Orion, and AI Creation Studio always use the model on the AI page. **Vega** has its own setting under **Settings → Vega → Model**. Lorebook ✨ key generation uses the model set for the **Custom** prompt.

See [AI Setup → Per-prompt model routing](/configuration/ai-setup#per-prompt-model-routing) and [Editor → Per-operation model routing](/features/editor#per-operation-model-routing).
:::

::: details The NanoGPT sign-in button does nothing
Your browser is most likely blocking the popup that opens NanoGPT's authorization page. Click the popup-blocker icon in your browser's address bar and allow popups for this site, then click **Sign in with NanoGPT** again. On mobile, prefer Chrome — other mobile browsers may not relay the authorization code back to the app, in which case paste your API key manually into the API key field instead.
:::

::: details How do I report a bug or request a feature?
Visit the [Character Vault GitHub repository](https://github.com/spaceman2408/CharacterVault) to open an issue.
:::

## Privacy

::: details Is Character Vault private? Where is my data stored?
Yes for core use: character cards and settings stay in **your browser** (IndexedDB and related local storage). There is no CharacterVault account and no CharacterVault cloud library.

Optional AI features send the content you choose to the **AI provider you configure**. The public site is hosted on Cloudflare Pages, which may process normal website access logs under Cloudflare’s policies.

See the full [Privacy](/privacy) notice for details.
:::