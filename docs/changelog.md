# Changelog

## 2.0.0 (2026-12-29)

CharacterVault 2.0 is the biggest update yet. You can now chat with your characters right where you write them, keep personas for who you play, and send cards, personas, and lorebooks to and from SillyTavern. The Agent is now Vega, who can work across your whole vault and keeps going when you leave. Settings are rebuilt with search, and there are ten themes. Full notes: [v2.0.0 release notes](/releases/v2.0.0).

### Highlights

- **Chat** — click the **chat bubble** on a character's card, or **Chat** in the editor, for swipes, branches with a tree view, guides, summaries, and SillyTavern-style lorebook support. Chats go in a vault backup only if you tick **Include chats**
- **Personas** — the **Personas** tab holds who you are in chats, with a default for all chats or one locked to a chat
- **Vega** — the Agent, renamed: works in the background, reaches your whole vault, and shows up in the corner. Changes to items you don't have open always wait for review, and only you can confirm a delete
- **SillyTavern Companion** — **Companion** beside the library tabs pairs SillyTavern with your vault and sends characters, personas, and lorebooks both ways, encrypted when they pass through the relay
- **Themes** — four light and six dark under **Settings → Appearance**
- **Settings** — one dialog with a sidebar and search. **AI Config** and **Sampler** are now **AI**, and **Agent Skills** is now **Vega → Skills**
- **A new look** — new library cards, covers, and logo, and a welcome tour you can replay from the **?** in the library header

Details: [Chat](/features/chat) · [Personas](/features/personas) · [Vega](/features/ai-agent) · [SillyTavern Companion](/features/companion) · [What's New](/whats-new)

---

## 1.12.0 (2026-12-16)

CharacterVault 1.12.0 lets you select many characters or lorebooks at once to favorite, tag, export, or delete, filters either library by tags, and gives lorebooks the same library as characters. Lorebook entry options are regrouped with Sticky, Cooldown, and Delay plus bulk edit, and replies show token usage and cost. Full notes: [v1.12.0 release notes](/releases/v1.12.0).

### Highlights

- **Bulk select and tag filters in the vault** — **Select** next to the sort buttons favorites, tags, exports as one ZIP, or deletes many cards at once, and the tag row under the toolbar shows only cards with every picked tag, on **Characters** and **Lorebooks**
- **Lorebooks library works like Characters** — star a book to pin it, sort by **Name**, **Recent**, or **Created**, **Continue**, tags, and paging; favorites survive a full **Backup**
- **Lorebook entry options, timing, and bulk edit** — **Options** groups settings into cards with summaries, **Timing** sets **Sticky**, **Cooldown**, and **Delay**, and **Select** next to the entry search bulk-edits entries with **Apply** and **Discard**
- **Usage and cost on replies** — **Run so far** on the last Agent reply, request costs on OpenRouter and NanoGPT, word-order-free model search sorted by name, and a steadier **NanoGPT Account** card
- **Enable reasoning** off now works on OpenRouter and NanoGPT, and NanoGPT usage loads without the Cloudflare proxy

Details: [Vault Organization](/features/vault-organization#bulk-select) · [Lorebook Editor](/features/lorebook-editor#options) · [AI Agent](/features/ai-agent#run-usage) · [What's New](/whats-new)

---

## 1.11.1 (2026-12-13)

CharacterVault 1.11.1 is a fix release: cards export and import as written, snapshot restores save your draft first so you can undo them, typing survives a reload or closed tab, and vault backups bring lorebooks back with their links, names, tags, and custom context notes. Full notes: [v1.11.1 release notes](/releases/v1.11.1).

### Highlights

- **Cards export and import as written** — exports drop the internal import flag, keep non-Latin letters in file names, and leave a blank **Version** blank; SillyTavern cards import without `none` in **Avatar** or a date in **Version**
- **Restores you can undo** — **Snapshots → Restore** saves your draft as a **Pre-restore save point** first (a **Rollback** in the Lorebook Vault), and restoring a snapshot with no image removes the image
- **No lost typing on reload or close** — card fields, lorebook keys, book names, and linked lorebook syncs save when the tab closes or is hidden
- **Backups restore everything** — **Backup** ZIPs restore empty lorebooks, card links, book names, lorebook tags, and **AI Context → Custom** notes, and entry names and priority survive SillyTavern lorebook files
- The docs show `{{char}}` and `{{user}}` in inline code

Details: [Import & Export](/features/import-export#vault-backup) · [Snapshots & Rollback](/features/snapshots-history#rolling-back) · [What's New](/whats-new)

---

## 1.11.0 (2026-11-28)

CharacterVault 1.11.0 reworks the AI Creation Studio with shorter prompts, a note on Regenerate, and a default perspective and tense, lets the Agent pick place names and share skills as files, and adds favorite characters and a check for common mistakes before export, plus a minimum quantization filter for OpenRouter. Full notes: [v1.11.0 release notes](/releases/v1.11.0).

### Highlights

- **Creation Studio rework** — shorter default prompts, a note button next to **Regenerate**, **Description changed** on fields written for an older description, a starred default perspective and tense, category-grouped concepts, and one chip style across **Tags**
- **Agent place names and skill files** — both Agents call `suggest_places` for towns, regions, rivers, mountains, lakes, and inns, and **Settings → Agent Skills → Import / Export all / Select** moves skills as `.json` or `SKILL.md` files
- **Favorites and export check** — the star on a library card pins it to the top, and exporting lists likely mistakes first (**Settings → Character Workspace → Export**, on by default)
- **OpenRouter minimum quantization** — **Settings → AI Config → Provider** skips hosts below a chosen precision, with **Hide unknown** for hosts that do not report one
- Shorter Agent tool descriptions, so every request sends less context

Details: [AI Creation Studio](/features/ai-creation-studio) · [AI Agent](/features/ai-agent#place-names) · [Import & Export](/features/import-export#check-before-export) · [What's New](/whats-new)

---

## 1.10.0 (2026-11-22)

CharacterVault 1.10.0 adds Find & Replace across a whole character or lorebook, with a grouped preview, a snapshot before every replace, and Undo. The AI Creation Studio shows each field's thinking while it writes and works with endpoints that need no API key, plus fixes for editing, Stop, and Regenerate during generation and for V3 card fields lost on import. Full notes: [v1.10.0 release notes](/releases/v1.10.0).

### Highlights

- **Find & Replace across a character** — **Character header → Find** or **Ctrl+Shift+F** searches every field, greeting, and lorebook entry, groups matches with a struck-through preview, replaces the ticked ones in one step, and offers **Undo** plus a **Find & Replace save point**
- **Find & Replace in lorebooks** — **Lorebooks → open a book → Find** searches the book name, description, and every entry; replacing in the name renames the book
- **Creation Studio thinking and keyless endpoints** — each Studio field shows an open **Thinking** block while it generates, and endpoints with no API key work in the Studio and in **Settings → Prompts → Model for this prompt**
- **Save to Vault** stays hidden while a character is generating
- Fixes for Studio edits, Regenerate, Stop, and Write/Tags switching during generation, and for V3-only card fields dropped on import and export

Details: [Text Editor](/features/editor#find-replace) · [Lorebook Vault](/features/lorebook-vault#find-replace) · [What's New](/whats-new)

---

## 1.9.2 (2026-11-20)

CharacterVault 1.9.2 makes the Creator Notes preview render the way SillyTavern does, with preview controls, a resizable Dock, and CSS tools. The editor keeps your cursor, scroll, and undo when you switch sections, wraps a selection when you type `*` or `"`, and fits phones with the keyboard open. Plus OpenAI and Google Gemini presets, a simpler Sampler, native-only Agent tool calls, and a fix for absurd tokens-per-second readings. Full notes: [v1.9.2 release notes](/releases/v1.9.2).

### Highlights

- **Creator Notes that render like SillyTavern** — **Creator Notes → Preview** has **Match SillyTavern** on by default, plus Width, Background, Replay, and Remote media controls, a resizable **Dock**, an **Insert** menu of starter snippets, color swatches, a CSS **Format** button, and a size readout
- **The editor keeps your place** — switching sections keeps cursor, scroll, and undo, outside changes stay out of **Ctrl+Z**, typing `*` or `"` over a selection wraps it, and **Ctrl+D** selects the next match
- **Phone editing that fits** — no iPhone focus zoom, find bar and AI toolbar rows that fit, and the header, section bar, and field heading hide while the keyboard is open
- OpenAI and Google Gemini presets in **Settings → AI Config → API Base URL**
- The Agent uses native tool calls only; the XML mode and its chip are gone
- **Settings → Sampler** drops Min P, Top K, and Repetition Penalty
- Reply stats show **Cache: hit** or **miss** instead of a percentage
- Fix for absurd tokens-per-second readings on tool-only and short replies

Details: [Creator Notes](/features/creator-notes#match-sillytavern) · [Editor Controls](/features/editor-controls) · [What's New](/whats-new)

---

## 1.9.1 (2026-11-16)

CharacterVault 1.9.1 gives the Agent skills: named instructions it loads when your request matches, with three that ship and your own in a new Agent Skills settings tab. Claude runs in the Agent now hit the provider's prompt cache and the reply tooltip shows the measured hit rate. Settings save automatically, saved presets show up in the Prompts tab model pickers, and the Agent chat shows what the Agent read, searched, and checked and highlights @mentions, plus a fix for settings changes not reaching the lorebook Agent until a reload. Full notes: [v1.9.1 release notes](/releases/v1.9.1).

### Highlights

- **Claude runs hit the prompt cache** — Claude models on OpenRouter are marked cacheable on every Agent request, a run that outgrows its input budget keeps one cut of older turns, and the info button on a reply shows **Cached: N% of M input tokens**
- **Agent skills** — the Agent loads a skill's instructions when your request matches its **when to use** line and shows **Used skill** on its reply; three ship (Greeting Writer, Lorebook Entries, Cut AI Slop), and **Settings → Agent Skills** adds your own, switches them off, and lists the tools a skill can name
- **Autosaved settings** — changes save a moment after you make them, prompt text saves when you click out, and the footer shows **Saving…**, **Saved**, or **Not saved** with the reason
- **Saved presets in model routing** — every endpoint picker on **Settings → Prompts** lists saved presets under **Saved**, and picking one sets its model too
- **What the Agent looked at** — each Agent reply lists what it read, searched, or checked, and a read opens what it read
- @mentions in the Agent chat box are highlighted when they match
- A new docs page explains how to limit an API key leak
- Fix for settings changes not reaching the lorebook Agent until a page reload

Details: [AI Agent](/features/ai-agent#prompt-caching) · [What's New](/whats-new)

---

## 1.9.0 (2026-11-09)

CharacterVault 1.9.0 lets you save an endpoint and model as a named preset and switch between them from the AI Config dropdown, adds Moonshot (Kimi), Z.ai (GLM), Z.ai Coding Plan, and DeepSeek presets, and makes the library quicker to search and sort with clickable tag chips, search shortcuts, and a Created sort, plus bigger Agent batches, Agent recursion flag edits that stick and explain themselves, and fixes for thinking and reasoning models. Full notes: [v1.9.0 release notes](/releases/v1.9.0).

### Highlights

- **Saved presets** — **Settings → AI Config → Save as preset** keeps an endpoint and model under a name in the **Saved** group of the **API Base URL** dropdown; presets on one endpoint share its key
- **New provider presets** — Moonshot (Kimi), Z.ai (GLM), Z.ai Coding Plan, and DeepSeek in **Settings → AI Config → API Base URL**
- **Library search and sort** — click a tag chip on a library card to search by it, clear the search with **×** or **Escape**, press **/** to jump to it, and sort by **Created**
- **Agent recursion flags** — write results and **Review agent edits** show which entry settings changed, and the recursion map and key test show the links a flag blocks and entries that can never activate
- Agent replies can hold 24 tool calls and runs can make 150 lorebook updates
- Fixes for DeepSeek and Kimi thinking models in the Agent, OpenAI reasoning models and **Max Tokens**, OpenRouter errors mid-reply, the Agent spinner, and recursion flags the Agent turns off coming back on

Details: [AI Setup](/configuration/ai-setup#saved-presets) · [What's New](/whats-new)

---

## 1.8.5 (2026-10-14)

CharacterVault 1.8.5 warns before you leave a running Agent and marks runs that leaving cut short, adds an option for the Agent to remember exactly what it wrote earlier in the chat, and has it pick real names that fit the setting, plus em dash matching that leaves hyphens alone and a large round of Agent and chat fixes. Full notes: [v1.8.5 release notes](/releases/v1.8.5).

### Highlights

- **Leave warning for Agent runs** — refreshing or closing the tab during an Agent run or with a review waiting asks first; leave anyway and that run's edits are lost, with the run marked **Interrupted…** and its writes struck through as **Not saved**
- **Remember earlier edits** — **Settings → Character Workspace → Agent edits → Remember earlier edits in the chat** (off by default) shows the Agent exactly what it wrote in earlier runs
- **Real names** — asked for a rename or new NPCs without names, the Agent picks real names that fit the setting from 44 origins, never one already on the card or in its lorebook, and invents names for made-up cultures
- Agent errors show on your message, and an em dash in an Agent search or replace no longer matches hyphens
- Fixes to Agent chat history, Stop, linked lorebooks, small context windows, review edits, greetings, and provider quirks

Details: [AI Agent](/features/ai-agent#leaving-mid-run) · [What's New](/whats-new)

---

## 1.8.4 (2026-10-08)

CharacterVault 1.8.4 lets you pin and rank OpenRouter hosts, keep prompts private or stick to free models with new OpenRouter Options, keep Exacto on for Agent tool calls, and merge a library lorebook into a character's own entries, plus a fix for typing spaces in book names. Full notes: [v1.8.4 release notes](/releases/v1.8.4).

### Highlights

- **OpenRouter host control** — pin a host per model under **Provider** (with **Only use this host**), set **Settings → AI Config → OpenRouter Options → Host priority** (Balanced, Cheapest, Fastest, Quickest start), and see which host answered in a reply's stats
- **OpenRouter privacy and model filters** — **OpenRouter Options → No training on prompts / Zero data retention only / Free models only**, all off by default; with a key, model lists show only models that key can use
- **Exacto for the Agent** — **OpenRouter Options → Always use Exacto for the Agent** keeps `:exacto` on Agent tool calls even with a host priority set
- **Merge a library book** — **Character → Lorebook → Attach** offers **Merge** next to **Replace** when the character has entries: the book's entries go after them and the book is unlinked
- Fix: book names with spaces type normally in the Lorebooks workspace

Details: [AI Setup](/configuration/ai-setup#openrouter-options) · [Lorebook Vault](/features/lorebook-vault#merge-into-existing-entries) · [What's New](/whats-new)

---

## 1.8.3 (2026-10-01)

CharacterVault 1.8.3 adds clickable variable chips to every prompt template, keeps linked lorebooks in sync both ways, and makes Settings ask before throwing away unsaved changes, plus Paste from Clipboard on import and a round of Settings and lorebook fixes. Full notes: [v1.8.3 release notes](/releases/v1.8.3).

### Highlights

- **Prompt variable chips** — **Settings → Prompts** and **Settings → Creation Studio → Generation Prompts** list each prompt's variables as named chips: click to insert at the cursor or find one already used, green when used, red when a required one is missing
- **Two-way lorebook sync** — saved lorebook edits on a linked character (**character → Lorebook → Attach**) update the library book and every other linked character; **Open in vault** takes an **Auto** snapshot first
- **Settings that keep your changes** — closing with unsaved edits asks **Keep editing** or **Discard**, saving waits for settings to load with **Try again** on failure, and backups restore the stored key and font size
- **Paste from Clipboard** on the import page, NanoGPT and Synthetic referral sign-up links next to **API Key**, Ko-fi links
- Fixes to confirm dialogs, prompt model routing, NanoGPT sign-in, custom button labels, the context length field, and attached lorebooks

Details: [AI Creation Studio](/features/ai-creation-studio#generation-prompts) · [Lorebook Vault](/features/lorebook-vault#how-they-stay-in-sync) · [What's New](/whats-new)

---

## 1.8.2 (2026-09-30)

CharacterVault 1.8.2 makes inline AI results easy to retry, time, and reuse, speeds up search, font size, image links, and name macros in the editor, and carries card lorebook options and JPEG or WebP images cleanly to SillyTavern, plus a bigger spellcheck dictionary and a round of editor fixes. Full notes: [v1.8.2 release notes](/releases/v1.8.2).

### Highlights

- **Inline AI results** — **↻ Retry** on the result and error strips, **Reject** reopens Custom with your instruction, model / TTFT / speed pills, a **⚠ Cut off at Max Tokens** warning, **Rewrite** / **Insert** on Custom, and **↑** or the clock button for your last 10 instructions
- **Faster editing** — `Ctrl+H` replace, `F3` / `Ctrl+G` to step matches, a live **aA** font slider with `Ctrl/⌘ + = / - / 0`, `Ctrl+click` to open image links, and **Backspace** to keep a plain `char` / `user` (**Settings → Character Workspace → Name macros**)
- **Clean round-trips to SillyTavern** — card lorebook options (recursion, probability, depth, order, position) import and export where SillyTavern reads them, older cards catch up when opened, and **Export → PNG** converts JPEG or WebP images
- Bigger spellcheck dictionary, Creation Studio asks before discarding an unsaved card, IME-safe **Enter** / **Esc**, refreshed docs
- Fixes to editor highlighting, macro conversion on Enter and paste, empty AI replies, search, and snapshot diffs for AI context pins

Details: [Text Editor](/features/editor) · [Import & Export](/features/import-export) · [What's New](/whats-new)

---

## 1.8.1 (2026-09-29)

CharacterVault 1.8.1 brings snapshot diffs laid out like the Agent review, a one-click Orion / Agent switch with edit-and-resend in Orion, and a Creator Notes preview that can't quietly phone home, plus a large round of fixes to saving, import, export, and the lorebook editor. Full notes: [v1.8.1 release notes](/releases/v1.8.1).

### Highlights

- **Snapshot diffs** — **Snapshots** → pick a revision: one card per change, side by side on wide screens, word highlights, **Restore** per card, one card per greeting and lorebook entry, and no more empty diffs
- **One chat header** — the chat bubble (Orion) and robot (Agent) at the left of the chat header switch modes; the pencil on your last Orion message edits and resends, and **×** cancels
- **Remote content** — the Creator Notes preview loads only https images, fonts, and styles and warns when they come from another site (**Settings → Character Workspace → Warn about remote content in Creator Notes preview**, on by default); images in chat replies are links
- Card tokens in the header, greeting and lorebook entry tokens, drop or paste a card image, **Retry** in Orion, reset one prompt to default, Agent key test
- Fixes to saving, greetings undo, lorebook number fields and SillyTavern export UIDs, and PNG import of `ccv3` and compressed chunks

Details: [Snapshots & History](/features/snapshots-history) · [AI Assistant](/features/ai-assistant) · [Creator Notes](/features/creator-notes) · [What's New](/whats-new)

---

## 1.8.0 (2026-09-27)

CharacterVault 1.8.0 makes the AI Agent easier to steer, follow, and review: edit and resend your last message, @-mention fields and entries, see what each run is doing and what earlier runs changed, and check its edits in a clearer diff. Full notes: [v1.8.0 release notes](/releases/v1.8.0).

### Highlights

- **Steer the Agent** — pencil on your last message to edit and resend (nothing removed until you send), type `@` to mention a field, greeting, or entry, card-aware starter suggestions on an empty chat, and **Continue** after the 32-turn limit
- **Know what it is doing** — the status line names the target (*Updating Description*), each request carries notes on what earlier runs changed and your review choices, and the tab title reads **Agent finished** when a run ends while you are away
- **Clearer review diffs** — with **Settings → Character Workspace → Review agent edits before applying** on: side by side on wide screens, inline on phones, word highlights, and **Show N unchanged lines** folds
- Editor edits made during a run are kept; transient provider errors retry with backoff; long runs trim old tool results to fit **Context Length**

Details: [AI Agent](/features/ai-agent) · [What's New](/whats-new)

---

## 1.7.5 (2026-09-24)

Clearer agent-review greeting diffs and custom tags in Creation Studio gender rules. Full notes: [v1.7.5 release notes](/releases/v1.7.5).

### Highlights

- **Agent review** — new/removed greetings are labeled (empty Original side for a new one), and Greetings-list rewrites show per-greeting blocks with counts and **New** / **Removed** badges; text diffs align by paragraph and line
- **Studio custom tags** — **Feeling Lucky** draws merged built-in + custom pools, and custom tags gray out by gender opposition like built-ins
- Agent rejects empty greeting adds/updates with an error

Details: [AI Agent](/features/ai-agent) · [AI Creation Studio](/features/ai-creation-studio) · [What's New](/whats-new)

---

## 1.7.0 (2026-09-22)

Customizable AI toolbar, roleplay highlight colors, and editor quality-of-life. Full notes: [v1.7.0 release notes](/releases/v1.7.0).

### Highlights

- **Customizable toolbar** — reorder, hide, and re-add built-in buttons in **Settings → Prompts → Toolbar Buttons**; extras collapse into **More**; bulk remove with one confirm; delete/reset ask first
- **Custom buttons** — create your own with label, icon, color, `${text}` prompt template, and per-button model
- **Roleplay colors** — `"dialogue"`, narration, and `*actions*` highlighted on by default; recolor under **Character Workspace → Roleplay colors**; `{{char}}` / `{{user}}` recolorable under **Name macro colors**
- Editor: line highlight only with no selection, search prefilled + `Ctrl+H` replace, font-size slider/shortcuts, `Char`/`USER` macro expansion, split-preview undo retention, placeholders, no touch keyboard pop

Details: [Text Editor](/features/editor) · [What's New](/whats-new)

---

## 1.6.0 (2026-09-10)

Full vault backup and restore, Settings backup, and editor quality-of-life. Full notes: [v1.6.0 release notes](/releases/v1.6.0).

### Highlights

- Vault **Backup** ZIP includes cards, standalone lorebooks, and settings; **Import** a ZIP to restore (cards/books as copies; settings replace on this device)
- **Settings → Backup** exports/imports config as JSON; keys optional; import is a draft until Save
- Editor: header save status, live chars/words/tokens, editable Extensions JSON, `Ctrl+S` / `⌘+S` to flush pending saves
- Greetings duplicate + reorder; lorebook entry duplicate (next available ID); in-app confirms and toasts

Details: [Import & Export](/features/import-export) · [Text Editor](/features/editor) · [What's New](/whats-new)

---

## 1.5.0 (2026-09-05)

AI Creation Studio overhaul and optional Agent review diff. Full notes: [v1.5.0 release notes](/releases/v1.5.0).

### Highlights

- Studio: custom field prompts, First Message / Examples toggles, Dynamic and Kink & Fetish tags, favorites / recents / custom tags, sticky Go Back
- Agent: optional review modal with word-level Original / Agent diff; approve, edit, or deny before writes land
- Settings split into **Creation Studio** and **Character Workspace**; vault header Settings and top pagination

Details: [AI Creation Studio](/features/ai-creation-studio) · [AI Agent](/features/ai-agent) · [What's New](/whats-new)

---

## 1.4.5 (2026-08-28)

Orion and Agent chats persist per character and lorebook. Full notes: [v1.4.5 release notes](/releases/v1.4.5).

### Highlights

- Ask Orion and the Agent keep a thread per character and per standalone lorebook
- New chat confirms, then clears only that panel; leaving keeps the saved transcript
- Load earlier pages older turns; on-screen window stays small, disk cap is 500 per thread
- Closing Ask AI unmounts character chat so a switch cannot leak the previous thread

Details: [AI Assistant](/features/ai-assistant) · [AI Agent](/features/ai-agent) · [What's New](/whats-new)

---

## 1.4.2 (2026-08-27)

Agent write recap and jump-to-target, plus Settings and stream cleanup. Full notes: [v1.4.2 release notes](/releases/v1.4.2).

### Highlights

- Click a successful Agent write line to open that field, greeting, or lorebook entry
- Write turns keep speech (or show **Applied N writes**); **Native** / **XML** chip and English busy labels
- NanoGPT sign-in cancels when the popup or Settings closes; model catalogs are not persisted
- Settings aborts catalog and account fetches on close; Orion/Agent live streams and chat timers cannot outlive the panel

Details: [AI Agent](/features/ai-agent) · [What's New](/whats-new)

---

## 1.4.1 (2026-08-25)

Agent chat polish, a rewritten first-run tutorial, and a staging preview banner. Full notes: [v1.4.1 release notes](/releases/v1.4.1).

### Highlights

- Agent composer stays focused during a run; **Agent writing** lives in the workspace header
- Live Agent speech streams after thinking (XML stripped, buffer capped)
- Retry and regenerate clear per-message error bubbles
- Native `tools` vs XML: a tools 400 is cached per model, the turn retries XML-only, later runs skip native tools
- First-run tutorial covers vault libraries, AI Create, Orion vs Agent, lorebooks, and snapshots
- Production vault header can point people at [staging.charactervault.app](https://staging.charactervault.app)

Details: [AI Agent](/features/ai-agent) · [What's New](/whats-new)

---

## 1.4.0 (2026-08-22)

The Agent: a chat that reads and edits the open character or lorebook through tools. Full notes: [v1.4.0 release notes](/releases/v1.4.0).

### Highlights

- **Agent** in the character workspace and standalone lorebook vault: list, read, add, snippet-edit, update, and delete through tools
- One character-agent session across workspace tabs; writes land when the run finishes (snapshot first)
- Own model on **Settings → Prompts → Agent**; **Settings → Studio → Chat panel** can default Ask AI to Orion or Agent
- Native function calling when the provider supports it (XML fallback otherwise); live prompt token count; TTFT / t/s on replies
- History opens from a metadata index instead of loading every snapshot payload; opened-card snapshot stays last in the list
- Leaner long sessions: chunked token streams, 100-message agent transcript cap, clipped thinking buffers
- **NanoGPT cache routing** — **Cache-capable provider routing** toggle sends `caching: true`, routing to a cache-capable provider (sticky by default; fails if none serves the model)

Details: [AI Agent](/features/ai-agent) · [AI Setup → Prompts](/configuration/ai-setup#prompts-tab) · [Snapshots](/features/snapshots-history)

---

## 1.3.1 (2026-08-20)

Synthetic and OpenRouter get dedicated adapters and live usage cards. Full notes: [v1.3.1 release notes](/releases/v1.3.1).

### Highlights

- **Synthetic** preset: `syn:` aliases first, embedding models filtered, **Synthetic Usage** card (five-hour requests + weekly credits)
- **OpenRouter** adapter: display names, text-only catalog, reasoning efforts, **OpenRouter Usage** card (key spend, optional cap, free-tier `:free` limits)
- API key field is masked without being `type=password`, so Save Settings is less likely to trigger a browser password save
- Synthetic keeps `top_k` and `repetition_penalty` on the OpenAI-compat path

Details: [AI Setup](/configuration/ai-setup) · [Synthetic Usage](/configuration/ai-setup#synthetic-usage) · [OpenRouter Usage](/configuration/ai-setup#openrouter-usage)

---

## 1.3.0 (2026-08-17)

Standalone lorebook vault, richer World Info editing, and recursion map. Full notes: [v1.3.0 release notes](/releases/v1.3.0).

### Highlights

- Home vault **Lorebooks** tab: CRUD, import/export, duplicate, open full workspace
- Shared lorebook editor for character-embedded and vault books (common ST fields + CodeMirror/AI content)
- Content-first layout: **Options** and **Attach** open from the entry header over the editor; list↔detail on mobile
- Link one library book per character; **Open in vault** and vault edits keep linked cards in sync; optional copy onto the card
- **Recursion map** rebuilt as a fullscreen web view (node graph, pan/zoom, hover spotlight) with staged bulk flag edits and per-entry flag toggles in the inspector
- Lorebook snapshots (Opened baseline + manual; no auto)
- Field help tips from SillyTavern World Info docs

Details: [Lorebook Vault](/features/lorebook-vault) · [Lorebook Editor](/features/lorebook-editor) · [Recursion map](/features/lorebook-editor#recursion-map) · [Map guide](/features/recursion-map-guide)

---

## 1.2.1 (2026-08-07)

Editor polish: Markdown image links, name macro colors, and smarter spellcheck. Full notes: [v1.2.1 release notes](/releases/v1.2.1).

### Highlights

- Markdown `![](url)` image syntax is highlighted; optional click-to-open with a leave-app warning
- Toggle under **Settings → Studio → Editor links** (highlight stays on either way)
- `{{char}}` / `{{user}}` name macros get distinct syntax colors
- Spellcheck skips Markdown image constructs and accepts hyphenated compounds when segments are valid

Details: [Editor → Markdown image links](/features/editor#markdown-image-links) · [Spellcheck](/features/editor#spellcheck)

---

## 1.2.0 (2026-08-03)

Custom context, lorebook context controls, and modern sampler defaults. Full notes: [v1.2.0 release notes](/releases/v1.2.0).

### Highlights

- Per-character **Custom context** in the AI Context panel (paste/edit, enable toggle, remove)
- Included in **Orion** and the **AI toolbar** (and lorebook key generation) when enabled
- Vault-local only — not on the card, not in PNG/JSON export or snapshots; copied on duplicate
- Lorebook **Enable All / Disable All** for context moved out of book settings into the entry list toolbar
- New-install defaults: streaming + reasoning on, neutral samplers, 8K context
- Quick presets Creative / Balanced / Factual updated (min-p first, top-k off); presets keep your context length
- Vault cards without art show a single **No image** label

Details: [AI Context → Custom Context](/features/ai-context#custom-context) · [Sampler Settings](/configuration/sampler-settings)

---

## 1.1.0 (2026-07-21)

Orion chat improvements and small polish. Full notes: [v1.1.0 release notes](/releases/v1.1.0).

### Highlights

- Smoother Orion streaming; stop mid-reply keeps partial answers
- Resizable desktop Orion panel; scroll that follows the stream until you scroll up
- Delete a message and trim the rest of the thread
- Snapshot history easier on phones; theme-aware tags and Feeling Lucky vortex
- Privacy notice linked from the app and docs

---

## 1.0.0 (2026-07-17)

First stable release. Full notes: [v1.0.0 release notes](/releases/v1.0.0).

### Highlights in this release

- Full UI refresh (vault, editor, settings, studio) and VS Code Dark+ style dark theme
- AI Context and Orion panels streamlined; context is user-pinned (not auto-bound to the open tab)
- Editor AI ghost preview, payload preview, and per-tool model routing
- NanoGPT sign-in, account overview, expanded reasoning effort, context up to 1M
- Vault backup, bulk import, sort/search, card token estimates
- Mobile full-screen greetings/lorebook and sheet-style model pickers
- Spellcheck, section layout customization, AI Creation Studio, snapshots

### Current Release Notes (detail)

- **Per-prompt model routing** — Settings → Prompts can map each toolbar operation to a specific base URL + model (any configured preset). Unmapped ops use global AI Config. Lorebook AI key generation follows the Custom/instruct mapping. Orion and AI Creation Studio remain on the global model. Clear AI Settings keeps prompt text and mappings.
- **Mobile model/provider sheets** — AI Config and Prompts model pickers use portaled bottom sheets (searchable, Escape-safe, touch-friendly) instead of clipped dropdowns.
- **AI toolbar ghost preview** — Enhance / Rephrase / Custom / polish ops preview in the editor as inline ghost text at the selection instead of a large top result panel. Thinking stays collapsible and collapsed by default; Accept / Reject and stats stay in a compact strip. While a suggestion is open the editor is read-only for typing, IndexedDB saves are held until Accept/Reject/cancel, Accept shows a success toast (green highlight flash removed), and leading/trailing newlines are matched to the original selection to avoid blank-line glitches.
- **NanoGPT Account card** — Balance (USD/Nano), subscription status, and quota bars when available; session cache + rate-limited refresh; skeleton layout avoids settings jump while loading.
- **Reasoning effort** — Expanded levels (`minimal` … `max` / `xhigh`); docs guide under Configuration; request repair remaps unsupported effort values and strips rejected non-standard sampler params with per-model session cache.
- **Context length up to 1M** — Sampler settings include 256K / 512K / 1M presets and a **Custom…** range (4,096–1,000,000 tokens). Values are clamped on save.
- **Large AI context packing** — Lorebook and alternate greetings are sent as separate chunks and fill the available window instead of being dropped when the whole block is too large. Token estimates and request trimming are stricter so big prompts are less likely to exceed the provider limit.
- **Vault backup** — Library **Backup** downloads a ZIP of all characters (PNG with image, JSON without).
- **Bulk import** — Multi-file import and drag-and-drop of PNG/JSON onto the library.
- **Library sort & search** — Sort by name or recent; search matches name and tags.
- **Card token estimates** — Active / total token estimates on each vault card (hover for exact counts).
- **Quick library export** — Export a single card as PNG or JSON from card actions without opening the editor.
- **API key field** — More stable field naming so browser password managers are less likely to hijack the AI key input.
- **In-editor spellcheck** — A Hunspell-backed spellchecker (English dictionary) runs inside the shared editor. Misspelled words are underlined with a wavy-red decoration; hover one to see a quick-fix tooltip with suggestions plus **Ignore word** and **Add to dictionary**. Code fences, `{{macro}}` placeholders, numbers, and ALL-CAPS acronyms are skipped automatically. Creator Notes (HTML) and Extensions (JSON) are language-aware: HTML tag structure and JSON property keys are skipped so technical content doesn't pollute the underline. Your ignored words and personal dictionary persist across all cards. Toggle the feature in **Settings → Studio → Spellcheck**. The dictionary is cached in IndexedDB after first load, so it works offline.
- **NanoGPT PKCE sign-in** — Sign in to NanoGPT directly from Settings → AI Config with a new **Sign in with NanoGPT** button. The OAuth flow uses PKCE (no client secret, no password leaves NanoGPT), and your available models are automatically fetched and loaded into the model picker as soon as sign-in completes. Popup blockers must be allowed. Works on Chrome for Android; other mobile browsers may not relay the auth code back — paste an API key manually if sign-in doesn't complete on your phone.
- Added a **Sections** tab in Settings — hide, reorder, and reset your section tabs to match your workflow.
- Improved the AI Settings tabs so they are easier to read and no longer overlap.
- Reduced unwanted browser password prompts when entering AI settings.
- Improved the character history view for screen readers.
- Added simple editing for character names and creator names.
- Added a cleaner tag editor where you can add, paste, and remove tags quickly.
- Improved tag choices in AI Creation Studio so related tags work together more reliably.

### Latest Commits (Newest to Oldest)

- `6b077a7` - feat(settings): Prompts tab per-operation model routing UI
- `f8574b2` - feat(settings): mobile-friendly model and provider picker sheets
- `fae7f3e` - feat(ai): apply prompt model map to toolbar and lorebook requests
- `0268062` - feat(settings): persist and load per-prompt model routing map
- `f2e405d` - feat(ai): add per-prompt model binding types and config resolver
- `81ebf71` - Merge branch 'feat/ai-request-param-repair'
- `62c142a` - feat(ai): remaps rejected request params and expands reasoning effort
- `7aedd8d` - docs: document AI toolbar ghost preview in editor, FAQ, and release notes
- `ef2709c` - feat(editor): in-editor AI ghost preview for toolbar edits
- `cd8b170` - feat(settings): show NanoGPT balance and subscription usage at a glance
- `c0f175c` - refactor(settings): persist NanoGPT account cache across unmount
- `879cf12` - fix(settings): use current subscription-only flag when fetching models
- `58bd001` - feat(editor): improve AI accept feedback, shortcuts, and selection lock
- `944142b` - fix(editor): abort in-flight AI on unmount and ignore stale results
- `65a9c8d` - feat(ai): raise context to 1M and fix large-lorebook budgeting
- `663a513` - feat(vault): backup, bulk import, sort/search, and token estimates
- `969dfbf` - update ignore
- `995c932` - refactor(settings): use useId for AI API key field name
- `3238cf4` - refactor(settings): split panel into modular tabs and registry
- `00c188d` - feat(auth): auto-fetch models after NanoGPT OAuth sign-in
- `f019115` - style(ui): update NanoGPT sign-in success toast message
- `55c0ec7` - feat(auth): add NanoGPT OAuth sign-in flow
- `974ff11` - refactor(ai): enhance copy button timeout handling and variable scoping
- `461ace4` - feat(mobile): enable copy button visibility on mobile devices
- `43bb8ce` - feat(ui): add stats tooltip and mobile copy button visibility
- `4379702` - feat(ai): implement response performance metrics
- `2789636` - feat(character): adjust sampler parameter ranges
- `8952b08` - perf(character): optimize model caching and provider selection
- `456ded4` - feat(eslint): add 'docs' to global ignores in ESLint configuration
- `a33ff1d` - feat(character): add caching for AI models in settings panel
- `52de543` - feat(character): implement imported character flag for conditional snapshot creation
- `cce7d44` - feat(ui): add create new button and improve create form layout for mobile
- `281be66` - fix(editor): integrate toolbar search with CodeMirror panel lifecycle to stop selection scroll oscillation
- `324ce81` - feat(editor): enhance search navigation with auto-scroll and panel positioning
- `9a014e0` - fix(ai): resolve context at call time to prevent stale system prompt
- `1992244` - feat(editor): add custom tab handling and indentation settings in useAIEditor
- `9722bba` - feat(editor): add lorebook import and export functionality
- `640e573` - refactor(lorebook): filter out empty character books during export
- `9d0d662` - refactor(history): prevent content flash during modal entrance with delayed visibility
- `d4f9696` - feat(components): enhance input handling and loading animations
- `9fc0bd7` - refactor(db): implement content-addressed storage for character images
- `aa4cc58` - feat(ai): enable multi-line input in AI chat and toolbar panels
- `24a629d` - refactor(lorebook): swap name and comment fields in entry editor to match SillyTavern convention
- `f4618c6` - refactor(lorebook): extract case_sensitive extension handling to variable
- `7851a6f` - fix(lorebook): Lorebook Export/Import Compatibility Fix
