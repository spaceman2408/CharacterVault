# Personas

A persona is who **you** are in a [roleplay chat](/features/chat) with one of your characters: a name, a description, and an optional portrait. It tells the AI who it's talking to.

Personas have their own **Personas** tab next to Characters and Lorebooks. They stay in your browser like the rest of your vault.

::: tip
You always have at least one persona. Until you fill it in, it's called **User**.
:::

## Create a persona

1. Open the **Personas** tab and click **New Persona**.
2. Fill in the fields:

   | Field | What it does |
   | :--- | :--- |
   | **Name** | What characters call you. It replaces `{{user}}` in the card, the prompts, and your messages. Required. |
   | **Title** | A label to tell similar personas apart, such as *Modern AU*. It is never sent in a chat. |
   | **Description** | Background, looks, personality: whatever the character should know. Sent to the AI with every message, so the editor shows its size in tokens. |
   | **Portrait** | Shown beside your messages. PNG, JPEG, GIF, or WebP up to 10 MB. The AI doesn't see it. |

3. Tick **Use in all chats** if you want this persona as your default.
4. Click **Create persona**.

In the description, write `{{user}}` for your persona's name and `{{char}}` for whoever you're chatting with. **Preview** shows the result.

Changes to a persona are saved only when you click **Save changes**. If you close the editor first, it asks before discarding them.

### Reuse another persona

- **Duplicate** (on the persona's card) opens a full copy as a new persona.
- **Inherit from another persona** (in the editor) copies only the name, description, or portrait you tick. It copies once. Later changes to the other persona don't carry over.

### Let Vega write it

Click the robot icon at the top of the editor and describe who you want to play, or start from one of your characters. You review the changes before they reach the editor, and nothing is saved until you save the persona. See [Vega → On a persona](/features/ai-agent#on-a-persona).

**Settings → Vega → Writing personas** sets how long Vega makes the description and which writing skill it follows.

## Choose who you play

### Your default

One persona is **active in all chats**. Hover over another persona's card and click **Use in all chats** to switch. On a phone the button is always visible.

Every chat follows the default until you lock a persona to it.

### One persona per chat {#lock}

Your portrait beside the message box shows which persona the chat uses:

| Badge | Meaning |
| :--- | :--- |
| **Green, closed lock** | This persona is locked to this chat. Changing your default doesn't affect it. |
| **Red, open lock** | The chat follows your default. |

- Click the **portrait** to pick a persona. Picking one locks it to this chat.
- Click the **lock** to lock the current persona, or to unlock and follow the default again.

To edit the persona without leaving the chat, click the person icon beside the character's name at the top. A persona is shared, so your edits apply in every chat that uses it.

### Switching mid-chat

Messages you already sent keep the name they were written with. The next reply uses the new persona's description.

If you're about to send as someone other than in your earlier messages, the chat asks first. You can continue, or switch back. Turn this off with **Don't show this again**, or in **Settings → Chat → Warn on persona change**.

## Find a persona

Search looks at names, titles, and descriptions. The buttons above the list switch between grid and list, and sort by:

| Sort | Order |
| :--- | :--- |
| **Name** | A to Z |
| **Recent** | Last opened first |
| **Linked** | Personas linked to SillyTavern first |
| **Library** | The order they were added |

The **Active** button opens your default persona.

## Delete a persona

Click the trash icon on the persona and confirm. This can't be undone, and personas have no [snapshots](/features/snapshots-history), so export it first if you might want it back.

- Your past messages keep its name.
- Chats locked to it go back to your default.
- If it was your default, the first persona by name takes over.
- A linked persona stays in SillyTavern.
- You can't delete your last persona.

## Move personas

- **One persona:** **Export JSON** in the editor saves it with its portrait. To bring it in elsewhere, click **Import** on the Personas tab, choose **Open a persona file**, then **Create persona**.
- **Everything:** a [vault backup](/features/import-export#vault-backup) includes all your personas. Restoring one adds them and never changes or removes the ones you have.
- **SillyTavern:** pair the two apps with the [Companion](/features/companion) to send personas both ways. A linked persona also gets a **Save & update SillyTavern** button in the editor.
