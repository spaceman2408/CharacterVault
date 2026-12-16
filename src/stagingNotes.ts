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
export const STAGING_VERSION = 'v1.11.2 staging 5';

/** One short line per thing you want testers to try. */
export const STAGING_TEST_NOTES: string[] = [
  'AI Agent: after a run, open the info button (i) on the last reply. "Run so far" shows the requests, input, cached and output tokens and, on OpenRouter or NanoGPT, the cost of the whole run.',
  'Orion on NanoGPT: open the info button (i) on a reply to see what it cost. Stop a reply early and no cost line is shown.',
  'Settings → AI Config on OpenRouter or NanoGPT: turn off Enable reasoning and chat with a model that thinks by default (e.g. DeepSeek V4.1 Flash, or its :thinking version on NanoGPT). Replies come back without a thinking section. Models that always think (Kimi K3.1 Pro, Claude Opus 5.5) still answer normally.',
  'Settings → AI Config on NanoGPT: the NanoGPT Account card shows your balance and subscription without jumping the settings below while it loads. Usage ↗ in its header opens your NanoGPT usage page.',
  'NanoGPT with a subscription: turn on Subscription models only. The Provider picker grays out and your subscription picks the provider. Also turn on Pay-as-you-go billing and the picker works again, with your saved provider.',
  'Sign in with NanoGPT: the approval screen now also asks to read your balance and usage. After you allow it, the NanoGPT Account card loads both.',
  'Settings → AI Config → Model: search with words in any order, e.g. "deepseek 4" or "flash thinking 4.1". Click Fetch models once and the list is sorted by model name, so the same model from different makers sits together.',
  'Vault: click Select next to the sort buttons, pick cards and use the bar at the bottom to favorite, tag, export as one ZIP, or delete them together. Shift-click selects a range, Esc leaves selection. Works on Characters and Lorebooks.',
  'Vault: click tags in the row under the toolbar to show only cards with all of them. Clicking a tag on a card adds it too. Clear resets.',
  'Vault → Lorebooks now works like Characters: star a book to pin it to the top, sort by Name, Recent or Created, and use Continue. Favorites come back when you restore a full backup.',
  'Lorebook → Options on an entry: settings are grouped into cards with a one-line summary each, two columns when there is room. On a phone Options opens full screen and the cards fold to their summary. Pick another entry and Options stays open.',
  'Lorebook → Options → Timing: set Sticky, Cooldown and Delay in messages, as in SillyTavern. They are kept in SillyTavern JSON and card exports.',
  'Lorebook: click Select next to the search box, tick entries, set On, Off or a number for the settings you want to change, then click Apply. Nothing changes until Apply, and Discard clears it. Duplicate and Delete work on the whole selection. On a phone, tap Edit N entries.',
  'Lorebook entry header: a linked library book and an entry with changed Options now show as a blue button instead of a dot. In a narrow pane the buttons shrink to icons so the title and token count stay readable.',
];
