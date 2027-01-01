# Vault Organization

The home vault holds three libraries: **characters**, **lorebooks**, and **personas**. They all stay in your browser. No account is required.

## The three tabs

| Tab | Contents |
| :--- | :--- |
| **Characters** | Your character cards (this page’s focus) |
| **Lorebooks** | Standalone World Info books ([Lorebook Vault](/features/lorebook-vault)) |
| **Personas** | Who you are in chats ([Personas](/features/personas)) |

The last selected tab is remembered in the browser. The **Companion** button beside the tabs [connects SillyTavern](/features/companion).

## Character library grid

All characters are displayed as portrait-style cards in a responsive grid that adapts to your screen width:

| Screen | Columns |
| :--- | :--- |
| Mobile | 2 |
| Tablet | 3 |
| Desktop | 4 |

Every card has a tall portrait with the name below it. A character without an image gets a drawn cover. On desktop, the card also shows tags, when you last opened and edited it, and its [token count](#token-estimates). On mobile, cards show only the image and name. Sort the grid by name, recent activity, or date created (see below).

### Favorites {#favorites}

Click the star on a card to make it a favorite. On desktop it's in the top-left corner and shows on hover until starred. On mobile it's at the bottom right of the portrait. Favorites stay at the top of the grid in every sort and search, in that sort's order. Click the star again to remove it. [Vault backups](/features/import-export#vault-backup) keep favorites, and restoring one stars those characters again. Exported cards do not carry the star.

## Search

Use the search bar (in the header on desktop, below the header on mobile) to filter characters. The grid updates in real-time as you type.

Search matches **character name**, **[vault label](/features/editor#name-creator-and-tags)**, and **tags**.

- **Tag chips**: click a tag on a library card to add it to the [tag filter](#filter-by-tag). The **+N** chip still opens the card details.
- **Clear**: click the **×** in the search box, or press **Escape**. Press **Escape** again to leave the box.
- **Jump to search**: press **/** anywhere on the library, except while typing in a field.

## Filter by tag {#filter-by-tag}

The row of tags under the toolbar lists every tag in the library with its card count. Click tags to show only cards that have all of them. Click a selected tag again to drop it, or **Clear** to reset. **+N more** shows the rest of a long list.

The filter works with search and sort, and the **Lorebooks** tab has its own.

## Sort

Above the grid, switch between:

| Mode | Order |
| :--- | :--- |
| **Name** | Alphabetical (case-insensitive, natural numbers) |
| **Recent** | Most recently opened first (falls back to last updated) |
| **Created** | Newest created or imported first |

Your sort preference is remembered in the browser.

## Token estimates

Each card shows two compact estimates: **active / total**.

| Value | What it counts |
| :--- | :--- |
| **Active** | Fields typically always in an RP prompt: name, description, appearance, personality, scenario, system, post-history, message examples |
| **Total** | Active fields plus first message, alternate greetings, and lorebook entries. Excludes creator notes, version, tags, and other metadata never sent to chat |

Uses the same byte-based estimator as the AI context panel. Click the **active / total** chip (or the opened/edited timestamps) for a breakdown with exact counts.

## Continue

When you have at least one character, a button with that character's portrait and name appears next to the sort buttons. It is hidden while you search. It jumps straight to the character you most recently opened (or most recently updated), so you can pick up right where you left off.

## Bulk select {#bulk-select}

Click **Select** next to the sort buttons, then click cards to pick them. **Shift-click** selects a range. A bar at the bottom acts on every selected card:

| Action | Description |
| :--- | :--- |
| **Star** | Favorite the selection, or unfavorite it when every selected card is already a favorite |
| **Tags** | Add tags to every selected card, or pick current tags to remove from all of them |
| **Export** | Download the selected cards as one ZIP |
| **Delete** | Remove the selected cards after confirmation |

Press **Esc** or click **×** on the bar to leave selection. Bulk select works the same on the **Lorebooks** tab.

## Quick Actions

Card actions appear in the top-right of each portrait. On mobile they stay visible; on desktop they show on hover.

| Action | Description |
| :--- | :--- |
| **Chat** | Opens this character's [chats](/features/chat). On mobile it's at the bottom left of the portrait. |
| **Card details** | Shows tags, token breakdown, and last opened / edited times |
| **Export** | Download this card as PNG or JSON without opening the editor, or send it to SillyTavern while the [Companion](/features/companion) is connected |
| **Duplicate** | After confirmation, creates a copy of the character with " (Copy)" appended to the name |
| **Delete** | Removes the character from your vault after a confirmation dialog |

PNG export needs a character image (JPEG or WebP is converted to PNG); use JSON if the card has no image yet.

Click anywhere else on the card to open it in the workspace.

## Creating a New Character

Click **Create** in the header to reveal an inline form. Type a name and press **Create**. The new character opens in the workspace.

To build a character with AI help instead, click **AI Create** in the header. See [AI Creation Studio](/features/ai-creation-studio).

## Importing

Click **Import** in the header to open a file picker, or **drag and drop** one or more files onto the library. You can import multiple `.png` character card images or `.json` character files at once. See [Import & Export](/features/import-export) for full details.

## Vault backup

Click **Backup** in the header to download a ZIP of every character, standalone lorebook, persona, and your settings. Cards with images export as PNG (embedded data); cards without an image export as JSON. Lorebooks export as SillyTavern JSON. API keys and roleplay chats are left out unless you tick them.

**Import** that ZIP (or drop it on the library) to restore. Cards, lorebooks and personas are added as copies; settings in the backup replace settings on this device. See [Import & Export → Vault backup](/features/import-export#vault-backup).

## Settings from the vault

The vault header includes **Settings** (under **More actions** on a phone). It's the same panel as in the editor: AI, Prompts, Chat, Vega, Appearance, Editor, Sections, Creation Studio, and Backup.

## Pagination

The character library paginates automatically (12 cards per page). Page numbers sit **above and below** the grid, with **Previous** / **Next**. Changing page scrolls back to the top of the grid.

## Lorebook library

The **Lorebooks** tab uses the same library: search, sort, favorites, tag filter, [continue button](#continue), bulk select, and paging. For create / import / open / export / delete of standalone books, see [Lorebook Vault](/features/lorebook-vault).

## Personas library

The **Personas** tab has the same look, with a grid or list view and its own sorting. It has no favorites, tags, or bulk select. See [Personas](/features/personas).

## Loading

When the library first loads, skeleton placeholders appear while character thumbnails are preloaded in the background. This prevents the grid from shifting as images load in. The first time a card is shown, its picture can look soft for a moment until a sharp copy is made.

## Offline-First Storage

Your whole library is stored locally in your browser. No server is required to use CharacterVault.

::: warning
AI features (Chat, Orion, Vega, AI toolbar) need to reach the AI you set up. That takes an internet connection, unless the model runs on your own computer.
:::

## Next Steps

- [Create a new character](/getting-started/creating-characters)
- [Import existing characters](/features/import-export)
