# AI Context Panel

The **AI Context** panel is a docked side panel that lets you control what gets sent to AI-powered features. That includes:

- **Character card sections** you pin (Description, Personality, Scenario, and so on)
- Optional **custom context** — free-text notes you paste for this character

A standalone lorebook has no sections to pin, so it has no panel. Its [custom context](#custom-context) is in the **AI context** block above the entry list.

Pinned sections feed the **Orion** chat assistant and the **AI toolbar** (Enhance, Rephrase, Shorten, lorebook key generation, and similar ops). Think of the panel as choosing what those tools "see" when they help you write or edit.

[Vega](/features/ai-agent) does not use section pins. In Vega mode this panel keeps **custom context** and hides the pin list (pins come back when you switch to Orion). Vega reads the card or book with tools instead.

::: tip
This panel works with your configured AI provider. If you haven't set one up yet, see [AI Setup](/configuration/ai-setup).
:::

## Opening the Panel

The panel lives on the left side of the workspace. Click the **AI Context** button in the workspace header to open or close it. On mobile, it appears as a full-screen overlay with a close button.

## How It Works

From top to bottom the panel shows:

1. **Usage** — estimated tokens for pinned sections and custom context (when enabled), against your sampler context length. The real room for input is smaller: Context length minus Max tokens minus ~256.
2. **Custom** — optional free-text block for this character (see [Custom Context](#custom-context)).
3. **Selected** — chips for card sections currently pinned; **Clear all** removes section pins only.
4. **Section list** — searchable checklist of eligible card sections. Toggle a row to pin or unpin it.

### Available Sections

Not every character field appears in the context panel. These sections are excluded:

- Image (base64 data)
- Extensions
- Avatar URL
- Character version
- Tags

Sections you hide on the [Sections tab](/configuration/section-layout) are left out too. The **Lorebook** row appears once the character has a lorebook (even an empty one).

Section pins apply to every character. Custom context is per character or lorebook.

## Custom Context

**Custom context** is a single free-text block you can paste or type for the **character or standalone lorebook you have open**. Use it for notes that are not (or not yet) part of the card: world facts, style guides, reference dumps, WIP outlines, or anything else you want Orion and the toolbar to see.

### Adding and editing

1. Open the **AI Context** panel. In a standalone lorebook, use the **AI context** block above the entry list.
2. Under **Custom**, click **Add custom context…** (or the pencil if you already have text).
3. In the modal, paste or type your notes.
4. Leave **Include in AI context when enabled** checked if you want it used on the next request.
5. Click **Save**.

The modal shows a live token estimate and soft warnings when the block is large relative to your context window. Large pastes are allowed; the AI request layer still trims content when the total input exceeds the window.

### Enabling and removing

- **Checkbox** on the Custom row — include or exclude the saved text without deleting it.
- **Remove** — deletes the custom context for this character or lorebook (confirm first).
- Empty save (clear the textarea and save) also clears it.

### What uses custom context?

| Surface | Uses custom context when enabled? |
| :--- | :--- |
| Orion (Ask AI) chat | Yes |
| Vega (character or lorebook) | Yes (source notes; it still reads the card or book itself) |
| AI toolbar (Enhance, Rephrase, Custom, etc.) | Yes |
| Lorebook ✨ key generation | Yes (same context pipeline as the toolbar) |
| AI Creation Studio | No (studio has its own flow) |

Pinned sections are sent in the order you pinned them, then custom context. When space is tight, earlier items are kept first, so core card fields take priority over custom context.

### Storage and privacy

- Stored **only in this browser** (IndexedDB), **per character or lorebook**.
- **Not** written into the character card `spec`, **not** included in PNG/JSON export, and **not** part of SillyTavern-compatible card data.
- **Not** included in snapshots/history of the card.
- Duplicating a character or lorebook **copies** its custom context to the new one.
- Deleting a character or lorebook removes its custom context with it.
- Switching characters does not leave the previous character's text in the open editor; the full body is loaded only when you open the modal or when an AI request needs it.

::: warning Export and backup
Card and lorebook export do **not** include custom context. Vault **Backup** does, and restores it onto the restored cards and books. Orion/Vega conversations and snapshots are in neither. See [Privacy](/privacy) for how local storage works.
:::

## Token Estimation

The panel shows an estimated token count for pinned sections and, when enabled, custom context. It uses a simple formula: text size in bytes divided by 4 (rounded up). This is an approximation — actual token counts vary by model.

The usage bar changes color as you approach the limit:

- Green — under 50% of context limit
- Yellow — between 50% and 80%
- Red — over 80% (shows an over-limit warning)

The context limit comes from your current sampler settings (**Settings → AI → Sampler → Context length**).

::: tip
The token count shown here is an estimate. Different models tokenize text differently, so your actual usage may be higher or lower. Treat the percentage as a rough guide rather than an exact number.
:::

## Lorebook in Context

Using the lorebook with the AI Context panel works in two steps:

1. **Add Lorebook to context** — In the section list, check **Lorebook**. Without this, no lorebook entries will be included regardless of their individual settings.

::: tip
If you don't see **Lorebook** in the section list, the character doesn't have a lorebook yet.
:::

2. **Choose which entries** — Once the lorebook is in context, open the lorebook editor. Each entry has an eye icon that controls whether it gets included:
   - Eye open — entry content is sent to Orion and the AI toolbar
   - Eye closed — entry is excluded from AI context

This two-layer system means you can include the entire lorebook but hide specific entries by closing their eye icons. Or keep the lorebook out of AI context entirely while leaving all entries enabled for roleplay in SillyTavern. Disabled entries are never sent, even with the eye open.

[Vega](/features/ai-agent) does not use this pin/eye pipeline. It lists and reads entries on its own. New entries it adds start with the eye closed, so they do not land in Orion or the toolbar until you open it.

The lorebook editor also shows an **AI context** usage bar (included entry count and estimated tokens vs book budget or sampler context length), with **All** / **None** shortcuts.

### How the Toggles Work Together

Each lorebook entry has two settings:

| Toggle | Used By |
| :--- | :--- |
| **Enabled** (main toggle) | SillyTavern and other chat interfaces during roleplay |
| **Context** (eye icon) | Orion and AI toolbar operations |

An entry is sent to Orion and the AI toolbar only if it is **Enabled** *and* its eye is open. Closing the eye hides an enabled entry from AI (because it is too long, irrelevant to editing, or you'd rather the AI not see it) without affecting roleplay in SillyTavern. A disabled entry is never sent.

### Linked library books

You can **link** a book from the [Lorebook Vault](/features/lorebook-vault) to a character. Linked books stay in sync with the lorebook on the card, so Orion and the AI toolbar see the same entries you would export. Entry-level context eyes still apply as above.

See [Lorebook Vault → Linking](/features/lorebook-vault#attach-to-a-character-vault-local).

## Next Steps

- [Lorebook Editor](/features/lorebook-editor)
- [Lorebook Vault](/features/lorebook-vault)
- [Editor & AI Toolkit](/features/editor) (AI toolbar operations)
- [AI Assistant (Orion)](/features/ai-assistant)
- [Vega](/features/ai-agent)
- [Configure AI provider](/configuration/ai-setup)