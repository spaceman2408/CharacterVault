import { describe, expect, it } from 'vitest';
import { createDefaultDraft } from '../../../src/components/settings/hooks/useSettingsDraft';
import {
  SETTINGS_INDEX,
  highlightParts,
  searchSettings,
} from '../../../src/components/settings/settingsIndex';
import { SETTINGS_TABS } from '../../../src/components/settings/registry';
import type { SettingsDraft } from '../../../src/components/settings/types';

function draftWith(ai: Partial<SettingsDraft['ai']>, rest: Partial<SettingsDraft> = {}): SettingsDraft {
  const base = createDefaultDraft();
  return { ...base, ...rest, ai: { ...base.ai, ...ai } };
}

const OPENROUTER = 'https://openrouter.ai/api/v1';
const NANO = 'https://nano-gpt.com/api/v1';

const ids = (query: string, draft = createDefaultDraft()) =>
  searchSettings(query, draft).map((hit) => hit.entry.id);

describe('settings index', () => {
  it('has unique ids and only known sections', () => {
    const seen = new Set<string>();
    const sections = new Set(SETTINGS_TABS.map((tab) => tab.id));
    for (const entry of SETTINGS_INDEX) {
      expect(seen.has(entry.id), entry.id).toBe(false);
      seen.add(entry.id);
      expect(sections.has(entry.section), entry.section).toBe(true);
    }
  });

  it('points every group at a sidebar group link', () => {
    for (const tab of SETTINGS_TABS) {
      const draftOr = draftWith({ baseUrl: OPENROUTER });
      const draftNano = draftWith({ baseUrl: NANO });
      const links = new Set(
        [draftOr, draftNano].flatMap((d) =>
          (typeof tab.groups === 'function' ? tab.groups(d) : (tab.groups ?? [])).map((g) => g.id)
        )
      );
      if (links.size === 0) continue;
      for (const entry of SETTINGS_INDEX.filter((e) => e.section === tab.id)) {
        expect(links.has(entry.groupId), `${entry.id} → ${entry.groupId}`).toBe(true);
      }
    }
  });
});

describe('searchSettings', () => {
  it('returns nothing for a blank query', () => {
    expect(searchSettings('   ', createDefaultDraft())).toEqual([]);
  });

  it('matches labels case-insensitively', () => {
    expect(ids('TEMPERATURE')).toContain('sampler-temperature');
  });

  it('matches keywords and descriptions', () => {
    expect(ids('privacy')).toEqual(
      expect.arrayContaining(['ai-or-no-training', 'ai-or-zdr', 'editor-remote-warning'])
    );
    expect(ids('secret')).toContain('ai-api-key-row');
  });

  it('needs every word to match', () => {
    expect(ids('reasoning effort')).toContain('ai-reasoning-effort-row');
    expect(ids('reasoning effort')).not.toContain('ai-show-reasoning');
  });

  it('puts label matches before description matches', () => {
    expect(ids('top p')[0]).toBe('sampler-top-p');
    expect(ids('top p')).toContain('sampler-quick');
  });

  it('matches the group name', () => {
    expect(ids('openrouter free')).toEqual(['ai-or-free']);
  });
});

describe('when conditions', () => {
  const visibility = (query: string, id: string, draft: SettingsDraft) =>
    searchSettings(query, draft).find((hit) => hit.entry.id === id)?.visibility;

  it('hides OpenRouter options on other endpoints, with a reason', () => {
    expect(visibility('zero data', 'ai-or-zdr', draftWith({ baseUrl: NANO }))).toEqual({
      shown: false,
      why: 'Shown with OpenRouter',
    });
    expect(visibility('zero data', 'ai-or-zdr', draftWith({ baseUrl: OPENROUTER }))).toEqual({
      shown: true,
    });
  });

  it('shows NanoGPT options only on Nano-GPT', () => {
    expect(visibility('pay-as-you-go', 'ai-nano-paygo', draftWith({ baseUrl: NANO }))?.shown).toBe(true);
    expect(visibility('pay-as-you-go', 'ai-nano-paygo', draftWith({ baseUrl: OPENROUTER }))?.shown).toBe(false);
  });

  it('shows reasoning effort only while reasoning is on', () => {
    expect(visibility('effort', 'ai-reasoning-effort-row', draftWith({ enableReasoning: false }))).toEqual({
      shown: false,
      why: 'Shown while Reasoning is on',
    });
    expect(visibility('effort', 'ai-reasoning-effort-row', draftWith({ enableReasoning: true }))?.shown).toBe(true);
  });

  it('shows the custom context field only for a custom length', () => {
    const base = createDefaultDraft();
    const custom = { ...base, sampler: { ...base.sampler, contextLength: 50000 } };
    expect(visibility('custom context', 'sampler-context-custom', base)?.shown).toBe(false);
    expect(visibility('custom context', 'sampler-context-custom', custom)?.shown).toBe(true);
  });
});

describe('highlightParts', () => {
  it('marks each query word without changing the text', () => {
    const parts = highlightParts('Zero data retention only', 'data only');
    expect(parts.map((p) => p.text).join('')).toBe('Zero data retention only');
    expect(parts.filter((p) => p.hit).map((p) => p.text)).toEqual(['data', 'only']);
  });

  it('is case-insensitive and keeps the original case', () => {
    expect(highlightParts('Top P', 'top')).toEqual([
      { text: 'Top', hit: true },
      { text: ' P', hit: false },
    ]);
  });

  it('merges overlapping words into one run', () => {
    expect(highlightParts('streaming', 'stream eam')).toEqual([
      { text: 'stream', hit: true },
      { text: 'ing', hit: false },
    ]);
  });

  it('returns the whole text unmarked for a blank query', () => {
    expect(highlightParts('Model', '  ')).toEqual([{ text: 'Model', hit: false }]);
  });
});
