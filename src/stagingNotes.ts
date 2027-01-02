/**
 * Staging tester notes.
 *
 * This file drives the popup shown on staging.charactervault.app.
 * To post new notes: update STAGING_VERSION and STAGING_TEST_NOTES,
 * then push to staging. Each tester sees the popup once per version
 * and can reopen it with the floating flask button.
 *
 * Production builds never render these notes.
 */

/** Host that renders the tester notes popup. */
export const STAGING_HOST = 'staging.charactervault.app';

const PREVIEW_PARAM = 'stagingNotes';

export function isStagingHost(hostname: string, search = '', hash = ''): boolean {
  if (hostname === STAGING_HOST) return true;
  return search.includes(PREVIEW_PARAM) || hash.includes(PREVIEW_PARAM);
}

export function shouldShowStagingNotes(seenVersion: string | null, version: string): boolean {
  return seenVersion !== version;
}

/** Bump this every time you post new notes so testers see the popup again. */
export const STAGING_VERSION = 'v2.1.0 staging 2';

/** One short line per thing you want testers to try. */
export const STAGING_TEST_NOTES: string[] = [
  'Vega: send him a message while he works. It waits as Queued above the message box, where you can send it now, edit it or remove it. Otherwise it goes in when he finishes.',
  'Vega in a chat: talk to a character with a lorebook, then click him after a reply. New lore lists the entries that came in and why. Click one to open it.',
  'Vega himself: click him, click him three times fast, type for a while, then leave him alone. Tell us if a move looks jerky or gets cut short, or if he is distracting.',
  'Chat: click Characters at the top left to switch characters without leaving the chat. On a phone, tap the chat name, then Switch character. Library, the house icon, goes straight back to your cards.',
  'Chat: delete a swipe, then click Undo. It should come back where it was.',
  'Chat: start a new chat and send a message. The chat should be named after that message. Chats you name yourself should keep their name.',
  'Library: card pictures should be sharp. They can look soft for a moment the first time a card shows. Tell us if scrolling a big library feels slow.',
  'Two cards with the same name? Open one, go to Name and fill in Vault label. It shows in the library and in the Characters panel, and is never exported.',
  'Impersonate: type what you want to do in the message box, then click the mask. It should write as you, not as the character. Tell us which model you used if it gets that wrong.',
  "Pick a separate model for guides and Impersonate in Settings → Chat → Guides. Normal replies should keep using the chat's own model.",
  'Continue: click it on the latest reply. It should carry on from where the reply stopped, without repeating it.',
  'Edit a long message near the bottom of a chat. The message should stay in view, and the chat should not jump while you type.',
  'While a message or summary is being edited, Send and everything else that generates should be off until you save or cancel.',
  'Recover text should list only what you typed, not what Impersonate wrote. Text saved there before this update stays.',
];
