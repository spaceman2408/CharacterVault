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
export const STAGING_VERSION = 'v2.0.0 staging 1';

/** One short line per thing you want testers to try. */
export const STAGING_TEST_NOTES: string[] = [
  'Start here: make a full backup of your real vault on vault.charactervault.app, then restore it here with Import. Check that your cards, lorebooks, tags and settings came across. Your real vault is not touched.',
  "Chat: click the chat bubble on a character's card. Swipe, edit, branch from a message, and open Branches to see the tree. Try a character with a lorebook.",
  'Personas: make one in the new Personas tab, use it in a chat, then lock a different one to another chat.',
  'Vega (the Agent, renamed): start a run on a card, then go back to the library or open something else. He keeps working and tells you when he is done. Also ask him to change a different card or lorebook.',
  'SillyTavern Companion: click Companion beside the library tabs and follow the guide. In SillyTavern, set CharacterVault URL to https://staging.charactervault.app/ before you connect. Use cards and personas you can afford to lose.',
  "Settings: everything is in one dialog with a sidebar and search. Tell us if you can't find something you used in 1.12.",
  'Themes: there are ten. Try a few under Settings, and look for text that is hard to read.',
  'On a phone, Android most of all: chat with the keyboard open, run Vega with the screen locked, and pan and pinch the branch tree.',
  'Known on iPhone: a small gap can show above the keyboard. Scroll a little to close it.',
];
