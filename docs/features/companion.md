# SillyTavern Companion

The Companion is a free [SillyTavern extension](https://github.com/spaceman2408/SillyTavern-CharacterVaultCompanion) that pairs SillyTavern with your vault. Once paired, you can send character cards, personas, and lorebooks both ways without saving files.

It replaces the older clipboard-based **CharacterVault Export** extension. You can keep both installed.

## What you need

| To do this | SillyTavern version |
| :--- | :--- |
| Pair and transfer | 1.12.12 or newer |
| Send a card's linked lorebook as it is now in World Info | 1.18.0 or newer. Older versions send the copy stored in the card. |
| Export cards from the vault to SillyTavern | 1.20.0 or newer |

Both apps must be open in the **same browser**. SillyTavern's address must start with `https://`, or be `localhost` or `127.0.0.1`. The same goes for your vault if you host it yourself.

## Install and connect

1. In SillyTavern, open **Extensions** and choose **Install extension**.
2. Paste this link and choose **Install just for me**:

   ```text
   https://github.com/spaceman2408/SillyTavern-CharacterVaultCompanion
   ```

3. Still in **Extensions**, open **CharacterVault Companion** and choose **Connect to CharacterVault**.

   ![The CharacterVault Companion panel in SillyTavern with Connect to CharacterVault highlighted](../../src/assets/companion/connect.webp)

4. A vault tab opens. Check that it shows your own SillyTavern's address, then choose **Connect**.

   ![The vault asking to connect to SillyTavern, with the Connect button highlighted](../../src/assets/companion/approve.webp)

You only do this once. The pairing is remembered in this browser, and the two apps reconnect when both are open. To forget it, choose **Disconnect** in either app.

The same steps are in the app: choose **Companion** at the top of your library.

### The matching code {#matching-code}

If the vault shows a six-digit code, SillyTavern must show the same one. **If they don't match, don't connect.** Close the vault tab and start again from SillyTavern.

The code appears when the two apps have different hostnames, such as SillyTavern on `localhost` and the vault on `vault.charactervault.app`. Transfers then pass through a small [relay](#relay).

## Send from SillyTavern

You start these yourself, so SillyTavern doesn't ask for approval. If the vault is closed, it opens first.

| To send | In SillyTavern | What happens in the vault |
| :--- | :--- | :--- |
| **Character** | Open the character, then **Export → Send to CharacterVault** | Added as a new character every time, with its full-size image and linked lorebook |
| **[Persona](/features/personas)** | **Persona Management → Send to CharacterVault** | Added once, then updated when it changes |
| **Lorebook** | Open it in **World Info** and choose the paper plane | Added once, then updated when it changes |

If you edited the persona or lorebook in the vault since the last transfer, SillyTavern asks before replacing it. A lorebook with the same name counts too, and there you can also choose **Keep both**. Replacing a lorebook saves the old version as a [snapshot](/features/lorebook-vault#snapshots) and updates its linked characters.

## Send from the vault

These buttons appear while SillyTavern is connected. Approve each transfer in your SillyTavern tab.

| To send | In the vault | What happens in SillyTavern |
| :--- | :--- | :--- |
| **Character** | **Export to SillyTavern** in the card's export menu or the editor | Added as a new character. SillyTavern may also ask about its tags. |
| **Persona** | **Send to SillyTavern** on the persona. If it's already linked, choose **Update linked persona** or **Save as new**. | Created, or updated |
| **Lorebook** | **Export to SillyTavern** on the lorebook or in its editor | Added to World Info. If the name is taken, choose **Replace** or **Keep both**. |

::: warning
Replacing a lorebook in SillyTavern overwrites its entries there, and SillyTavern keeps no snapshot. Export a copy first if you may need them.
:::

You can also fetch from SillyTavern without leaving the vault. **Import from SillyTavern** on the **Personas** and **Lorebooks** tabs lets you pick several at once. For characters, open **Companion → Character cards** and choose **Import** to bring in the card that is open in SillyTavern.

## Skip the approvals

**Fast transfers (YOLO)** turns off SillyTavern's approval prompts. It's off by default, and works only when it's on in both places:

- In the vault: **Companion → Transfer approvals**
- In SillyTavern: **Extensions → CharacterVault Companion**

Use it only with a vault you trust. That vault can then read your personas, lorebooks, and the open character, add cards, and add or update personas and lorebooks without asking.

## Phones

**On phones:** works, with limits. Phones put background tabs to sleep, so if a transfer doesn't go through, open the other tab for a moment and try again. For regular use, a computer is more reliable.

- **SillyTavern on the phone itself** (Android, with Termux): open it at `localhost` or `127.0.0.1`.
- **SillyTavern on another computer:** its address must start with `https://`. This is always the case on an iPhone or iPad. An address like `http://192.168.1.5:8000` can't connect.

## Self-hosted vaults

In SillyTavern, open **Extensions → CharacterVault Companion** and put your vault's address in **CharacterVault URL** before you connect. That is usually `http://localhost:3000/`, or `http://localhost:8484/` with Docker. Changing the address ends the current pairing and turns fast transfers off in SillyTavern.

The [relay](#relay) is part of the dev server, the preview server, and the Docker image, so there is nothing to set up. If your vault sits behind a proxy, let WebSockets through on `/companion-room/`. If you host only the built files on a static host, there is no relay, and pairing works only when both apps have the same hostname.

## The relay {#relay}

Browsers keep tabs of different sites apart. When the two apps have different hostnames, transfers go through a small relay at your vault's own address.

- Transfers are encrypted in your browser with a key only your two apps have.
- The relay passes them on. It can't read them and doesn't store them.
- When both apps have the same hostname, such as both on `localhost`, nothing passes through the relay.

## Troubleshooting

| Problem | What to do |
| :--- | :--- |
| No vault tab opened | Allow pop-ups for SillyTavern in your browser, then connect again. |
| The connection timed out | Approve within two minutes. Choose **Connect to CharacterVault** again for a new try. |
| The vault asks for a newer Companion | In SillyTavern, open **Extensions → Manage extensions**, update CharacterVault Companion, and reload. |
| It was connected, now it isn't | Open SillyTavern at the address you paired with. `localhost:8000` and `127.0.0.1:8000` each need their own pairing. |
| "Use the SillyTavern tab that opened first" | Only one SillyTavern tab can be connected. Use the first one, or close it. |
| "Could not reach the Companion relay" | Restart your self-hosted vault. See [Self-hosted vaults](#self-hosted-vaults). |
| "Connect using HTTPS or localhost on both sites" | See [What you need](#what-you-need) and [Phones](#phones). |
| The vault asks you to close a lorebook | Close that lorebook, or the character linked to it, then send again. |
| A persona update failed | Check the persona in SillyTavern first. **View interrupted updates** in the extension's settings lets you download the previous version. |
