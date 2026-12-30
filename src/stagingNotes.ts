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
export const STAGING_VERSION = 'v2.1.0 staging 1';

/** One short line per thing you want testers to try. */
export const STAGING_TEST_NOTES: string[] = [
  'Impersonate: type what you want to do in the message box, then click the mask. It should write as you, not as the character. Tell us which model you used if it gets that wrong.',
  "Pick a separate model for guides and Impersonate in Settings → Chat → Guides. Normal replies should keep using the chat's own model.",
  'Continue: click it on the latest reply. It should carry on from where the reply stopped, without repeating it.',
  'Edit a long message near the bottom of a chat. The message should stay in view, and the chat should not jump while you type.',
  'While a message or summary is being edited, Send and everything else that generates should be off until you save or cancel.',
  'Recover text should list only what you typed, not what Impersonate wrote. Text saved there before this update stays.',
];
