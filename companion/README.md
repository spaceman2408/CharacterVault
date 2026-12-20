# CharacterVault Companion for SillyTavern

Pairs [SillyTavern](https://github.com/SillyTavern/SillyTavern) with [CharacterVault](https://vault.charactervault.app/) to exchange character cards and personas.

## Features

- **Send to CharacterVault** in SillyTavern's character export menu. The card arrives in your Vault as a new character, with its full-size avatar and its linked lorebook as it is now in World Info.
- **Export to SillyTavern** in CharacterVault adds a Vault card to SillyTavern as a new character.
- Import, edit and send back personas from CharacterVault's Persona Vault.
- Approve the pairing once. Both apps reconnect on their own when you open them again.

Replaces the clipboard-based [CharacterVault Export](https://github.com/spaceman2408/SillyTavern-CharacterVaultExport) extension. The two can be installed side by side.

## Installation

Open SillyTavern → Extensions → Install Extension, paste `https://github.com/spaceman2408/SillyTavern-CharacterVaultCompanion` and reload SillyTavern.

Requires SillyTavern 1.12.12 or newer. Syncing linked lorebooks needs 1.18.0 or newer; older versions send the lorebook stored in the card.

## Connecting

1. Open Extensions → CharacterVault Companion.
2. Leave CharacterVault URL empty for `vault.charactervault.app`, or enter your own Vault. Use the same scheme and hostname for both apps. Different ports are fine, for example `http://127.0.0.1:8000/` for SillyTavern and `http://127.0.0.1:5173/` for the Vault.
3. Choose **Connect to CharacterVault** and approve in the Vault tab that opens.

The pairing is remembered in this browser. Choose **Disconnect** in either app to forget it. Only one SillyTavern tab talks to the Vault at a time.

## Fast transfers (YOLO)

By default each transfer the Vault asks for needs approval in SillyTavern. Enable fast transfers in both apps only for a Vault you trust: the paired Vault can then read your personas and the open character, add cards and update linked personas without another prompt. Changing the URL turns it off. Account, profile and conflict checks still apply. Send to CharacterVault never needs a prompt, since you start it in SillyTavern.

## Personas

Linked personas are matched by account, avatar filename and source digest. New personas without a portrait use the default SillyTavern image. Omitting an image on update keeps the old portrait. SillyTavern re-encodes uploaded portraits.

If a persona update fails, inspect Persona Management before retrying. **View interrupted updates** lets you download the previous metadata and portrait from this browser for manual recovery. Keep an independent backup.

## License

MIT

## Author

[spaceman2408](https://github.com/spaceman2408)
