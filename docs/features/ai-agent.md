# Vega

**Vega** is CharacterVault's AI agent: a chat that **writes** the open character, lorebook, or persona. You ask for a fill, a rewrite, or a cut, and it makes the edits itself. It keeps working [when you leave](#leaving-mid-run), and it can [reach the rest of your vault](#rest-of-vault). Orion only chats: it never changes the card, so copy its text into a field yourself if you want it.

::: tip
Vega needs an AI provider, same as Orion. See [AI Setup](/configuration/ai-setup).

It can use the **global** model from **Settings → AI**, or its own mapping on **Settings → Vega → Model**. Toolbars and Orion are separate.
:::

::: warning It writes for real
When a run finishes, changes land in this card or book — unless [review](#review-edits) is on, in which case they wait for you. A pulsing **Vega writing** label in the workspace header is the cue. Use [Snapshots](/features/snapshots-history) if you need to roll back. A persona is never saved for you: you review the changes, then save it in the editor.
:::

## Orion vs Vega {#orion-vs-agent}

| | **Orion** | **Vega** |
| :--- | :--- | :--- |
| **Job** | Brainstorm, Q&A, drafts in chat | Fill and revise the open card, book, or persona, and reach the rest of your vault |
| **Writes the card?** | No | Yes, when the run finishes (or after you apply a [review](#review-edits)) |
| **Context** | Sections you pin, plus optional custom notes | Field and entry catalogs, plus optional custom notes. It reads bodies with tools. |
| **Model** | Always **Settings → AI** | **Settings → Vega → Model**, or the AI page's model if you leave Default |
| **Where** | Character workspace and lorebook vault workspace | Same two workspaces, from the robot icon in the chat header, and the persona editor |

You can switch back to Orion at any time with the chat bubble icon next to it. The two chats do not share a thread. Each one is saved on that character or lorebook and comes back when you reopen Ask AI.

To open Vega by default, set **Settings → Editor → Chat panel → Default chat** to **Vega**, and close Settings. That applies the next time you open a character or lorebook. The header switch still works for the current session.

## Quick start

1. Open a card.
2. Open **Ask AI** and click the robot icon.
3. Type a request, for example *Write a description from my custom context*.

Changes land when the run finishes. Open **Snapshots** to undo, or turn on [review](#review-edits) to approve edits first.

## Opening Vega {#opening-the-agent}

### On a character

1. Open the character in the workspace.
2. Open the **Ask AI** panel (right side; header toggle).
3. At the left of the chat header, click the robot icon (**Vega**). The chat bubble next to it (**Orion**) switches back. Skip this if Vega is already your default.
4. Type what you want written. **Enter** sends; **Shift+Enter** adds a line.

The left **AI Context** panel still has [custom context](/features/ai-context#custom-context). Section pins hide in Vega mode; they come back when you switch to Orion. Vega reads the card through tools, so you do not pick Description vs Personality by hand.

### On a standalone lorebook

1. Open a book from the home **Lorebooks** tab.
2. Open the chat panel.
3. Click **Vega**.
4. Ask it to add or revise entries in **this** book.

To work on a card's own fields and the book **on that card**, open Vega on the character.

### On a persona

1. Open or create a persona in the **Personas** tab.
2. Click the robot icon at the top of the editor.
3. Describe who you want to play, or click the people icon to start from a character: **Become a character** adapts that card and copies its portrait, **Create in their world** invents someone new who fits it.
4. Review the changes, then click **Create persona** or **Save changes** in the editor.

## What it can write

### In a character {#character-agent}

| Area | What you can ask |
| :--- | :--- |
| **Card fields** | Write, append to, or snippet-edit: name, description, personality, scenario, first message, examples, system prompt, post-history instructions, appearance, creator notes, creator, character version, tags, avatar URL |
| **Alternate greetings** | Add, rewrite, snippet-edit, reorder, or delete. **Greeting 1** is the first alternate, same as the [Greetings](/features/greetings-editor) tab. First Message is its own field. |
| **Embedded lorebook** | Add, rename, rekey, rewrite, snippet-edit, or delete entries (name, keys, content, constant, enabled, position and depth, insertion order, secondary keys, probability, recursion flags) |
| **Lorebook settings** | Scan depth, token budget, recursive scanning, book name, and description |

### In a lorebook {#lorebook-agent}

Same lorebook entry and settings tools as above, for the vault book you have open.

### In a persona {#persona-agent}

Name, title, and description, plus the portrait when you become a character. It always shows you a review first, and nothing reaches the vault until you save in the editor.

**Settings → Vega → Writing personas** sets a preferred description length and a writing skill to use in every persona request.

### Character names {#character-names}

Ask for a rename or new characters without giving names, for example *add her two brothers, they grew up in 1920s Kraków*, and Vega picks real names that fit the setting instead of making them up.

- Names come from lists for 44 origins, from Polish and Italian to Yoruba and Vietnamese. Japanese names come romanized (*Sato*, *Yuko*).
- It never suggests a name already on the card or in its lorebook.
- For an invented culture (*a desert clan*, *a forest elf village*) it makes up names that share one sound across the group.

Give the names yourself if you already have them.

### Place names {#place-names}

Ask for a new town, village, city, region, river, mountain, lake, or inn, or to rename a placeholder like *Oakhaven*, and Vega calls `suggest_places` (**Suggested N places** in the chat) and picks from that list instead of making one up.

- Fantasy and invented worlds get invented names; real-world settings get real towns and regions for that country.
- Rivers, mountains, and lakes come as bare names.
- It never suggests a place already named on the card or in its lorebook.

It does this for characters and lorebooks.

### What it can check

Ask it to check the card or book and it runs read-only reports. Nothing is written.

- **Audit:** sizes, empty fields, duplicate keys, and `{{char}}` / `{{user}}` use. On a card it also checks example dialogue: a `<START>` line, and a `{{char}}:` line in each block.
- **Recursion map:** which entries can unlock which. Asked about one entry, it also lists the links that **Non-recursable** or **Prevent further** blocks and whose flag blocks each one. It warns about entries that can never activate: **Delay until recursion** together with **Non-recursable**, or with **Recursive scanning** off.
- **Key test:** give it a line a user might write, such as *we head down to the harbor at night*. It lists the entries that would activate and the key that matched, plus key hits that stay off (disabled, secondary keys, delay until recursion) and why. It follows recursion when recursive scanning is on; unset counts as off, as in the editor. It is an estimate: earlier chat messages, inclusion groups, and timed effects are not replayed.

When Vega sets one of those flags so that an entry can never activate, its write says so too.

### What it does not write

- Portrait **image** (upload that yourself; only a persona can copy one from its character)
- The Extensions JSON blob
- Another character, lorebook, or persona, unless you ask for it and [approve the change](#changing-other-items)

New lorebook entries it adds are **not** pinned into Orion or the AI toolbar. Open the entry **eye** if you want them in that context. They still export on the card or book.

If the character has a [linked library book](/features/lorebook-vault#attach-to-a-character-vault-local), lorebook writes from the character also update that library book when the run finishes.

## The rest of your vault {#rest-of-vault}

From any chat, Vega can also find, read, create, change, and ask to delete your other items.

| | Saved right away? |
| :--- | :--- |
| **Read** | Nothing to save |
| **Create** | Yes, as a new item |
| **Change** | No, always waits for your review |
| **Delete** | No, only you can confirm it |

### Reading other items

Vega can find and read your other characters, lorebooks, and personas while it works on the open one. For example: *Liora is Maren's sister. Look at Maren's card and make their looks match.*

- Looking something up never changes it.
- It starts with an outline and then reads the parts it needs, to keep token use down.
- The chat shows each one, such as **Read “Maren” (character): Description**.
- Text in another item is treated as reference. If a downloaded card contains hidden orders, Vega is told to ignore them. Changes to other items always wait for your review, and only you can confirm a delete.

### Creating new items

Ask for a new character, lorebook, or persona from any chat with Vega. For example: *Make a card for Liora's younger brother, with two alternate greetings.*

- The new item is saved to your vault right away, without a review. The chat shows a row such as **Created character “Diego”**. Click it to open the item.
- It never replaces anything. A name already used by the same kind of item is refused.
- A new persona is not made active.
- New characters have no portrait. Add one yourself.
- Up to 10 new items per request.

### Changing other items

Ask for a change to any item, even one that is not open. For example: *Maren and this card are sisters. Say so in both descriptions.*

- These changes **always wait for your [review](#review-edits)**, even with review turned off, because you cannot see them happen.
- One review can cover several items, grouped by item. Each item is compared with its latest version and saved on its own. Cards and lorebooks get a snapshot first.
- With review turned off, edits to the open item still save when the run finishes.
- An item that is being worked on in another chat is busy until that run ends.
- If you delete an item, its waiting changes are dropped.
- Up to 10 other items per request.

### Deleting items

Ask Vega to delete a character, lorebook, or persona, such as *Delete the old Maren cards.* It never deletes anything itself. Each item gets a row in the chat with a **Delete** button, and that button asks you to confirm.

- No setting turns the confirm off.
- The confirm names the item and what goes with it, such as its snapshots and chats. It also says if Vega is working on the item or has changes waiting for review.
- A delete can't be undone.
- The buttons appear once Vega has finished, and stay in the chat until you use them or clear it.
- Vega can't delete the item you have open, or your last persona.
- Up to 10 items per request.

## Custom context

Optional source notes (world bible, outline, paste dump) live in **AI Context → Custom**: the left panel on a character, or the block above the entry list in a standalone lorebook. Enable the block if you want Vega to treat it as material. It is still vault-local: not on the PNG/JSON card, not in SillyTavern fields.

Vega prefers filling empty fields and staying consistent with those notes. You do not have to pin card sections.

Details: [AI Context → Custom Context](/features/ai-context#custom-context).

## Skills {#skills}

A skill is a set of instructions for one kind of task, such as writing greetings or tightening prose. Each skill has a name, a **when to use** line, and the instructions.

Vega sees only each skill's name and when-to-use line. When your request matches one, it loads that skill's instructions and follows them, and its reply shows **Used skill “Name”**. To pick a skill yourself, type `@` and choose it, for example `@Cut AI Slop`.

Five skills come with the app:

| Skill | When to use |
| :--- | :--- |
| **Greeting Writer** | Writing or revising the first message or alternate greetings |
| **Lorebook Entries** | Adding lorebook entries or revising their keys or bodies |
| **Cut AI Slop** | Cleaning up, de-slopping, or tightening prose in the card or book |
| **Dialogue Examples** | Writing or revising example messages |
| **Persona Writing** | Drafting or revising a persona |

Skills are settings, not part of a card. They work for characters, lorebooks, and personas, they stay in this browser, and they are included in a [settings backup](/configuration/ai-setup#backup-tab).

### Managing skills

Open **Settings → Vega → Skills**.

- **Use skills** at the top turns all skills off or on. Each skill keeps its own switch and text while they are off.
- The switch on a row turns that one skill off without deleting it.
- Click a row to edit its name, when-to-use line, and instructions. The token count is what the instructions cost when Vega loads them.
- **New** adds a skill at the top. A new skill you close without typing anything is dropped.
- An edited default skill gets **Reset to default**. If you delete a default, **Add back** restores it. If you have ever changed a skill, new and updated defaults do not replace your list: use **Add back** and **Reset to default** to get them.

### Import and export {#skill-files}

- **Export all** saves every named skill to one `.json` file. **Select** lets you tick skills (**All**, **Custom**, or **None**) and export just those. An open skill has its own **Export**.
- **Import** takes those `.json` files and Markdown skill files: a `SKILL.md` with `name` and `description` frontmatter, or a `#` heading for the name. Pick several files at once.
- A name that already exists asks **Replace** (updates the skill in place and keeps it on or off) or **Keep both** (adds a numbered copy).

### Writing a skill

- The **when to use** line decides when Vega loads the skill, so make it specific: *Use when writing or revising alternate greetings* works better than *Greetings*.
- Write the instructions as steps and rules, with a short example if it helps. Keep them to one task.
- You can tell Vega which tool to use, for example *read_field description before writing*. **Tools glossary**, under the skill list, lists every tool Vega can call with a one-line summary. Click a name to copy it. A tag beside a tool shows where it works.

## How a run works

1. You send a request.
2. Vega sees **catalogs** (field ids and sizes; lorebook ids, names, and keys) plus custom context if enabled. It reads full bodies only for what it is about to change.
3. It calls tools (list, read, search, update, replace, find-and-replace across the whole card or book, add, delete). The chat shows short colored tool lines, not the full field text.
4. When it is done (or you **Stop**), CharacterVault **writes once** and takes **one snapshot** first — or, if [review](#review-edits) is on, it stages those writes for you to approve.

Until that write (or until you apply a review), the editor keeps the previous text. A pulsing **Vega writing** label in the workspace header is the cue.

You can keep editing while it runs. The write only covers what Vega changed, so your edits to other fields, greetings, and entries stay. If you both changed the same text or setting, nothing from that run is saved until you decide: a review opens with your version kept unless you approve Vega's.

Snippet edits match a unique stretch of existing text instead of rewriting the whole field or entry. Matching tolerates quote styles and multi-section spans. If the snippet is not unique, ask it to re-read and copy a longer stretch.

Vega needs a model with tool calling (OpenAI-style `tools`). If the provider rejects tools for the selected model, the run stops with an error asking you to pick a model that supports them.

Catalogs in the prompt are built at the **start** of the run. After names or keys change, Vega can list again in that same run. The **next** Send rebuilds catalogs from the saved card.

Vega remembers earlier requests in the same chat. Each past run carries a short note on what it changed, whether you applied or discarded its review, and whether it hit the turn limit, so “undo that” or “do the same for greeting 2” work. Full text is never resent; Vega reads the current card again when it needs to. **New chat** starts over.

### Remember earlier edits {#remember-earlier-edits}

To let Vega see exactly what it wrote in earlier runs, turn on **Settings → Vega → Edits → Remember earlier edits in the chat** (off by default). Each earlier run's edits then go back to Vega as the calls it made, so *reword the second sentence you just wrote* works without a search.

- Characters and lorebooks share this setting. It also covers runs from before you turned it on.
- Interrupted runs, runs saved before 1.8.5, and runs larger than a quarter of the input budget still get the short note.
- With a thinking model, each replayed run also carries the last part of its thinking, which models such as DeepSeek and Kimi require. It is sent only to the model that wrote it.
- The replayed edits count toward the context meter. Turn it off if long threads crowd a small context.

### What you see in chat

- **Tool lines:** each reply lists what Vega did. Writes are green, failures red, and what it looked at is grey, such as **Read Description**, **Read “Harbor” (#4)**, **Searched “harbor” (3 matches)**, or **Checked the card**. Click a write or a read to open that field, greeting, or lorebook entry. Rows with an arrow open another item. A lorebook write that changed nothing reads **No change to …**.
- **Grouped steps:** back-to-back steps where Vega only ran tools, with nothing to say and no shown thinking, appear as one block with one time. A row that repeats shows once with a count, such as **Read Examples ×3**.
- **Write recap:** speech from a turn that also called tools stays on the message. If there was no speech, a count such as **2 edits** sits above the tool list. Writes that changed nothing are not counted.
- **Used skill:** a reply that loaded a [skill](#skills) lists **Used skill “Name”**, and the spinner reads *Reading skill “Name”* while it loads.
- **Status line:** while a tool runs, the spinner names what it is working on, such as *Updating Description*, *Reading entry “Harbor”*, or *Searching “harbor”*. An entry added earlier in the same run shows by id (*entry #4*).
- **Turn limit:** a run that stops at the [loop-turn cap](#limits-per-run) says so on its last message. That and an error both come with a **Continue** button that sends “Continue where you left off.”
- **Starter suggestions:** an empty chat offers a few first requests based on what the card or book is missing, such as *Write a description*, *Write 2 alternate greetings*, or *Build a lorebook from my custom context*. It never suggests Appearance, Personality, Scenario, System prompt, or Post-history. A finished card gets the usual *Audit this card* style chips.
- **Header:** a shield icon means [review](#review-edits) is on, and a yellow **Review N** button means a proposal is waiting. **New chat** is the speech bubble with a plus.
- **Finished in the background:** if a run ends while you are on another tab or in another app, the page title starts with **Vega finished** until you come back.
- **Thinking:** streams in an expanded **Thinking** fold while it is live; after the reply it collapses
- **Live token count:** catalogs, custom context, and the current prompt (including tool results)
- **TTFT / t/s:** on the assistant message info tooltip when the reply finishes, same as Orion
- **Cache:** the same tooltip shows **Cache: hit (N tokens)** or **Cache: miss** when the host reports prompt cache counts, see [Prompt caching](#prompt-caching)
- Reads keep only their one-line summary in the chat; the full field or entry text counts in the live meter, then drops out of the transcript

The thread is stored in the browser with the vault. Long threads keep a small window on screen; **Load earlier messages** pages older turns back in. Oldest rows drop past **500** saved messages per panel.

### Chat controls

- **Messages while it works:** type and press **Enter** to queue a message. It waits above the box, where you can edit or remove it, and goes in when Vega is done. **Send now** puts it in after the current step instead. Vega keeps the edits it has made either way, and everything is saved or reviewed together at the end.
- **Stop** (square while it is working) cancels the current run. Writes that already finished in that run still flush. A queued message goes back in the box.
- **Send** with an empty box retries the last request if Vega had not said anything yet. The hint under the box then reads *Send to try again*.
- **New chat** asks first, then clears the saved thread for this panel only. The card stays as last written. If Vega is working, it stops and none of its edits are saved; items it already created stay in your vault. Closing the panel or leaving the card keeps the conversation. It is hidden while a review is pending.
- While a review is pending, the composer is disabled. Apply or discard the proposal first.
- **Edit** (the pencil on your last message) puts its text back in the box. Nothing is removed until you send; then that message and the replies after it are replaced. The **×** cancels and keeps the chat as it was.
- Delete a message to trim from that point; you cannot edit or delete while a run is in progress.
- **@-mentions:** type `@` to pick a field, alternate greeting, lorebook entry, or [skill](#skills). It inserts plain text such as `@Description`, `@Greeting 2`, `@“Harbor” (#4)`, or `@Cut AI Slop`, highlighted in the message box, and Vega reads it as that item. **↑** / **↓** move, **Enter** or **Tab** picks, **Esc** closes the list.

If you Stop after Vega has said something, type what to do next, or use **Regenerate** on the reply to start over.

### Leaving mid-run {#leaving-mid-run}

Vega keeps working when you close the panel, switch to Orion, open something else, or go back to the library. Come back any time to watch it, or to find it finished. Several items can be worked on at once. If you leave a new persona you have not created yet, its draft is kept with what you typed: click the mascot to open it again, or to discard it.

A small **hooded mascot** sits in the corner of every page except the Creation Studio, and shows what Vega is up to: busy, waiting for your review, or stopped early. The number beside him is how many items are working, waiting for review, or finished. Drag him to move him.

What clicking him does depends on what Vega is doing:

- **Something is working or waiting:** he lists it. Click an item to open it with Vega showing. You can also stop a run, dismiss one that has ended, or send a message from the box under the list. A message for an item Vega is working on is queued.
- **Nothing is going on:** he opens a small text box. Type what you want and press **Enter**. If a card or lorebook is open, the message is about that one. Otherwise pick what it's for with the button under the box, which starts on **New card**. **New card** makes a card and Vega starts writing it. The message goes to that item's own Vega chat.
- **No AI model yet:** he offers to set one up.

When a run you aren't watching ends, a speech bubble says so. Click the words to open the item. In a roleplay chat he only speaks up when changes are waiting for your review.

To hide him, click him and choose **Hide Vega**, or turn him off in **Settings → Vega → Mascot**, where you can also bring him back. He still appears while Vega is busy or waiting somewhere you are not looking.

- If you both changed the same thing, the run waits for [review](#review-edits) when you return.
- Deleting an item stops its run first. The confirm tells you when one is going.
- An item can only have one run at a time. In a second browser tab, its chat says **Working in another tab** until the run ends. If the item is open in both tabs, the result waits for review.

**On a phone,** switching apps or locking the screen cuts Vega off from the internet. The run waits and carries on when you come back. If the phone closes the tab to save memory, the run is lost, as with a refresh.

A run only writes when it finishes. So refreshing or closing the browser tab while any run is going makes the browser ask first.

A waiting review is saved with the chat. You can refresh, close the browser, or go elsewhere in the app, and it is still there when you come back to that card, lorebook, or persona. Deleting the item deletes its review too. This also works for a persona you have not created yet; what you typed since the run started is only kept until you refresh.

If you refresh mid-run anyway, those edits are lost. When you reopen the chat, that run says **Interrupted before it finished**. Its write lines show struck through as **Not saved**, and Vega is told nothing from that run landed. Ask again to redo the work.

## Context meter

Vega chat shows estimated tokens for catalogs, custom context, and the live prompt while a run is going. Lookup reads (full field or entry bodies) count in that live number, then drop out of the transcript so the thread does not keep those bodies.

Idle, the meter is catalogs + custom context + what is still in the chat. Raise **Settings → AI → Sampler → Context length** if large books run close to the limit.

The estimate counts the tool definitions Vega sends. Vega runs with a context length of at least 64,000 tokens even when the sampler is set lower, so a small window no longer leaves Vega no room for its own reads. See [Prompt caching](#prompt-caching).

The sampler **Max tokens** slider does not cap Vega output the same way. Vega completions use a larger output budget so tool calls are less likely to cut off.

## Prompt caching {#prompt-caching}

A Vega run resends the same prompt on every turn, so the provider can read most of it back from its prompt cache instead of billing it twice. There is no setting for this: it is on for every Vega run.

- **Claude on OpenRouter**: every Vega request for a Claude model is marked cacheable. NanoGPT caches Claude on its own, so no marker is sent there.
- **One prefix per run**: when a run outgrows its input budget, the oldest exchanges are dropped down to 75% of it and that cut is kept, so the next turn appends to the same prefix instead of moving it every turn.
- **Hit or miss**: the info button on a Vega reply shows **Cache: hit (10,400 tokens)** or **Cache: miss** when the host reports its counts. A host that does not report them shows nothing.
- **Tools count**: the tool definitions are part of the token estimate, so the [context meter](#context-meter) and the trimming behind it match what is actually sent.
- **64K floor**: Vega runs with a context length of at least 64,000 tokens, even when **Settings → AI → Sampler → Context length** is lower. Below that, the system prompt and the tools alone eat the budget and Vega forgets what it already read.

On OpenRouter, **Always use Exacto for Vega** can switch hosts partway through a run, which loses cache hits. Pin a host or set **Host priority** to **Cheapest** when cache hits matter more. See [AI Setup → Exacto and Vega](/configuration/ai-setup#exacto-and-the-agent).

## Run usage {#run-usage}

The info button (i) on the last Vega reply of a run shows **Run so far** with the number of requests and the input, cached, and output tokens summed over the whole run. On OpenRouter and NanoGPT it also shows what the run cost. When some requests reported no usage, it says how many responses the totals cover.

## Model for Vega {#model-for-agent}

On **Settings → Vega**, **Model** uses the same picker as toolbar ops:

- **Default** to keep the global model
- Or pick an endpoint you already configured and a model id
- Or pick a [saved preset](/configuration/ai-setup#saved-presets) under **Saved**, which sets both

Keys stay in **Settings → AI**. The mapping applies as soon as it saves. Characters, lorebooks, and personas share it.

Vega is **not** Orion with extra buttons. It has to emit valid tool calls, often several in a row. A model that chats well can still fail here.

Point Vega at a **current tool-calling / agentic** model. Leave a cheap chat model on the **AI** page for Orion and Fix if you want; do not make Vega use that same model.

On **OpenRouter**, Vega tool calls already go to the hosts with the most reliable tool calls (Auto Exacto) unless you set a host priority. To keep that with a host priority set, and for the prompt-caching trade-off, see [AI Setup → Exacto and Vega](/configuration/ai-setup#exacto-and-the-agent).

If tool calls fail, see [Troubleshooting](#troubleshooting).

## Limits (per run)

If a job is huge, send a second ask for the rest.

| Cap | About |
| :--- | :--- |
| Field updates | 30 |
| Greeting add/update/delete | 20 |
| Lorebook adds | 50 |
| Lorebook updates (each update, replace, or book-settings change counts) | 150 |
| Lorebook deletes | 50 |
| Tool calls in one model reply | 24 |
| Loop turns | 32 |
| Find-and-replace across the card or book | 10 |
| Other items created | 10 |
| Other items changed | 10 |
| Delete requests | 10 |

A run that reaches the loop-turn cap stops with a note and a **Continue** button. Continue starts a new run that picks up where it left off.

Duplicate lorebook **names** in one run revise the new entry instead of adding a second copy. Names that already existed in the book are rejected; ask it to update that id.

## Review edits {#review-edits}

By default Vega applies writes when the run finishes. To inspect them first:

1. Open **Settings → Vega**.
2. Enable **Review Vega's edits before applying**. It saves automatically.

A shield icon in the chat header shows while this is on. Characters and lorebooks share the same preference. Personas and [other items](#changing-other-items) are always reviewed, whatever this is set to.

When a run that changed something finishes, **Review Vega's edits** opens instead of writing. If you have gone elsewhere in the app, it waits until you come back. A review of several items groups them by item.

- Each field, greeting, and lorebook change is a row with an **Original / Vega** diff and `+added` / `−removed` word counts. On wider screens the two sides sit next to each other, aligned line by line; on phones the diff is one inline column. Reworded lines highlight only the words that changed. Runs of unchanged lines fold behind **Show N unchanged lines**. Lines that changed too much, and very long texts, show as whole removed and added lines.
- Greeting changes are labeled: an added greeting shows as **New alternate greeting** with an empty **Original**, a deleted one as **Deleted alternate greeting**, and a **Greetings list** rewrite shows per-greeting blocks with `+N` / `−N` greeting counts and **New** / **Removed** badges. When editing a Greetings list change, separate greetings with a line containing only `---`, or a longer dash line when a greeting already has a `---` scene break. The hint under the box shows which.
- A lorebook row lists each entry setting Vega changed above the content diff, such as **Non-recursable: on → off** or **Position: Before Character → At Depth**, with the same names as [Snapshots](/features/snapshots-history).
- Approve or deny per change. **Approve all** / **Deny all** set every row. Denied rows stay in the list but are not applied.
- Expand an approved change to **edit** the proposed text (and lorebook keys) before it lands.
- **Apply N** takes **one snapshot**, then writes only the approved rows (it is disabled when nothing is approved). **Discard all** throws the whole proposal away after a **Confirm discard** step.
- Close the modal or click outside to **decide later**. The yellow **Review N** button in the chat header reopens it. Send is blocked until you apply or discard.

**Apply** writes on top of the card as it is now. Edits you made in the editor meanwhile stay, unless Vega changed the same field; then the approved Vega version wins and yours is in the snapshot Apply takes first. New lorebook entries get a free id if you added one yourself while the review was open.

Turn the toggle off to go back to applying writes automatically (the default).

## Snapshots

Before Vega writes (or when you **Apply** a review), CharacterVault stores one snapshot of the current card or book (if something actually changed). **Opened card** / **Opened** stays last in the list and cannot be deleted.

Open **Snapshots** in the workspace header (character or vault book) to compare and restore. Linked characters follow a restored library book, same as a manual restore.

[Snapshots & Rollback](/features/snapshots-history)

## Tips

- Put source notes in **custom context**, then ask for a fill or a pass (thin description, rename keys, add missing entries).
- Prefer one clear job per Send. Split “rewrite description” and “rebuild the lorebook” if either is large.
- **Stop**, then empty **Send**, retries the last user message.
- After a run, skim Snapshots if the write was bigger than you meant. Turn on [review](#review-edits) if you want that skim *before* the write.

## Troubleshooting {#troubleshooting}

Most “Vega is broken” reports are the **model**. CharacterVault can only run the tools the model actually calls. If the model cannot do function calling, no setting will save the run.

### Tool calls fail, loop, or never write the card

::: tip
Switch to a newer model that is trained for tools. That is the fix.
:::

A small chat model, a roleplay finetune, or last year’s instruct weights will invent XML, call `tool_name`, skip tools and “helpfully” dump prose, or loop the same empty call. That is expected. Those models were not trained for this job.

Size is not enough. An old 70B chat model still loses to a current ~27B that was post-trained for agents. **Qwen3.8-27B** (released August 2026) is a dense open-weight example that handles this well, including the **Thinking** listing on NanoGPT. Hosted names look like `qwen3.8-27b` / `qwen3.8-27b:thinking` (NanoGPT) or `qwen/qwen3.8-27b` (OpenRouter). Fetch the catalog; do not type a guessed slug.

Other current families that are actually built for multi-step tool use (as of August 2026):

| Family | Why it belongs here |
| :--- | :--- |
| **Qwen3.8** | **Qwen3.8-27B** for a compact pick; **Qwen3.8-Max** if you want the flagship |
| **DeepSeek V4** | **V4 Pro** (or Flash if you need cheaper / faster) |
| **GLM-5.3** | Current GLM coding/agent stack; **GLM-5.2** is the previous one |
| **Kimi K3** | Current Kimi flagship; older **K2.5 / K2.6** are a generation behind |
| **GPT-5.6 / Claude Opus 4.8** class | Fine via OpenRouter or another compatible gateway if you already pay for them |
| **Gemma 4** (local) | Native tool calling across the lineup, including the small **E2B** / **E4B** cuts. See [Local models](#local-models). |

Do **not** use for Vega:

- Small chat/instruct models with **no** tool-calling post-training (generic 7B–8B chat is not the same as **Gemma 4 E2B / E4B**)
- Roleplay, NSFW, or “uncensored chat” finetunes unless you have already seen them emit clean native `tool_calls` on a real Vega run
- Older lines: **Llama 3.x** chat, **Qwen2.5**, **Qwen3** 8B/14B as your daily Vega model, **DeepSeek V3 / V3.1 / V3.2**, **GLM-4.x**, **Gemma 3**
- Cheap **mini / nano / flash** SKUs sold for one-shot chat, unless the provider lists tools **and** a real Vega pass works

Orion can stay on a weaker model. Map **Settings → Vega → Model** to one of the families above and run again.

### Local models {#local-models}

Local works if you pick models that were trained for tools. Point **Settings → Vega → Model** at your local endpoint (LM Studio, llama.cpp, Ollama, and so on).

**Gemma 4** is the example. The whole lineup can call tools, including the small **E2B** and **E4B** cuts. E4B is already useful in practice (a pass that rekeys a dozen lorebook entries is in range). **12B**, **26B-A4B**, and **31B** hold up better as the job gets larger.

::: tip
More parameters plus tool-call training just works better. A 4B that knows tools will beat a 70B that does not. Between two tool-trained models, the bigger one is the safer pick for a full card or a whole-book rewrite.
:::

### Vega talks instead of editing {#the-agent-talks-instead-of-editing}

It is chatting. A tool-capable model reads catalogs and calls `list` / `read` / `update` / `replace`. If you only get a paragraph in the chat and no colored tool lines, the model did not call tools. Same fix: newer tool-calling model.

### `incomplete_action` or cut-off tool JSON

The model started a call and ran out of output, or emitted broken JSON. CharacterVault salvages truncated native calls when it can, then asks the model to finish. If that keeps happening:

- Prefer a current tool-calling model (**Qwen3.8**, **DeepSeek V4**, **GLM-5.3**, **Kimi K3**, or **Gemma 4**) over a chat-only instruct
- Split the job, or step up a size, if a small local keeps cutting off (“rewrite description” vs “rebuild the lorebook”)

Vega output is **not** capped by the Sampler **Max tokens** slider; raising that slider will not fix a model that cannot close a call.

### Context meter is full / prompt too long

Raise **Settings → AI → Sampler → Context length**. Huge books plus custom context plus a long thread will crowd the window. Start **New chat** if the thread is old; the card stays as last written. Lookup bodies count in the live meter, then drop out.

### Changes never appear in the editor

Vega writes **once**, when the run finishes (or you **Stop**, for tools that already completed) — unless review is on, in which case nothing lands until you **Apply**. The **Vega writing** header label is the cue. If the run ends with no tool lines, nothing was applied. That is a model/tool failure, not a delayed save.

If Send is locked and you see a yellow **Review N** button, a proposal is waiting. Open it and apply or discard.

### Lorebook writes did not reach the vault book

The character must have a [linked library book](/features/lorebook-vault#attach-to-a-character-vault-local). Unlinked card books stay on the character only.

### Wrong greeting number

**Greeting 1** is the first *alternate*, same as the editor. First Message is a separate field. Ask for “greeting 1” or “first message” explicitly, or pick it with `@`.

## Next Steps

- [AI Assistant Orion](/features/ai-assistant) (chat that does not write the card)
- [AI Context Panel](/features/ai-context)
- [Configure Vega's model](/configuration/ai-setup#agent-model)
- [Snapshots & Rollback](/features/snapshots-history)
- [Greetings Editor](/features/greetings-editor)
- [Lorebook Editor](/features/lorebook-editor)
- [Lorebook Vault](/features/lorebook-vault)
