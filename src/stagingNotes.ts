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
export const STAGING_VERSION = 'v1.11.1 staging 3';

/** One short line per thing you want testers to try. */
export const STAGING_TEST_NOTES: string[] = [
  'Export a card you imported (PNG or JSON) and open the file in a text editor: extensions no longer include "character_vault_imported".',
  'Export a card with a non-Latin or accented name (日本, Élodie): the file name keeps those letters instead of underscores. Same for card files inside a Backup ZIP.',
  'Export a card with an empty Version: it stays empty in the file instead of becoming "1.0".',
  'Import a card exported from SillyTavern: Avatar stays empty instead of "none", and Version is no longer filled with the card\'s creation date.',
  'Snapshots: edit a card without saving a snapshot, then restore an older revision (whole card or one section). Your edits are kept as a "Pre-restore save point"; restore it to undo. Same for lorebooks in the Lorebook Vault ("Rollback").',
  'Snapshots: take a snapshot on a card with no image, add an image, then restore Image from that snapshot. The image is removed, and the pre-restore save point brings it back.',
  'Type in any card field (Description, a greeting, Name) and reload or close the tab right away: the text is still there when you reopen the card.',
  'Lorebook: type a key or rename a book in the Lorebook Vault, then reload without clicking out of the field. The key and the new name are kept.',
  'Linked lorebooks: edit a lorebook (in the Vault or on a linked card) and reload right away. After the reload, the other side has the edit too.',
  'Backup: make a lorebook with no entries, take a Backup, then import the ZIP. The empty lorebook restores instead of failing.',
  'Backup: link a lorebook to a card, take a Backup, then import the ZIP. The restored card is linked to the restored lorebook, and edits on either side reach the other.',
  'Backup: name a lorebook with symbols (e.g. "Kingdom: Lore?") or give two books the same name. After restoring a Backup, the names come back unchanged.',
  'Backup: add tags to a lorebook in the Lorebook Vault. After restoring a Backup, the restored lorebook has the same tags.',
  'Backup: add AI Context → Custom notes to a card and a lorebook (one turned off). After restoring a Backup, both notes come back with the same on/off state.',
  'Lorebook: give entries a name and a priority in a lorebook that is not linked to a card, then Export it and import the file (or restore a Backup). The names and priorities are kept.',
];
