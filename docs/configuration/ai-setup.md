# AI Setup

Character Vault's AI features (Orion, Vega, the AI toolbar, and AI Creation Studio) require an AI provider endpoint. This guide covers every option in the settings panel.

## Quick start

1. Click the gear (**Settings**) in the library header or the character workspace header.
2. On the **AI** page, pick an **Endpoint**, or **Custom URL**. Nano-GPT is selected by default.
3. Paste your API key (leave it blank for a local server or any endpoint that doesn't need one).
4. Click **Fetch models** and pick a model. The model can't be typed in on this page; if Fetch models fails, fix the URL, key, or [CORS](#local-backends) first.
5. Close the panel. Settings save automatically as you change them.

Orion and Vega won't run until a model is set.

## Local backends (LM Studio, KoboldCpp, Ollama) {#local-backends}

CharacterVault calls your AI server directly from the browser, so a local server must allow browser requests (CORS).

- Use the server's OpenAI-compatible base URL ending in `/v1`, for example LM Studio `http://127.0.0.1:1234/v1`, KoboldCpp `http://localhost:5001/v1`, or Ollama `http://localhost:11434/v1`.
- Enable CORS on the server: the **Enable CORS** server setting in LM Studio, or the `OLLAMA_ORIGINS` environment variable for Ollama.
- Leave **API key** blank, then click **Fetch models** yourself (models are only fetched automatically for presets with a saved key).
- **Failed to fetch** or **Network error** usually means the server isn't running or CORS is blocking the browser.
- The hosted app is served over https. `localhost` / `127.0.0.1` work, but a plain-http LAN address (another machine on your network) is usually blocked by the browser.

## Opening Settings

Click the gear (**Settings**) in the library header, or **Settings** in the character workspace header (icon only on small screens). On phones in the library it is under **More actions**.

The pages are listed on the left. On a phone you see the list first, then the page you pick. The search box above the list finds any setting by name.

| Page | What's there |
| :--- | :--- |
| [**AI**](#ai-config-tab) | Endpoint, key, model, reasoning, and sampler |
| [**Prompts**](#prompts-tab) | The AI toolbar's buttons and prompts, and a model for each |
| [**Chat**](#chat-page) | Roleplay chat: look, presets, prompts, world info, guides, and summaries |
| [**Vega**](#agent-skills-tab) | Vega's model, edits, mascot, personas, and skills |
| **Appearance** | Light and dark themes |
| [**Editor**](#editor-page) | Default chat panel, links, export check, colors, macros, and spellcheck |
| [**Sections**](#sections-tab) | Which tabs the character editor shows, and in what order |
| [**Creation Studio**](#creation-studio-tab) | What the Studio generates, its tags, and its prompts |
| [**Backup**](#backup-tab) | Export or import your settings |

Changes save automatically, a moment after you make them. Prompt text saves when you click out of the box. The footer shows **Saving…**, **Saved**, or **Not saved** with the reason, for example a prompt missing `${text}`.

Close the panel with **Close** or `Escape`. Anything still waiting is saved first. A change that can't be saved (the footer says why) is dropped when you close. If settings fail to load, saving stays off and **Try again** reloads them, so nothing is overwritten.

To undo a change, change it back. In a prompt box, `Ctrl+Z` / `⌘+Z` also undoes **Reset to default** and inserted variables while you are still on that page.

## AI {#ai-config-tab}

### Endpoint {#api-base-url}

Choose a provider from the **Endpoint** dropdown, or select **Custom URL** to type in any OpenAI-compatible endpoint:

| Endpoint | Base URL | When to Use |
| :--- | :--- | :--- |
| **Nano-GPT** | `https://nano-gpt.com/api/v1` | NanoGPT hosted endpoint. Supports provider selection and subscription billing. |
| **Synthetic** | `https://api.synthetic.new/v1` | OpenAI-compatible endpoint. Prefer `syn:` aliases so you always get the latest recommended model. |
| **OpenRouter** | `https://openrouter.ai/api/v1` | OpenRouter multi-model gateway. Use `org/model` slugs such as `openai/gpt-4o`. Supports host selection plus routing and privacy options. |
| **OpenAI** | `https://api.openai.com/v1` | GPT models direct from OpenAI. |
| **Google Gemini** | `https://generativelanguage.googleapis.com/v1beta/openai` | Gemini models direct from Google. Free tier available. |
| **Minimax** | `https://api.minimax.io/v1` | OpenAI-compatible endpoint. API keys start with `sk-cp`. |
| **Moonshot (Kimi)** | `https://api.moonshot.ai/v1` | Kimi models direct from Moonshot, pay as you go. Use a key from the Moonshot platform. Kimi's coding-plan endpoint blocks browser requests, so it can't be used here. |
| **Z.ai (GLM)** | `https://api.z.ai/api/paas/v4` | GLM models direct from Z.ai, pay as you go. |
| **Z.ai Coding Plan** | `https://api.z.ai/api/coding/paas/v4` | GLM models on a GLM Coding Plan subscription. Uses a normal Z.ai API key. |
| **DeepSeek** | `https://api.deepseek.com/v1` | DeepSeek models direct from DeepSeek. |
| **LM Studio / localhost** | `http://127.0.0.1:1234/v1` | Local inference with LM Studio. |
| **Custom URL** | Any URL | Any OpenAI-compatible endpoint (e.g., a self-hosted API). |

Nano-GPT is selected by default. When you switch, the **Base URL** field below updates. Each base URL keeps its own saved key and model, so you can switch between providers without re-entering them.

#### Saved presets {#saved-presets}

A saved preset remembers an endpoint and the model you picked, under a name of your choice. Use them to switch between favorite models with one click, such as Kimi, GLM, and DeepSeek on OpenRouter.

1. Pick an endpoint, or **Custom URL** and enter the URL.
2. Pick a model.
3. In the **Preset** row at the top, click **Save as preset**. The name starts as the provider and model, like `OpenRouter · kimi-k3`. Press **Enter** or **Save**.

Your presets are in the **Preset** dropdown. Picking one switches to that endpoint and model. Presets on the same endpoint share its key, so you enter an OpenRouter key once for all your OpenRouter presets. If you then pick a different model, the dropdown goes back to **None** and you can save the new pair.

Saved presets also appear in the robot menu in [Chat](/features/chat), and under **Saved** in the endpoint lists for toolbar prompts, Vega, and summaries. Picking one there sets both its endpoint and its model. See [Per-prompt model routing](#per-prompt-model-routing).

To remove one, pick it and click **Remove**, then confirm. Only the preset goes away: the URL, key and model stay as they are.

Next to **Get your key**, the Nano-GPT and Synthetic endpoints also show **New? Sign up (referral)**. That's a referral link: signing up through it supports CharacterVault, and you get a perk too. On NanoGPT you get 5% off usage. On Synthetic you get $10 in subscription credit when you subscribe (it doesn't stack with other offers). Use the provider's plain site if you prefer.

### API key

Enter your API key in the masked field. It looks like a password, but it is a normal text field so browsers do not treat the settings panel as a login form. The key is saved per base URL — if you switch providers and come back, your key is restored.

Many endpoints include a link to the provider's key page: **Get your key ↗** by the **API key** label.

::: warning
Your API key is stored locally in your browser's storage. It could be accessed by malicious browser extensions or if someone gains physical access to your unlocked computer.
:::

### Sign in with NanoGPT (PKCE)

With the **Nano-GPT** endpoint, a **Sign in with NanoGPT** button appears below the API key field. Instead of pasting an API key, you can sign in with your NanoGPT account — CharacterVault walks you through a secure OAuth flow using PKCE (Proof Key for Code Exchange), no client secret stored anywhere, no password ever seen by this app.

**How it works**

1. Click **Sign in with NanoGPT**. A new browser window/tab opens to NanoGPT's authorization page.
2. Approve the request on NanoGPT's site.
3. NanoGPT redirects back to a small relay page that returns the authorization code to CharacterVault.
4. CharacterVault exchanges the code (plus the one-time PKCE verifier) for an API key and drops it into the API key field for you.
5. Your available models are **automatically fetched** — the model dropdown is populated as soon as sign-in completes, so you can pick a model and start chatting immediately.

The success toast confirms the result, e.g. **"Signed in. Fetched 47 models."**

::: warning Browser popups must be allowed
The sign-in flow opens a new window or tab. If your browser blocks popups for this site, the button will appear to do nothing. Allow popups for `vault.charactervault.app` (or your hosted origin) and try again. If you previously dismissed the permission, click the popup-blocker icon in the address bar to allow them for this site.

::: warning Mobile browser support
PKCE sign-in works best on desktop browsers. Mobile support depends on the browser:

- **Chrome on Android** — Works. The sign-in opens in a new tab and returns successfully.
- **Other mobile browsers** — May work, may not. Some mobile browsers handle popup/tab handoff differently and can fail to relay the authorization code back to the app. If sign-in doesn't complete on your phone, paste an API key manually instead.

If you're on mobile and the button doesn't progress past "Signing in...", open the page in Chrome or paste your API key directly into the API key field.
:::

You can still paste an API key manually at any time — the two flows are interchangeable.

The key sign-in creates is a normal NanoGPT API key: the app can spend from your NanoGPT balance until you revoke or limit that key on NanoGPT.

### Model

Click the model field (or **Fetch models**) to load and choose a model. Selection opens a **sheet** (bottom sheet on phones, centered dialog on larger screens) so the list is not clipped by the settings panel:

- **Search** — Type in the filter field to narrow models by name or ID. Words match in any order, so `deepseek 4` or `flash thinking 4.1` finds the model. On mobile, the search field uses a large enough font to avoid iOS zoom.
- **Order** — After **Fetch models**, the list is sorted by model name rather than maker, so the same model from different makers sits together.
- **Keyboard** — Press `Enter` to select the first match, `Escape` to close the sheet only (not the whole Settings panel).
- **Tap outside / Close** — Dismiss without changing the selection.

Model selections are saved per base URL, so switching providers remembers your last chosen model for each.

This is your **global default** model, used by Orion, AI Creation Studio, Vega when its model is Default, [Chat](/features/chat), and any toolbar prompt still set to **Default** on the [Prompts page](#prompts-tab).

On **Synthetic**, `syn:` aliases (Large text, Small text, and vision variants) are listed first; embedding-only models are omitted. On **OpenRouter**, the picker uses display names and drops non-text models. Both adapters seed reasoning-effort allowlists when the catalog reports them.

With an OpenRouter API key, the list only shows models that key can use. Models blocked by your OpenRouter guardrails, ignored providers, or privacy settings are left out. Without a key you get the full public list. [OpenRouter Options](#openrouter-options) can narrow it further to free or zero-data-retention models.

### Provider (NanoGPT and OpenRouter)

Some models support **provider selection** — choosing which backend (host) serves the request. When available, a **Provider** control (called **Host** on OpenRouter) appears below the model selector. It uses the same sheet pattern as the model picker. Each provider shows its per-1k-token pricing for input and output.

- **Platform default** — Let NanoGPT or OpenRouter pick the host.
- **Specific provider** — Pick a named provider to control cost, latency, or quality.

Provider preferences are saved per model — switching models remembers your choice.

#### On OpenRouter

The list comes from the model's endpoints, so one host can appear more than once. The tag next to its name tells them apart: a quantization (`fp8`, `bf16`), a region (`us-central1`), or a tier (`turbo`). A pinned host is tried first.

- **Only use this host** appears once a host is pinned. Off (default), OpenRouter falls back to another host when the pinned one is down or busy. On, the request fails instead.
- The list shows every host, including ones your OpenRouter account, key, or the [privacy options](#openrouter-options) block. A blocked host is skipped, or the request fails when **Only use this host** is on.
- Hosts that [Minimum quantization](#minimum-quantization) rules out are greyed out at the bottom of the list, marked **Below 8-bit** (or whichever floor you picked) or **Unknown quant**.
- Vega requests that call tools also skip hosts without tool support, whatever you pinned.
- To see which host actually answered, open a reply's stats info. **Provider** shows the host OpenRouter reports.

#### Minimum quantization {#minimum-quantization}

Below **Host**, OpenRouter shows **Minimum quantization** and a **Hide unknown** switch. Lower-precision hosts are cheaper but can write worse output; these skip them.

| Option | Default | What it does |
| :--- | :--- | :--- |
| **Minimum quantization** | Any | Skips hosts below the chosen precision. Each level counts every quant of that size: **4-bit** (fp4, int4, nvfp4, mxfp4), **6-bit** (fp6), **8-bit** (fp8, int8, mxfp8), **16-bit** (bf16, fp16), and **32-bit** (fp32). Hosts that don't report a quantization still count. |
| **Hide unknown** | Off | Also skips hosts that don't report a quantization. Works with **Any** too. |

Both apply to every request, including models with a pinned host: a pinned host below the floor is skipped, or the request fails when **Only use this host** is on. If no host is left, the error says **Minimum quantization** or **Hide unknown** is on.

::: tip Native int4 models
Some models, such as Kimi K2.5, are trained to run at int4, so their int4 hosts are full quality. An **8-bit** floor skips those hosts. Use **4-bit** for these models.
:::

### NanoGPT account {#nanogpt-account-overview}

With the Nano-GPT endpoint, the **Account** group shows:

- **Balance** (USD / Nano) from NanoGPT’s check-balance API  
- **Subscription status** (active / grace / not active) and weekly input-token quota when available  

**Usage ↗** in the card header opens your NanoGPT usage page. The card keeps its size while it loads, so the settings below do not jump. **Sign in with NanoGPT** asks to read your balance and usage so the card can load both.

Refresh is rate-limited (about 30 seconds). Closing and reopening Settings within about a minute reuses the last result so the APIs are not hit again.

### Synthetic Usage

With the **Synthetic** endpoint, the **Account** group shows live subscription limits from Synthetic’s `/v2/quotas` API:

- **Five-hour requests** — rolling request count, remaining, and next tick
- **Weekly credits** — remaining credit amount and next regeneration time when Synthetic reports them

Refresh is rate-limited (about 30 seconds). Closing and reopening Settings within about a minute reuses the last result. Cheaper models spend a fraction of one request. The card stays a stable size while loading so the rest of the settings panel doesn’t jump.

Paste a Synthetic API key to load usage. Billing details live on [synthetic.new/billing](https://synthetic.new/billing).

### OpenRouter Usage

With the **OpenRouter** endpoint, the **Account** group reads `GET /api/v1/key` for the current inference key:

- **Spend** — today, this week, this month, and all time (USD)
- **Key spending limit** — used / remaining and whether the cap resets, when the key has one
- **Free-tier notice** — if OpenRouter reports a free-tier key, models ending in `:free` are limited to 20 requests per minute and 50 per day until you buy credits
- **Expiry** — shown when the key has an expiration date

Refresh is rate-limited (about 30 seconds). Closing and reopening Settings within about a minute reuses the last result. Spend is this **API key’s** OpenRouter credit usage — a normal inference key does not return account balance. Manage credits at [openrouter.ai/settings/credits](https://openrouter.ai/settings/credits).

### OpenRouter options {#openrouter-options}

With the OpenRouter endpoint, an **OpenRouter** group appears. Your account's privacy settings, ignored providers, and guardrails on openrouter.ai still apply on top of these.

| Option | Default | What it does |
| :--- | :--- | :--- |
| **Host priority** | Balanced | Which hosts OpenRouter tries first: **Balanced** (spread by price and uptime), **Cheapest**, **Fastest** (most tokens per second), or **Quickest start** (lowest time to first token). A model with a pinned host uses the pin instead. |
| **Always use Exacto for Vega** | Off | Keeps quality-first host order for Vega tool calls even when a host priority is set. See [Exacto and Vega](#exacto-and-the-agent). |
| **No training on prompts** | Off | Skips hosts that may store and train on your prompts. Some allowed hosts still keep prompts for a short time, for example to check for abuse. |
| **Zero data retention only** | Off | Only uses hosts that never store your prompts. Model lists hide models with no such host. |
| **Free models only** | Off | Shows only $0 models in OpenRouter model lists. Requests are unchanged. Free models have a daily request limit on your account. |

The privacy options apply to every request, including models with a pinned host. A pinned host that doesn't meet them is skipped, or the request fails when **Only use this host** is on. If no host qualifies, OpenRouter's error links to its own privacy settings, and CharacterVault adds which of these options is on.

**Free models only** and **Zero data retention only** filter the model pickers on the AI, [Prompts](#prompts-tab), Chat, and Vega pages. A model you already picked stays selected even when a filter hides it.

#### Exacto and Vega {#exacto-and-the-agent}

OpenRouter's **Auto Exacto** runs by default on every request that includes tools, which here means [Vega](/features/ai-agent). It puts the hosts with the most reliable tool calls first. Any host priority other than **Balanced** turns it off.

**Always use Exacto for Vega** keeps it for Vega anyway. Vega requests that call tools use the model's `:exacto` variant and leave out the host priority, while Orion and the AI toolbar still follow it. A pinned host still comes first, and model IDs that already have a variant (such as `:free`) are left as they are.

::: tip Prompt caching
Vega runs for Claude models on OpenRouter are marked cacheable, so the provider can read the prompt back from its cache. Exacto can switch hosts partway through a Vega run, which loses prompt-cache hits. If cache hits matter more to you, leave this off and set **Host priority** to **Cheapest**, or pin a host, so Vega stays on one host. See [Vega → Prompt caching](/features/ai-agent#prompt-caching).
:::

### NanoGPT options {#nanogpt-options}

With the Nano-GPT endpoint, a **NanoGPT** group appears with three toggles:

- **Subscription models only** — When on, clicking **Fetch models** only returns models included in your NanoGPT subscription. When off, paid models are also listed.
- **Pay-as-you-go billing** — Force pay-as-you-go pricing even with an active subscription. This is required for provider selection on subscription-covered models: with **Subscription models only** on and this off, the **Provider** picker is grayed out and your subscription picks the provider.
- **Cache-capable provider routing** — Route each request to a provider that supports prompt caching for lower cost and latency. When on, CharacterVault sends `caching: true` on chat completions, and NanoGPT sticks to a matching cache-capable provider across follow-up requests by default. This is capability-based routing: if no cache-capable provider is available for a model, the request **fails** rather than silently falling back — so leave it off for models you aren't sure about. It works alongside a selected provider; an explicit **Provider** choice (if set) still sends `X-Provider`.

### Generation {#advanced-options}

Three switches control streaming and reasoning:

| Option | Default | What It Does |
| :--- | :--- | :--- |
| **Streaming** | On | AI responses appear in real-time as they're generated. When off, the full response appears at once after completion. |
| **Reasoning** | On | Requests thinking/reasoning from models that support it (DeepSeek, Qwen/QwQ, OpenAI o-series, OpenRouter reasoning models). Turning it off asks OpenRouter and NanoGPT models to skip reasoning. Models that always think fall back to their lowest effort. On other providers it only stops CharacterVault from asking, so models that think by default still think. |
| **Show reasoning** | On | When reasoning is enabled, the AI's thinking process is shown in a collapsible section before the response. |

Some proprietary models (such as the OpenAI o-series) reason but never return their thinking text. Settings shows a note under the model when you pick one.

When reasoning is on, an **Effort** dropdown appears (Minimal through Max / Extra high). Which levels a model accepts depends on the provider: GPT-style models often use Minimal–High (and Extra high), while many SOTA thinking models (DeepSeek V4, GLM-5.x, Kimi, etc.) mainly use High and Max.

Full guide: [Reasoning Effort](/configuration/reasoning-effort).

### Sampler {#sampler-tab}

- **Quick preset** — One-click **Creative**, **Balanced**, or **Factual**.
- **Temperature** and **Top P** sliders.
- **Max tokens** slider and **Context length** dropdown.

See [Sampler Settings](/configuration/sampler-settings) for a full explanation of every setting.

### Clear AI settings {#security-notice}

Your API key is stored locally in your browser. To remove it, use **Clear AI settings** at the bottom of the AI page. It asks first, and your characters are not affected.

Once you confirm, it removes saved keys for **every** provider, not just the current one, along with remembered models, the NanoGPT and OpenRouter options, and the streaming/reasoning toggles. [Saved presets](#saved-presets) stay, but without their keys. Prompt templates, **per-prompt models**, and Vega's model are kept (they do not store secrets), so you will need keys again before a mapped endpoint works.

## Prompts {#prompts-tab}

Choose the AI toolbar's buttons, edit the prompt behind each one, and optionally give it its own endpoint and model.

- **Toolbar buttons** — Reorder and remove buttons. See [Text Editor → AI Toolbar](/features/editor#ai-toolbar).
- **Add buttons** — Put removed ones back, or create your own with a label, icon, color, prompt, and model.
- **Primary operations** — Enhance, Rephrase, and Custom. Click one to expand and edit it.
- **Polish operations** — Shorten, Lengthen, Vivid, Emotion, and Fix.

Vega's model is on the [Vega page](#agent-model).

### Prompt text

Every prompt must contain `${text}` — this is where your selected text gets inserted. The Custom (Instruct) prompt also requires `${instruction}` for your typed instruction. Custom buttons you create need `${text}` in their template as well. You don't have to type these: the chips under each prompt (**Selected text**, **Your instruction**) insert the placeholder at the cursor, or select it if the prompt already has it. A chip turns red when a required placeholder is missing.

### Per-prompt model routing

Under each expanded prompt, **Model for this prompt** controls which API endpoint and model run that operation:

| Control | What it does |
| :--- | :--- |
| **Endpoint** | **Default (AI settings)** uses the endpoint and model from the AI page. Or pick another provider, LM Studio / localhost, or a custom URL you already set up. Your [saved presets](#saved-presets) are listed by name under **Saved**; picking one sets its model as well. |
| **Model** | When not on Default: open the same style of model sheet as the AI page, **Fetch models** for that endpoint, or type a model ID manually. |

**Examples**

- Map **Fix** to a fast NanoGPT model for cheap grammar passes.
- Map **Rephrase** to OpenRouter’s DeepSeek (or another host) while Enhance stays on your global model.
- Leave most ops on Default and only override the ones that need a specialist model.

**Requirements**

- API keys are managed on the **AI** page. The Prompts page only **selects** among endpoints you've set up there. An endpoint with no key still fetches models; if it does need a key, you get its own error.
- A mapped prompt must have both an endpoint and a non-empty model ID. Until it does, settings don't save and the footer names the prompt.
- Collapsed prompt headers show `→ {modelId}` when a mapping is set.

**What uses which model**

| Surface | Uses |
| :--- | :--- |
| **Vega** | **Settings → Vega → Model**, or the AI page |
| AI toolbar ops (Enhance, Fix, and the rest) | **Model for this prompt**, or the AI page |
| Lorebook **AI key generation** (✨) | The model set for **Custom**, or the AI page |
| [**Chat**](/features/chat) | The AI page |
| [Chat summaries](/features/chat#summaries) | **Settings → Chat → Summaries → Model for summaries**, or the AI page |
| **Orion** | The AI page |
| **AI Creation Studio** | The AI page |

Sampler, streaming, and reasoning settings always come from the AI page.

For full details on placeholders and the toolbar, see [Customizing AI Operation Prompts](/features/editor#customizing-ai-operation-prompts).

## Chat {#chat-page}

Settings for roleplay [Chat](/features/chat):

- **AI** shows the endpoint, model, thinking, and sampler that Chat uses. They come from the AI page.
- **Display** — message style, text size, width, and whether `Enter` sends.
- **Preset**, **World info**, **Prompts**, and **Prompt order** — what the AI is sent, and in what order. See [What the AI reads](/features/chat#what-the-ai-reads).
- **[Guides](/features/chat#guides)** and **[Summaries](/features/chat#summaries)**.

## Vega {#agent-skills-tab}

### Model {#agent-model}

**Model for Vega** uses the same endpoint and model picker as a toolbar prompt:

- **Default (AI settings)** uses the model from the AI page.
- Or choose an endpoint you already saved a key for, then pick or type a model ID.
- Or pick one of your [saved presets](#saved-presets) under **Saved**, which sets the model too.

Characters, lorebooks, and personas share it. Sampler, streaming, and reasoning stay global. See [Vega](/features/ai-agent#model-for-agent).

### Edits, mascot, personas, and skills {#edits-personas-and-skills}

- **Edits:** **Review Vega's edits before applying** lets you check each edit before it lands. See [Vega → Review edits](/features/ai-agent#review-edits). **Remember earlier edits in the chat** (off by default) shows Vega exactly what it wrote in earlier runs. See [Vega → Remember earlier edits](/features/ai-agent#remember-earlier-edits).
- **Mascot:** **Show the mascot in the corner** (on by default). See [Vega → Leaving mid-run](/features/ai-agent#leaving-mid-run).
- **Writing personas:** a preferred description length and a writing skill for persona requests.
- **Skills:** instructions Vega loads for a kind of task, such as writing greetings. Turn skills on or off, edit the ones that come with the app, add your own, or move them as files with **Import**, **Export all**, and **Select**. See [Vega → Skills](/features/ai-agent#skills).
- **Tools glossary:** every tool Vega can call. Click a name to copy it into a skill.

## Editor {#editor-page}

- **Chat panel:** which chat Ask AI opens on: **Orion** (talks, does not write the card) or **Vega** (writes the open card or book). You can still switch in the chat header.
- **Links and previews:** **Open Markdown image links with Ctrl+click**, and **Warn about remote content in Creator Notes preview**, which says when the notes load images, fonts, or styles from another site. Both are on by default. See [Markdown image links](/features/editor#markdown-image-links) and [Creator Notes → Sandboxed Rendering](/features/creator-notes#sandboxed-rendering).
- **Export:** **Check cards before export** (on by default) lists likely mistakes before a card downloads. See [Import & Export → Check before export](/features/import-export#check-before-export).
- **Roleplay colors**, **Name macros**, and **Spellcheck:** covered under [Editor](/features/editor#editor-features).

## Creation Studio {#creation-studio-tab}

Preferences for [AI Creation Studio](/features/ai-creation-studio):

- **Generation fields:** Name and Description always run. Toggle **First Message** and **Examples** independently.
- **Tag browser:** hide NSFW (Kink & Fetish) and hide individual tag categories.
- **Generation prompts:** editable templates per field, with `${concept}` / `${name}` / `${description}` required where listed. Click a chip under a prompt to insert its variable at the cursor. **Reset to defaults** restores stock prompts.
- **Lucky vortex:** the **I'm Feeling Lucky** animation. Toggle it off if the visual effect gets distracting or slows down your device.

## Sections {#sections-tab}

Choose which tabs the character editor shows. Hide tabs you don't use, reorder the rest, and reset to defaults at any time. See [Section Tab Layout](/configuration/section-layout) for the full guide.

## Backup {#backup-tab}

Export or import **settings only** (no character cards or lorebooks). For a ZIP of the whole vault, use the library header **Backup** instead. See [Import & Export → Vault backup](/features/import-export#vault-backup).

### Export settings

Downloads all your settings as a JSON file. That's every page here, plus favorite tags and choices like library sorting and panel sizes. Personas are in [vault backups](/features/import-export#vault-backup).

- Export uses your **saved** settings, so a change the footer shows as **Not saved** is left out.
- **Include API keys** is off by default. Turn it on only to move your own setup between browsers. That file contains live keys.

### Import settings

Choosing a backup file asks **Restore settings from backup?** first. **Restore** replaces your current settings and can't be undone, so export your own backup first if you might want them back. **Cancel** changes nothing.

- A backup **without** keys keeps the API keys already on this device.

## Missing /v1 Detection

If a request fails with a network or server error and the base URL doesn't end in `/v1`, the error message suggests adding `/v1` to the URL. This catches a common configuration mistake with OpenAI-compatible endpoints.

## Context length & Max tokens

These are under **Settings → AI → Sampler**:

- **Context length** — Dropdown from 2K to 1M tokens, plus a Custom option (4,096–1,000,000). This is the total window (input + output).
- **Max tokens** — Slider from 100 to 16,384 (step 100). The maximum tokens the AI will generate per response.

::: warning
The AI needs room for both input and output. About 256 tokens are reserved as a safety margin, so the room left for input is Context length − Max tokens − 256. The AI toolbar shows a warning if that leaves no room.
:::

## Troubleshooting Context Warnings

| Warning | Cause | Fix |
| :--- | :--- | :--- |
| **"Selection is too long"** | Selected text exceeds the available context window | Select less text or increase Context length |
| **"Please adjust Max Tokens..."** | Max tokens is equal to or larger than Context length | Lower Max tokens or raise Context length under **Settings → AI → Sampler** |
| **"AI needs a larger context..."** | Max tokens is within ~256 tokens of Context length | Raise Context length or lower Max tokens |

### How Truncation Works

When the total input exceeds the context window:

- **In Chat (Orion)**: The system prompt (Orion persona) and current question are kept. Context entries from the AI Context panel (pinned sections, then custom context) are included next. Older conversation history is dropped first.
- **In Vega chat**: Catalogs, optional custom context, and the current request stay. Full field and entry bodies are read with tools and counted in the live meter. Raise Context length for large books.
- **In Editor (AI Toolbar)**: The selected text is kept. Context entries are dropped first if space is tight.

Pin fewer sections, trim custom context, or raise **Context length** under **Settings → AI → Sampler** if you hit limits often. See [AI Context Panel](/features/ai-context).

## Next Steps

- [AI Context Panel](/features/ai-context) — sections, custom context, tokens
- [Use the AI assistant](/features/ai-assistant)
- [Vega](/features/ai-agent)
- [AI Creation Studio](/features/ai-creation-studio)
- [Adjust sampler settings](/configuration/sampler-settings)
- [Customize AI operation prompts & model routing](/features/editor#customizing-ai-operation-prompts)

