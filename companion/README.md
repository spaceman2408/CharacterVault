# CharacterVault Companion for SillyTavern

A companion extension for [CharacterVault](https://github.com/spaceman2408/CharacterVault).

Export characters from [SillyTavern](https://github.com/SillyTavern/SillyTavern) to [CharacterVault](https://vault.charactervault.app/).

## Features

- Adds "CharacterVault" option to the export menu
- Exports the full character card, avatar, and lorebook
- Linked lorebooks are exported as they are now, including World Info edits made since the character was last saved
- Opens CharacterVault automatically with the character ready to import
- Works on phones and tablets, avatar included

## Development installation

Use an isolated SillyTavern 1.19.1 test instance. Copy this folder into its `public/scripts/extensions/third-party` directory in place of CharacterVault Export. Run only one copy. This development build retains the existing clipboard export and settings key. Automatic extension updates are disabled.

1. Open Extensions → CharacterVault Companion in SillyTavern.
2. Set CharacterVault URL to the chat worktree app, for example `http://127.0.0.1:43127/`. Use the same scheme and hostname for both sites. Different ports are fine. For example, use `http://127.0.0.1:8000/` for SillyTavern.
3. Choose **Connect to CharacterVault**, then approve the connection in the new Vault window. Keep both tabs open. By default each transfer needs approval in SillyTavern.
4. Close other SillyTavern tabs while editing. Select **Disconnect** when finished.

## Fast transfers (YOLO)

Enable fast transfers in both apps only for a Vault you trust. After you approve the initial connection, the connected site can read your persona library and selected character, add cards, and update linked personas without another confirmation. SillyTavern remembers the opt-in for the configured Vault origin. Changing the URL resets it. Turn it off in either app to require approval on the next request. Account, profile and conflict checks still apply.

The companion sends the saved character PNG. Save pending edits in SillyTavern first. Incoming PNG or JSON characters are imported as new. Linked personas use the account, avatar filename and source digest. New personas without a portrait use the default SillyTavern image. Omitting an image on update retains the old portrait. SillyTavern re-encodes uploaded portraits.

If a persona update fails, inspect Persona Management before retrying. **View interrupted updates** in Companion settings lets you download the previous metadata and portrait from this browser for manual recovery. SillyTavern's persona JSON restore skips existing entries, so reapply the original fields to an existing entry manually. Portrait uploads and settings saves are separate operations. Keep an independent backup before testing.

SillyTavern's window isolation can prevent direct communication with the opened tab. A Vault-hosted iframe uses a session-specific BroadcastChannel for same-site connections. If the browser partitions the tabs into different sites, use the clipboard workflow below.

## Published clipboard extension

Open SillyTavern -> Extensions -> Install Extension -> Paste `https://github.com/spaceman2408/SillyTavern-CharacterVaultExport` and reload SillyTavern.

Requires SillyTavern 1.12.12 or newer. Syncing linked lorebooks needs 1.18.0 or newer; older versions export the lorebook stored in the card.

## Usage

1. Open a character
2. Click Export → CharacterVault
3. CharacterVault opens with your character ready to import

On desktop this is one click: the character is copied to your clipboard and CharacterVault opens in a new tab.

If your browser blocks the copy or the new tab, a dialog opens instead. Use **Copy & open CharacterVault** to finish.

### Phones and tablets

A dialog shows what's being exported (avatar, lorebook entries, greetings, size). Tap **Copy & open CharacterVault**.

- Copying works even when SillyTavern is opened over your local network (plain `http://`).
- Android's clipboard can't hold much more than about 1 MB, so large avatars are compressed to keep the copy small. A typical export is under 100 KB.
- If CharacterVault can't read the clipboard on its own, paste into the box on its import page.

### Settings

- **Include avatar image**: turn off to export the card without the image.
- **CharacterVault URL**: leave empty for `vault.charactervault.app`. Set it if you run your own CharacterVault, for example `http://localhost:3000/` for local development.

## License

MIT

## Author

[spaceman2408](https://github.com/spaceman2408)
