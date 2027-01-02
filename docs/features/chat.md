# Chat

Chat is the roleplay itself: you, as your [persona](/features/personas), and one of your characters. It uses the card as it is in your vault, so when you fix the card, the next reply uses the change.

::: tip Not the same as Orion or Vega
[Orion](/features/ai-assistant) and [Vega](/features/ai-agent) help you **write** a card. Chat is where you **play** with it.
:::

## Start a chat

Chat needs an AI provider or a local model. Set one up in [Settings → AI](/configuration/ai-setup).

1. Click the **chat bubble** on a character's card, or **Chat** at the top of the editor.
2. Click **New chat**. It opens with the card's first message.
3. If the card has alternate greetings, use the arrows below the message, or **All greetings** to see them side by side. You can choose until you send your first message.
4. Type and press **Enter**. The chat is named after this first message, unless you already named it.

A character can have as many chats as you like. The character's chat page lists them all, where you can rename them, delete them, or **Select** several to delete at once. Inside a chat, click its name to switch to another.

To switch to another **character** without leaving, open the **Characters** panel at the top left. On a phone, tap the chat's name and choose **Switch character**. The characters you chatted with most recently come first. Clicking one opens your last chat with them, or starts a new one. If a reply is still being written, it stops, and what was written so far is kept.

The pencil, book, and person icons beside the character's name open the card, its lorebook, and your persona.

## Replies and messages

### On the latest reply

| Button | What it does |
| :--- | :--- |
| **Arrows (swipe)** | Go back to earlier versions of this reply. Going past the last one writes a new version. The old ones stay. |
| **Regenerate** | Writes a new version, same as swiping past the last one. |
| **Continue** | Adds to the reply where it stopped. |
| **Delete this swipe** | Removes only this version. Choose **Undo** above the message box to bring it back. |

### On any message

| Button | What it does |
| :--- | :--- |
| **Copy** | Copies the text. |
| **Edit** | Changes the text. On your own messages, **Save and regenerate the reply** also asks for a new answer. |
| **Hide from AI** | Keeps the message in the chat, but the AI no longer reads it. Click again to show it. |
| **Summarize from here** | Starts a [summary](#summaries). |
| **Branch from here** | Starts a [branch](#branches). |
| **Delete** | Deletes this message **and everything after it**, including branches. Choose **Undo** above the message box to bring it back. |

**Undo** goes away when you ask for another reply or leave the chat.

Replies from the character also have **Prompt sent**, which shows what the AI read when it wrote that one.

### Handy keys

| Key | Action |
| :--- | :--- |
| `Enter` | Send. `Shift+Enter` adds a line. |
| `Esc` | Stop the reply. What was written so far is kept. When nothing is being written, it closes an open panel. |
| `←` `→` | Swipe the latest reply, while the message box is empty |
| `↑` | Edit your last message, while the message box is empty |

If you prefer `Enter` to add a line, turn off **Settings → Chat → Enter sends**. Then `Ctrl+Enter` sends.

Images linked in a message, as Markdown or as an HTML `<img>` tag, don't load on their own. Click **Load image** to fetch one from its site.

## Branches {#branches}

A branch lets you try a different path without losing the first one.

1. Click **Branch from here** on the last message you want to keep.
2. Send a message, or ask for a new reply. Everything before that point is shared. Everything after belongs to the new branch.

**Save and regenerate the reply** on an earlier message starts a branch too, so the replies that followed stay on the old one. The edited text itself changes on both.

Open **Branches** at the top of the chat to see them all. Click one to go there, or rename or delete it. The expand button shows them as a tree. A message where paths split says how many branches it has.

## Guides {#guides}

Type what should happen in the message box, then use one of the buttons above it instead of sending:

| Button | What it does |
| :--- | :--- |
| **Guide reply** | Writes the character's next message, following your text |
| **Guide swipe** | Writes another version of the latest reply |
| **Guide regenerate** | Replaces the latest reply. **Undo** brings the old one back. |
| **Impersonate** (the mask) | Writes **your** next message from your text, and puts it in the message box for you to edit. With an empty box, it writes one on its own. |

For example: *She lies about the letter, but her hands give her away.*

Guide text isn't added to the chat. It stays in the message box so you can use it again. **Recover text** brings back earlier ones.

In **Settings → Chat → Guides** you can change the prompts, pick a different model for guides and Impersonate, choose whether Impersonate writes in first, second, or third person, or turn the buttons off.

Guides are inspired by [Guided Generations](https://github.com/Samueras/GuidedGenerations-Extension) by Samueras (GPL-3.0). The default guide prompts are adapted from it.

## Long chats and summaries {#summaries}

An AI can only read so much at once. When a chat gets too long, the oldest messages are left out, and the token count above the message box says **trimmed**. A summary keeps what happened in far fewer tokens.

A summary **replaces its messages in what the AI reads**. The messages themselves stay in the chat.

### Make a summary

1. Click **Summarize from here** on the first message.
2. Click **Summarize to here** on the last one. A range can't run into another summary.
3. Choose **AI summary** or **Write my own**.

Then, on the summary:

- **Show N messages** opens the originals.
- **Edit** and **Regenerate** change the summary.
- **Restore originals** deletes the summary and puts the messages back.

::: tip Read the result
Models can mix up who said or knew something, and the AI will believe the summary. Fix mistakes with **Edit**. A stronger model is worth it here. You can pick one just for summaries.
:::

### Good to know

- Earlier summaries are sent along as background when the AI writes a new one.
- Messages hidden from the AI are left out.
- If the model thinks first, its thinking is shown on the summary but never sent in the chat.
- [Lorebook](#lorebooks) keywords are checked against the summary, not the messages under it.

Summaries are inspired by [Inline Summary](https://github.com/Kristyku/InlineSummary) by KristyKu.

### Summary settings

**Settings → Chat → Summaries** has the prompt, the model, and a reminder. **Remind me to summarize** is off by default. When on, it offers a summary every 30 messages (you can change that) and leaves the newest 4 alone, so the current moment stays word for word.

## What the AI reads

### Lorebooks {#lorebooks}

The card's own lorebook and any [vault lorebooks linked to it](/features/lorebook-vault) work in chat. An entry is added when its keywords come up in recent messages, or always if it's constant. Position, recursion, probability, and timers such as Sticky and Cooldown work too. See [Lorebook Editor](/features/lorebook-editor).

When a reply brings in entries that the reply before it didn't have, [Vega](/features/ai-agent#leaving-mid-run) in the corner perks up and shows how many. Point at him, or tap him on a phone, to see each new entry and the word that triggered it. Entries set off by another entry are listed under it with ↳. Click an entry to open it in the editor. He also tells you when an AI summary is made. None of this uses an AI request.

How far back to look and how much room lore may take are in **Settings → Chat → World info**.

### Author's note

Click the **notebook** icon to write a note for this chat only. The AI reads it with every reply, which makes it good for tone, pacing, or the current situation. By default it sits close to the latest messages. Change that with **Position** and **Depth**.

### Prompt inspector {#inspector}

Click the token count above the message box to see what the next reply will be sent: each part, its size, and which lorebook entries are active and why. **Last sent** shows the previous request.

This is the first place to look when the AI seems to ignore something.

### Presets and prompt order

A chat preset holds the system prompt, your own extra prompts, world info settings, and the order everything is sent in. Change it in **Settings → Chat**. When a card has its own system prompt or post-history instructions, they are used instead of the preset's, unless you turn that off.

You can import presets, including SillyTavern chat completion presets. Only their prompts and order are used. Your provider, model, and sampler settings stay as they are.

### AI model

Chat uses the model and sampler from **Settings → AI**. Click the **robot** icon in the chat to switch between your saved AI presets. This changes the AI for the whole app, not just this chat.

## Look and feel

**Settings → Chat → Display** has four message styles (**CharacterVault**, **Flat**, **Bubbles**, and **Document**), text size, and width.

## Your chats are private

Chats are stored in your browser. When you ask for a reply, the prompt goes to the AI provider you chose. See [Privacy](/privacy).

A [vault backup](/features/import-export#vault-backup) includes your chats only if you tick **Include chats**. Deleting a character deletes its chats too.

## Troubleshooting

| Problem | What to do |
| :--- | :--- |
| "Add an AI provider and model in Settings first" | Choose **Open Settings**, set up an AI, then **Retry**. |
| The AI forgets earlier events | Look for **trimmed** beside the token count. [Summarize](#summaries) older messages, or raise **Context length** in Settings → AI if your model allows it. |
| "The model only returned thinking" or "The summary was cut off" | Raise **Max tokens** in Settings → AI. |
| "Too long for the context" when summarizing | Pick a shorter range. |
| A lorebook entry doesn't show up | Open the [prompt inspector](#inspector). **Skipped** lists entries left out, with the reason. |
| The character writes your lines | Edit them out of the reply, since the AI copies what it sees. Then say so in the author's note. |
