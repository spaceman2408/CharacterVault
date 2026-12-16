# AI Setup

Character Vault's AI features (Orion, the Agent, the AI toolbar, and AI Creation Studio) require an AI provider endpoint. This guide covers every option in the settings panel.

## Quick start

1. Click the gear (**Settings**) in the library header or the character workspace header.
2. On **AI Config**, pick a preset or **Custom URL**. Nano-GPT is selected by default.
3. Paste your API key (leave it blank for a local server or any endpoint that doesn't need one).
4. Click **Fetch models** and pick a model. The model can't be typed in on this tab; if Fetch models fails, fix the URL, key, or [CORS](#local-backends) first.
5. Close the panel. Settings save automatically as you change them.

Orion and the Agent won't run until a model is set.

## Local backends (LM Studio, KoboldCpp, Ollama) {#local-backends}

CharacterVault calls your AI server directly from the browser, so a local server must allow browser requests (CORS).

- Use the server's OpenAI-compatible base URL ending in `/v1`, for example LM Studio `http://127.0.0.1:1234/v1`, KoboldCpp `http://localhost:5001/v1`, or Ollama `http://localhost:11434/v1`.
- Enable CORS on the server: the **Enable CORS** server setting in LM Studio, or the `OLLAMA_ORIGINS` environment variable for Ollama.
- Leave **API Key** blank, then click **Fetch models** yourself (models are only fetched automatically for presets with a saved key).
- **Failed to fetch** or **Network error** usually means the server isn't running or CORS is blocking the browser.
- The hosted app is served over https. `localhost` / `127.0.0.1` work, but a plain-http LAN address (another machine on your network) is usually blocked by the browser.

## Opening Settings

1. Click the gear (**Settings**) in the library header, or **Settings** in the character workspace header (icon only on small screens; on phones in the library it is under **More**).
3. The settings modal opens with eight tabs: **AI Config**, **Sampler**, **Prompts**, **Character Workspace**, **Agent Skills**, **Creation Studio**, **Sections**, and **Backup**.
4. Changes save automatically, a moment after you make them. Prompt text saves when you click out of the box. The footer shows **Saving…**, **Saved**, or **Not saved** with the reason, for example a prompt missing `${text}`.

Close the panel with **Close** or `Escape`. Anything still waiting is saved first. A change that can't be saved (the footer says why) is dropped when you close. If settings fail to load, saving stays off and **Try again** reloads them, so nothing is overwritten.

To undo a change, change it back. In a prompt box, `Ctrl+Z` / `⌘+Z` also undoes **Reset to default** and inserted variables while you are still on that tab.

## AI Config Tab

### Security Notice

At the top of the AI Config tab, a security banner reminds you that your API key is stored locally in your browser. Click **Clear AI Settings** to reset all AI configuration to defaults — your characters are not affected. A confirmation step prevents accidental clears. The clear happens immediately and removes saved keys for **every** provider, not just the current one, along with remembered models, the NanoGPT and OpenRouter options, and the streaming/reasoning toggles. [Saved presets](#saved-presets) stay in the dropdown, but without their keys. Prompt templates, **per-prompt model mappings**, and the **Agent** model mapping on the Prompts tab are kept (they do not store secrets).

### API Base URL

Choose a provider preset from the dropdown, or select **Custom URL** to type in any OpenAI-compatible endpoint:

| Preset | Base URL | When to Use |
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

Nano-GPT is selected by default. When you switch presets, the text field below updates. Each base URL keeps its own saved key and model, so you can switch between providers without re-entering them.

#### Saved presets {#saved-presets}

A saved preset remembers an endpoint and the model you picked, under a name of your choice. Use them to keep a custom endpoint in the dropdown, or to switch between favorite models on one provider, such as Kimi, GLM and DeepSeek on OpenRouter.

1. Pick a preset or **Custom URL** and enter the URL.
2. Pick a model.
3. Click **Save as preset** under the URL field. The name starts as the provider and model, like `OpenRouter · kimi-k3`. Press **Enter** or **Save preset**.

It appears under **Saved** in the dropdown. Picking it switches to that endpoint and model. Presets on the same endpoint share its key, so you enter an OpenRouter key once for all your OpenRouter presets. A custom endpoint saved before you pick a model uses whichever model you last chose for it. If you change the model while a saved preset is selected, the dropdown goes back to the plain provider (or **Custom URL**), and **Save as preset** saves the new pair.

Saved presets also appear under **Saved** in the endpoint lists on the Prompts tab, for toolbar prompts and the Agent. Picking one there sets both its endpoint and its model. See [Per-prompt model routing](#per-prompt-model-routing).

To remove one, pick it and click **Remove preset**, then confirm. Only the preset goes away: the URL, key and model stay as they are.

Next to **Get your key**, the Nano-GPT and Synthetic presets also show **New? Sign up (referral)**. That's a referral link: signing up through it supports CharacterVault, and you get a perk too. On NanoGPT you get 5% off usage. On Synthetic you get $10 in subscription credit when you subscribe (it doesn't stack with other offers). Use the provider's plain site if you prefer.

The helper text below the URL field changes based on the selected preset. For custom URLs, it reads: "Pick a preset above or enter a custom OpenAI-compatible endpoint."

### API Key

Enter your API key in the masked field. It looks like a password, but it is a normal text field so browsers do not treat the settings panel as a login form. The key is saved per base URL — if you switch providers and come back, your key is restored.

Some presets include a link to the provider's key management page — click **Get your key ↗** next to the API Key label.

::: warning
Your API key is stored locally in your browser's storage. It could be accessed by malicious browser extensions or if someone gains physical access to your unlocked computer.
:::

### Sign in with NanoGPT (PKCE)

When the **Nano-GPT** preset is selected, a **Sign in with NanoGPT** button appears below the API Key field (after an "or" divider). Instead of pasting an API key, you can sign in with your NanoGPT account — CharacterVault walks you through a secure OAuth flow using PKCE (Proof Key for Code Exchange), no client secret stored anywhere, no password ever seen by this app.

**How it works**

1. Click **Sign in with NanoGPT**. A new browser window/tab opens to NanoGPT's authorization page.
2. Approve the request on NanoGPT's site.
3. NanoGPT redirects back to a small relay page that returns the authorization code to CharacterVault.
4. CharacterVault exchanges the code (plus the one-time PKCE verifier) for an API key and drops it into the API Key field for you.
5. Your available models are **automatically fetched** — the model dropdown is populated as soon as sign-in completes, so you can pick a model and start chatting immediately.

The success toast confirms the result, e.g. **"Signed in. Fetched 47 models."**

::: warning Browser popups must be allowed
The sign-in flow opens a new window or tab. If your browser blocks popups for this site, the button will appear to do nothing. Allow popups for `vault.charactervault.app` (or your hosted origin) and try again. If you previously dismissed the permission, click the popup-blocker icon in the address bar to allow them for this site.

::: warning Mobile browser support
PKCE sign-in works best on desktop browsers. Mobile support depends on the browser:

- **Chrome on Android** — Works. The sign-in opens in a new tab and returns successfully.
- **Other mobile browsers** — May work, may not. Some mobile browsers handle popup/tab handoff differently and can fail to relay the authorization code back to the app. If sign-in doesn't complete on your phone, paste an API key manually instead.

If you're on mobile and the button doesn't progress past "Signing in...", open the page in Chrome or paste your API key directly into the API Key field.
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

This is your **global default** model, used by Orion chat, AI Creation Studio, the Agent when its mapping is Default, and any toolbar prompt still set to **Default** on the [Prompts tab](#prompts-tab).

On **Synthetic**, `syn:` aliases (Large text, Small text, and vision variants) are listed first; embedding-only models are omitted. On **OpenRouter**, the picker uses display names and drops non-text models. Both adapters seed reasoning-effort allowlists when the catalog reports them.

With an OpenRouter API key, the list only shows models that key can use. Models blocked by your OpenRouter guardrails, ignored providers, or privacy settings are left out. Without a key you get the full public list. [OpenRouter Options](#openrouter-options) can narrow it further to free or zero-data-retention models.

### Provider (NanoGPT and OpenRouter)

Some models support **provider selection** — choosing which backend (host) serves the request. When available, a **Provider** control appears below the model selector. It uses the same sheet pattern as the model picker. Each provider shows its per-1k-token pricing for input and output.

- **Platform default** — Let NanoGPT or OpenRouter pick the host.
- **Specific provider** — Pick a named provider to control cost, latency, or quality.

Provider preferences are saved per model — switching models remembers your choice.

#### On OpenRouter

The list comes from the model's endpoints, so one host can appear more than once. The tag next to its name tells them apart: a quantization (`fp8`, `bf16`), a region (`us-central1`), or a tier (`turbo`). A pinned host is tried first.

- **Only use this host** appears once a host is pinned. Off (default), OpenRouter falls back to another host when the pinned one is down or busy. On, the request fails instead.
- The list shows every host, including ones your OpenRouter account, key, or the [privacy options](#openrouter-options) block. A blocked host is skipped, or the request fails when **Only use this host** is on.
- Hosts that [Minimum quantization](#minimum-quantization) rules out are greyed out at the bottom of the list, marked **Below 8-bit** (or whichever floor you picked) or **Unknown quant**.
- Agent requests that call tools also skip hosts without tool support, whatever you pinned.
- To see which host actually answered, open a reply's stats info. **Provider** shows the host OpenRouter reports.

#### Minimum quantization {#minimum-quantization}

Below **Provider**, OpenRouter shows **Minimum quantization** and a **Hide unknown** switch. Lower-precision hosts are cheaper but can write worse output; these skip them.

| Option | Default | What it does |
| :--- | :--- | :--- |
| **Minimum quantization** | Any | Skips hosts below the chosen precision. Each level counts every quant of that size: **4-bit** (fp4, int4, nvfp4, mxfp4), **6-bit** (fp6), **8-bit** (fp8, int8, mxfp8), **16-bit** (bf16, fp16), and **32-bit** (fp32). Hosts that don't report a quantization still count. |
| **Hide unknown** | Off | Also skips hosts that don't report a quantization. Works with **Any** too. |

Both apply to every request, including models with a pinned host: a pinned host below the floor is skipped, or the request fails when **Only use this host** is on. If no host is left, the error says **Minimum quantization** or **Hide unknown** is on.

::: tip Native int4 models
Some models, such as Kimi K2.5, are trained to run at int4, so their int4 hosts are full quality. An **8-bit** floor skips those hosts. Use **4-bit** for these models.
:::

### NanoGPT Account overview

When the Nano-GPT preset is selected, a **NanoGPT Account** card shows:

- **Balance** (USD / Nano) from NanoGPT’s check-balance API  
- **Subscription status** (active / grace / not active) and weekly input-token quota when available  

**Usage ↗** in the card header opens your NanoGPT usage page. The card keeps its size while it loads, so the settings below do not jump. **Sign in with NanoGPT** asks to read your balance and usage so the card can load both.

Refresh is rate-limited (about 30 seconds). Closing and reopening Settings within about a minute reuses the last result so the APIs are not hit again.

### Synthetic Usage

When the **Synthetic** preset is selected, a **Synthetic Usage** card shows live subscription limits from Synthetic’s `/v2/quotas` API:

- **Five-hour requests** — rolling request count, remaining, and next tick
- **Weekly credits** — remaining credit amount and next regeneration time when Synthetic reports them

Refresh is rate-limited (about 30 seconds). Closing and reopening Settings within about a minute reuses the last result. Cheaper models spend a fraction of one request. The card stays a stable size while loading so the rest of the settings panel doesn’t jump.

Paste a Synthetic API key to load usage. Billing details live on [synthetic.new/billing](https://synthetic.new/billing).

### OpenRouter Usage

When the **OpenRouter** preset is selected, an **OpenRouter Usage** card reads `GET /api/v1/key` for the current inference key:

- **Spend** — today, this week, this month, and all time (USD)
- **Key spending limit** — used / remaining and whether the cap resets, when the key has one
- **Free-tier notice** — if OpenRouter reports a free-tier key, models ending in `:free` are limited to 20 requests per minute and 50 per day until you buy credits
- **Expiry** — shown when the key has an expiration date

Refresh is rate-limited (about 30 seconds). Closing and reopening Settings within about a minute reuses the last result. Spend is this **API key’s** OpenRouter credit usage — a normal inference key does not return account balance. Manage credits at [openrouter.ai/settings/credits](https://openrouter.ai/settings/credits).

### OpenRouter Options {#openrouter-options}

When the base URL is OpenRouter, an **OpenRouter Options** card appears. Your account's privacy settings, ignored providers, and guardrails on openrouter.ai still apply on top of these.

| Option | Default | What it does |
| :--- | :--- | :--- |
| **Host priority** | Balanced | Which hosts OpenRouter tries first: **Balanced** (spread by price and uptime), **Cheapest**, **Fastest** (most tokens per second), or **Quickest start** (lowest time to first token). A model with a pinned host uses the pin instead. |
| **Always use Exacto for the Agent** | Off | Keeps quality-first host order for Agent tool calls even when a host priority is set. See [Exacto and the Agent](#exacto-and-the-agent). |
| **No training on prompts** | Off | Skips hosts that may store and train on your prompts. Some allowed hosts still keep prompts for a short time, for example to check for abuse. |
| **Zero data retention only** | Off | Only uses hosts that never store your prompts. Model lists hide models with no such host. |
| **Free models only** | Off | Shows only $0 models in OpenRouter model lists. Requests are unchanged. Free models have a daily request limit on your account. |

The privacy options apply to every request, including models with a pinned host. A pinned host that doesn't meet them is skipped, or the request fails when **Only use this host** is on. If no host qualifies, OpenRouter's error links to its own privacy settings, and CharacterVault adds which of these options is on.

**Free models only** and **Zero data retention only** filter the model picker on AI Config and the model pickers on the [Prompts tab](#prompts-tab), including the Agent. A model you already picked stays selected even when a filter hides it.

#### Exacto and the Agent {#exacto-and-the-agent}

OpenRouter's **Auto Exacto** runs by default on every request that includes tools, which here means the [Agent](/features/ai-agent). It puts the hosts with the most reliable tool calls first. Any host priority other than **Balanced** turns it off.

**Always use Exacto for the Agent** keeps it for the Agent anyway. Agent requests that call tools use the model's `:exacto` variant and leave out the host priority, while Orion and the AI toolbar still follow it. A pinned host still comes first, and model IDs that already have a variant (such as `:free`) are left as they are.

::: tip Prompt caching
Agent runs for Claude models on OpenRouter are marked cacheable, so the provider can read the prompt back from its cache. Exacto can switch hosts partway through an Agent run, which loses prompt-cache hits. If cache hits matter more to you, leave this off and set **Host priority** to **Cheapest**, or pin a host, so the Agent stays on one host. See [AI Agent → Prompt caching](/features/ai-agent#prompt-caching).
:::

### NanoGPT Options

When the NanoGPT preset is selected, three additional toggles appear:

- **Subscription models only** — When on, clicking **Fetch** only returns models included in your NanoGPT subscription. When off, paid models are also listed.
- **Pay-as-you-go billing** — Force pay-as-you-go pricing even with an active subscription. This is required for provider selection on subscription-covered models: with **Subscription models only** on and this off, the **Provider** picker is grayed out and your subscription picks the provider.
- **Cache-capable provider routing** — Route each request to a provider that supports prompt caching for lower cost and latency. When on, CharacterVault sends `caching: true` on chat completions, and NanoGPT sticks to a matching cache-capable provider across follow-up requests by default. This is capability-based routing: if no cache-capable provider is available for a model, the request **fails** rather than silently falling back — so leave it off for models you aren't sure about. It works alongside a selected provider; an explicit **Provider** choice (if set) still sends `X-Provider`.

### Advanced Options

Three toggle switches control streaming and reasoning:

| Option | Default | What It Does |
| :--- | :--- | :--- |
| **Enable streaming** | On | AI responses appear in real-time as they're generated. When off, the full response appears at once after completion. |
| **Enable reasoning** | On | Requests thinking/reasoning from models that support it (DeepSeek, Qwen/QwQ, OpenAI o-series, OpenRouter reasoning models). Turning it off asks OpenRouter and NanoGPT models to skip reasoning. Models that always think fall back to their lowest effort. On other providers it only stops CharacterVault from asking, so models that think by default still think. |
| **Show reasoning** | On | When reasoning is enabled, the AI's thinking process is shown in a collapsible section before the response. |

Some proprietary models (such as the OpenAI o-series) reason but never return their thinking text. Settings shows a note under the model when you pick one.

When reasoning is enabled, a **Reasoning Effort** dropdown appears (Minimal through Max / Extra high). Which levels a model accepts depends on the provider: GPT-style models often use Minimal–High (and Extra high), while many SOTA thinking models (DeepSeek V4, GLM-5.x, Kimi, etc.) mainly use High and Max.

Full guide: [Reasoning Effort](/configuration/reasoning-effort).

## Sampler Tab

See [Sampler Settings](/configuration/sampler-settings) for a full explanation of every parameter.

The Sampler tab includes:

- **Quick Presets** — One-click **Creative**, **Balanced**, or **Factual** presets.
- **Primary Samplers** — Temperature and Top P sliders.
- **Output & Context** — Max Tokens slider and Context Length dropdown.

## Prompts Tab

The Prompts tab lets you pick a **model for the Agent**, edit the **user prompt templates** used by each AI toolbar operation, and optionally **route each operation to a different endpoint and model**.

### Agent model

The **Agent** card at the top of the tab uses the same endpoint and model picker as a toolbar op:

- **Default (AI Config)** keeps the global model.
- Or choose a preset (or custom URL) you already saved a key for, then pick or type a model ID.
- Or pick one of your [saved presets](#saved-presets) under **Saved**, which sets the model too.

Character Agent and lorebook Agent share this mapping. Sampler, streaming, and reasoning stay global. See [AI Agent](/features/ai-agent#model-for-agent).

Prompts below that are divided into three groups:

- **Toolbar Buttons** — Reorder, hide, and re-add toolbar buttons, or create custom buttons with their own label, icon, color, prompt, and model mapping. See [Text Editor → AI Toolbar](/features/editor#ai-toolbar).
- **Primary Operations** — Enhance, Rephrase, Custom. Each prompt is in a collapsible section. Click to expand and edit in a text area.
- **Polish Operations** — Shorten, Lengthen, Vivid, Emotion, Fix. Same collapsible layout.

### Prompt text

Every prompt must contain `${text}` — this is where your selected text gets inserted. The Custom (Instruct) prompt also requires `${instruction}` for your typed instruction. Custom buttons you create need `${text}` in their template as well. You don't have to type these: the chips under each prompt (**Selected text**, **Your instruction**) insert the placeholder at the cursor, or select it if the prompt already has it. A chip turns red when a required placeholder is missing.

### Per-prompt model routing

Under each expanded prompt, **Model for this prompt** controls which API endpoint and model run that operation:

| Control | What it does |
| :--- | :--- |
| **Endpoint** | **Default (AI Config)** uses your global base URL + model. Or pick Nano-GPT, Synthetic, OpenRouter, Minimax, LM Studio / localhost, or a custom URL you already configured. Your [saved presets](#saved-presets) are listed by name under **Saved**; picking one sets its model as well. |
| **Model** | When not on Default: open the same style of model sheet as AI Config, **Fetch models** for that endpoint, or type a model ID manually. |

**Examples**

- Map **Fix** to a fast NanoGPT model for cheap grammar passes.
- Map **Rephrase** to OpenRouter’s DeepSeek (or another host) while Enhance stays on your global model.
- Leave most ops on Default and only override the ones that need a specialist model.

**Requirements**

- API keys are still managed on the **AI Config** tab (including per–base URL memory). The Prompts tab only **selects** among endpoints you've set up there. An endpoint with no key still fetches models; if it does need a key, you get its own error.
- A mapped prompt must have both an endpoint and a non-empty model ID. Until it does, settings don't save and the footer names the prompt.
- Collapsed prompt headers show `→ {modelId}` when a mapping is set.

**What uses which model**

| Surface | Uses |
| :--- | :--- |
| **Agent** (character or lorebook chat) | Prompts tab **Agent** mapping, or global default |
| AI toolbar ops (Enhance, Fix, and the rest) | Per-prompt map, or global default |
| Lorebook **AI key generation** (✨) | The **Custom / instruct** mapping if set, otherwise global |
| **Orion** chat | Always global AI Config |
| **AI Creation Studio** | Always global AI Config |

Sampler, streaming, and reasoning settings remain global (Sampler / AI Config tabs).

**Clear AI Settings** removes keys and the global model, but keeps your prompt **text** and **model mappings** (you will need keys again before a mapped endpoint works).

For full details on placeholders and the toolbar, see [Customizing AI Operation Prompts](/features/editor#customizing-ai-operation-prompts).

## Character Workspace Tab

Workspace UI preferences (this used to share a **Studio** tab with Creation Studio).

- **Chat panel:** default Ask AI chat when you open a character or lorebook: **Orion** (talks, does not write the card) or **Agent** (writes the open card or book). You can still switch in the chat header. See [AI Agent](/features/ai-agent).
- **Agent edits:** **Review agent edits before applying** stages Agent writes into a diff modal instead of applying them when the run finishes. See [AI Agent → Review edits](/features/ai-agent#review-edits). **Remember earlier edits in the chat** (off by default) shows the Agent exactly what it wrote in earlier runs. See [AI Agent → Remember earlier edits](/features/ai-agent#remember-earlier-edits).
- **Creator Notes:** **Warn about remote content in Creator Notes preview** (on by default) says when the notes load images, fonts, or styles from another site. See [Creator Notes → Sandboxed Rendering](/features/creator-notes#sandboxed-rendering).
- **Export:** **Check cards before export** (on by default) lists likely mistakes before a card downloads. See [Import & Export → Check before export](/features/import-export#check-before-export).
- **Editor links** and **Spellcheck:** covered under [Editor](/features/editor).

## Agent Skills Tab

Instructions the [Agent](/features/ai-agent) loads for a kind of task, such as writing greetings. Turn skills on or off, edit the three that come with the app, add your own, or move them as files with **Import**, **Export all**, and **Select**. **Agent tools glossary** at the bottom lists every tool the Agent can call; click a name to copy it into a skill. See [AI Agent → Skills](/features/ai-agent#skills).

## Creation Studio Tab

Preferences for [AI Creation Studio](/features/ai-creation-studio):

- **Generation Fields:** Name and Description always run. Toggle **First Message** and **Examples** independently.
- **Tag Browser:** hide NSFW (Kink & Fetish) and hide individual tag categories.
- **Generation Prompts:** editable templates per field, with `${concept}` / `${name}` / `${description}` required where listed. Click a chip under a prompt to insert its variable at the cursor. **Reset to defaults** restores stock prompts.
- **Lucky vortex:** the **I'm Feeling Lucky** animation. Toggle it off if the visual effect gets distracting or slows down your device.

## Sections Tab

The Sections tab lets you customize the editor's section tab strip. Hide tabs you don't use, reorder the rest, and reset to defaults at any time. See [Section Tab Layout](/configuration/section-layout) for the full guide.

## Backup Tab {#backup-tab}

Export or import **settings only** (no character cards or lorebooks). For a ZIP of the whole vault, use the library header **Backup** instead. See [Import & Export → Vault backup](/features/import-export#vault-backup).

### Export settings

Downloads AI config, sampler, prompts (including per-prompt and Agent model mappings), Agent skills, studio preferences and favorite tags, workspace UI, and section layout as a JSON file.

- Export uses your **saved** settings, so a change the footer shows as **Not saved** is left out.
- **Include API keys** is off by default. Turn it on only to move your own setup between browsers. That file contains live keys.

### Import settings

Choosing a backup file asks **Restore settings from backup?** first. **Restore** replaces your current settings and can't be undone, so export your own backup first if you might want them back. **Cancel** changes nothing.

- A backup **without** keys keeps the API keys already on this device.

## Missing /v1 Detection

If a request fails with a network or server error and the base URL doesn't end in `/v1`, the error message suggests adding `/v1` to the URL. This catches a common configuration mistake with OpenAI-compatible endpoints.

## Context Length & Max Tokens

These are set on the **Sampler** tab:

- **Context Length** — Dropdown from 2K to 1M tokens, plus a Custom option (4,096–1,000,000). This is the total window (input + output).
- **Max Tokens** — Slider from 100 to 8,100 (step 100). The maximum tokens the AI will generate per response.

::: warning
The AI needs room for both input and output. About 256 tokens are reserved as a safety margin, so the room left for input is Context Length − Max Tokens − 256. The AI toolbar shows a warning if that leaves no room.
:::

## Troubleshooting Context Warnings

| Warning | Cause | Fix |
| :--- | :--- | :--- |
| **"Selection is too long"** | Selected text exceeds the available context window | Select less text or increase Context Length |
| **"Please adjust Max Tokens..."** | Max Tokens is equal to or larger than Context Length | Lower Max Tokens or raise Context Length on the Sampler tab |
| **"AI needs a larger context..."** | Max Tokens is within ~256 tokens of Context Length | Raise Context Length or lower Max Tokens |

### How Truncation Works

When the total input exceeds the context window:

- **In Chat (Orion)**: The system prompt (Orion persona) and current question are kept. Context entries from the AI Context panel (pinned sections, then custom context) are included next. Older conversation history is dropped first.
- **In Agent chat**: Catalogs, optional custom context, and the current request stay. Full field and entry bodies are read with tools and counted in the live meter. Raise Context Length for large books.
- **In Editor (AI Toolbar)**: The selected text is kept. Context entries are dropped first if space is tight.

Pin fewer sections, trim custom context, or raise **Context Length** on the Sampler tab if you hit limits often. See [AI Context Panel](/features/ai-context).

## Next Steps

- [AI Context Panel](/features/ai-context) — sections, custom context, tokens
- [Use the AI assistant](/features/ai-assistant)
- [AI Agent](/features/ai-agent)
- [AI Creation Studio](/features/ai-creation-studio)
- [Adjust sampler settings](/configuration/sampler-settings)
- [Customize AI operation prompts & model routing](/features/editor#customizing-ai-operation-prompts)

