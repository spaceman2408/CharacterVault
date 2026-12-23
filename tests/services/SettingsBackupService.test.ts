import { describe, expect, it } from 'vitest';
import {
  DEFAULT_MACRO_HIGHLIGHT_SETTINGS,
  DEFAULT_ROLEPLAY_HIGHLIGHT_SETTINGS,
  DEFAULT_SETTINGS,
  DEFAULT_STUDIO_SETTINGS,
  normalizeToolbarConfig,
  DEFAULT_PERSONA_AGENT,
  type CharacterVaultSettings,
} from '../../src/db/characterTypes';
import {
  applyBackupToDraft,
  buildBackupFilename,
  buildSettingsBackup,
  parseSettingsBackup,
  withoutPersonas,
  type BackupDraftTarget,
} from '../../src/services/SettingsBackupService';
import { normalizeChatSettings } from '../../src/services/chat/chatPresets';

function makeSaved(): CharacterVaultSettings {
  return {
    id: 'app-settings',
    ui: {
      theme: 'dark',
      editorFontSize: 16,
      sidebarWidth: 280,
      showLuckyVortex: true,
      spellcheck: { enabled: true, language: 'en', ignoredWords: ['foo'], customWords: [] },
    },
    ai: {
      ...DEFAULT_SETTINGS.ai,
      baseUrl: 'https://example.com/v1',
      apiKey: 'sk-live',
      apiKeysByBaseUrl: { 'https://example.com/v1': 'sk-live' },
      modelId: 'model-a',
      availableModels: [{ id: 'model-a', name: 'A' }],
    },
    sampler: { ...DEFAULT_SETTINGS.sampler },
    prompts: { ...DEFAULT_SETTINGS.prompts },
    promptModels: {},
    studio: { ...DEFAULT_STUDIO_SETTINGS },
    sectionOrder: ['name', 'description'],
    hiddenSections: ['tags'],
    contextSectionIds: ['description'],
    version: 1,
  };
}

function makeDraft(): BackupDraftTarget {
  return {
    ai: { ...DEFAULT_SETTINGS.ai, apiKey: 'sk-draft', apiKeysByBaseUrl: { 'https://x/v1': 'sk-draft' } },
    sampler: { ...DEFAULT_SETTINGS.sampler },
    prompts: { ...DEFAULT_SETTINGS.prompts },
    promptModels: {},
    toolbar: normalizeToolbarConfig(undefined),
    agentModel: undefined,
    showLuckyVortex: true,
    editorFontSize: 16,
    markdownImageOpenLinks: true,
    defaultChatPanel: 'orion',
    requireAgentReview: false,
    agentKeepEdits: false,
    agentSkillsEnabled: true,
    personaAgent: DEFAULT_PERSONA_AGENT,
    agentSkills: [],
    creatorNotesRemoteWarning: true,
    exportChecklist: true,
    roleplayHighlight: { ...DEFAULT_ROLEPLAY_HIGHLIGHT_SETTINGS },
    macroHighlight: { ...DEFAULT_MACRO_HIGHLIGHT_SETTINGS },
    macroAutoConvert: true,
    spellcheckEnabled: true,
    spellcheckLanguage: 'en',
    spellcheckIgnoredWords: [],
    spellcheckCustomWords: [],
    sectionOrder: [],
    hiddenSections: [],
    contextSectionIds: [],
    studioFavorites: [],
    studio: { ...DEFAULT_STUDIO_SETTINGS },
    chat: normalizeChatSettings(undefined),
  };
}

describe('buildSettingsBackup', () => {
  it('strips API keys by default', () => {
    const file = buildSettingsBackup(makeSaved(), false);
    expect(file.includeKeys).toBe(false);
    expect(file.settings.ai.apiKey).toBe('');
    expect(file.settings.ai.apiKeysByBaseUrl).toEqual({});
    expect(file.settings.ai.baseUrl).toBe('https://example.com/v1');
    expect(file.settings.ai.modelId).toBe('model-a');
  });

  it('keeps API keys when requested', () => {
    const file = buildSettingsBackup(makeSaved(), true);
    expect(file.includeKeys).toBe(true);
    expect(file.settings.ai.apiKey).toBe('sk-live');
    expect(file.settings.ai.apiKeysByBaseUrl).toEqual({ 'https://example.com/v1': 'sk-live' });
  });

  it('never carries the ephemeral model catalog', () => {
    const file = buildSettingsBackup(makeSaved(), true);
    expect(file.settings.ai.availableModels).toEqual([]);
  });
});

describe('parseSettingsBackup', () => {
  it('rejects files that are not settings backups', () => {
    expect(() => parseSettingsBackup(null)).toThrow();
    expect(() => parseSettingsBackup({ kind: 'other', version: 1, settings: {} })).toThrow();
    expect(() => parseSettingsBackup({ kind: 'charactervault-settings', version: 1 })).toThrow();
  });

  it('rejects unsupported versions', () => {
    expect(() =>
      parseSettingsBackup({ kind: 'charactervault-settings', version: 99, settings: {} })
    ).toThrow(/version/i);
  });

  it('fills defaults for partial payloads', () => {
    const file = parseSettingsBackup({
      kind: 'charactervault-settings',
      version: 1,
      settings: { sampler: { temperature: 'hot' } },
    });
    expect(file.settings.sampler.temperature).toBe(DEFAULT_SETTINGS.sampler.temperature);
    expect(file.settings.prompts.expand).toBe(DEFAULT_SETTINGS.prompts.expand);
    expect(file.settings.agentModel).toBeNull();
  });

  it('clamps sampler bounds and drops unknown sections', () => {
    const file = parseSettingsBackup({
      kind: 'charactervault-settings',
      version: 1,
      settings: {
        sampler: { contextLength: 999_999_999, maxTokens: 99999 },
        sectionOrder: ['name', 'nope'],
        hiddenSections: ['tags', 'nope'],
      },
    });
    expect(file.settings.sampler.contextLength).toBeLessThanOrEqual(1_000_000);
    expect(file.settings.sampler.maxTokens).toBeLessThanOrEqual(16_384);
    expect(file.settings.sectionOrder).toContain('name');
    expect(file.settings.sectionOrder).not.toContain('nope');
    expect(file.settings.hiddenSections).toEqual(['tags']);
  });

  it('round-trips through JSON', () => {
    const built = buildSettingsBackup(makeSaved(), true, [{ category: 'mood', tag: 'brooding' }]);
    const parsed = parseSettingsBackup(JSON.parse(JSON.stringify(built)));
    expect(parsed.settings.ai.apiKey).toBe('sk-live');
    expect(parsed.settings.ui.theme).toBe('dark');
    expect(parsed.settings.studioFavorites).toEqual([{ category: 'mood', tag: 'brooding' }]);
  });

  it('keeps OpenRouter routing options and drops an unknown host priority', () => {
    const openRouter = {
      providerByModelId: { 'deepseek/deepseek-chat-v3.1': 'deepinfra/fp4', bad: 3 },
      pinnedHostOnly: true,
      sort: 'latency',
      denyDataCollection: true,
      zdrOnly: 'yes',
      minQuantization: 'fp8',
      hideUnknownQuant: true,
      freeModelsOnly: true,
      exactoForAgent: true,
    };
    const file = parseSettingsBackup({
      kind: 'charactervault-settings',
      version: 1,
      settings: { ai: { openRouter } },
    });
    expect(file.settings.ai.openRouter).toEqual({
      providerByModelId: { 'deepseek/deepseek-chat-v3.1': 'deepinfra/fp4' },
      pinnedHostOnly: true,
      sort: 'latency',
      denyDataCollection: true,
      zdrOnly: false,
      minQuantization: 'fp8',
      hideUnknownQuant: true,
      freeModelsOnly: true,
      exactoForAgent: true,
    });

    const unknownSort = parseSettingsBackup({
      kind: 'charactervault-settings',
      version: 1,
      settings: { ai: { openRouter: { ...openRouter, sort: 'random' } } },
    });
    expect(unknownSort.settings.ai.openRouter?.sort).toBeUndefined();

    const unknownQuant = parseSettingsBackup({
      kind: 'charactervault-settings',
      version: 1,
      settings: { ai: { openRouter: { ...openRouter, minQuantization: 'int2' } } },
    });
    expect(unknownQuant.settings.ai.openRouter?.minQuantization).toBeUndefined();
  });

  it('keeps saved base URL presets and drops malformed or duplicate ones', () => {
    const file = parseSettingsBackup({
      kind: 'charactervault-settings',
      version: 1,
      settings: {
        ai: {
          customBaseUrlPresets: [
            { label: ' Mine ', baseUrl: 'https://my.host/v1/' },
            { label: 'Copy', baseUrl: 'https://my.host/v1' },
            { label: 'Mine · big', baseUrl: 'https://my.host/v1', modelId: ' big ' },
            { label: 'Copy · big', baseUrl: 'https://my.host/v1/', modelId: 'big' },
            { label: '', baseUrl: 'https://other.host/v1', modelId: 7 },
            { label: 'No URL' },
            { label: 'Blank', baseUrl: '   ' },
            'junk',
          ],
        },
      },
    });
    expect(file.settings.ai.customBaseUrlPresets).toEqual([
      { label: 'Mine', baseUrl: 'https://my.host/v1' },
      { label: 'Mine · big', baseUrl: 'https://my.host/v1', modelId: 'big' },
      { label: 'other.host', baseUrl: 'https://other.host/v1' },
    ]);

    const missing = parseSettingsBackup({ kind: 'charactervault-settings', version: 1, settings: {} });
    expect(missing.settings.ai.customBaseUrlPresets).toEqual([]);
  });

  it('drops invalid and duplicate favorite refs', () => {
    const file = parseSettingsBackup({
      kind: 'charactervault-settings',
      version: 1,
      settings: {
        studioFavorites: [
          { category: 'mood', tag: 'brooding' },
          { category: 'mood', tag: 'brooding' },
          { category: '', tag: 'empty' },
          { category: 'mood' },
          'nope',
        ],
      },
    });
    expect(file.settings.studioFavorites).toEqual([{ category: 'mood', tag: 'brooding' }]);
  });
});

describe('applyBackupToDraft', () => {
  it('preserves existing keys when the backup has none', () => {
    const backup = buildSettingsBackup(makeSaved(), false);
    const next = applyBackupToDraft(makeDraft(), backup);
    expect(next.ai.apiKeysByBaseUrl).toEqual({ 'https://x/v1': 'sk-draft' });
    expect(next.ai.modelId).toBe('model-a');
  });

  it('does not carry the current key over to a different backup URL', () => {
    const backup = buildSettingsBackup(makeSaved(), false);
    const draft = makeDraft();
    draft.ai.baseUrl = 'https://x/v1';
    draft.ai.availableModels = [{ id: 'x-model', name: 'X' }];
    const next = applyBackupToDraft(draft, backup);
    expect(next.ai.baseUrl).toBe('https://example.com/v1');
    expect(next.ai.apiKey).toBe('');
    expect(next.ai.availableModels).toEqual([]);
  });

  it('uses the stored key for the backup URL when the backup has none', () => {
    const backup = buildSettingsBackup(makeSaved(), false);
    const draft = makeDraft();
    draft.ai.baseUrl = 'https://x/v1';
    draft.ai.apiKeysByBaseUrl = {
      'https://x/v1': 'sk-draft',
      'https://example.com/v1': 'sk-example',
    };
    const next = applyBackupToDraft(draft, backup);
    expect(next.ai.apiKey).toBe('sk-example');
    expect(next.ai.apiKeysByBaseUrl).toEqual(draft.ai.apiKeysByBaseUrl);
  });

  it('keeps the model list when the backup URL matches', () => {
    const backup = buildSettingsBackup(makeSaved(), false);
    const draft = makeDraft();
    draft.ai.baseUrl = 'https://example.com/v1/';
    draft.ai.availableModels = [{ id: 'model-a', name: 'A' }];
    const next = applyBackupToDraft(draft, backup);
    expect(next.ai.availableModels).toEqual([{ id: 'model-a', name: 'A' }]);
  });

  it('overwrites keys when the backup includes them', () => {
    const backup = buildSettingsBackup(makeSaved(), true);
    const next = applyBackupToDraft(makeDraft(), backup);
    expect(next.ai.apiKey).toBe('sk-live');
  });

  it('restores the editor font size, clamped to the editor range', () => {
    const saved = makeSaved();
    saved.ui.editorFontSize = 20;
    expect(applyBackupToDraft(makeDraft(), buildSettingsBackup(saved, false)).editorFontSize).toBe(20);
    saved.ui.editorFontSize = 400;
    expect(applyBackupToDraft(makeDraft(), buildSettingsBackup(saved, false)).editorFontSize).toBe(32);
  });

  it('maps backup sections onto the draft', () => {
    const backup = buildSettingsBackup(makeSaved(), false, [{ category: 'mood', tag: 'brooding' }]);
    const next = applyBackupToDraft(makeDraft(), backup);
    expect(next.hiddenSections).toEqual(['tags']);
    expect(next.contextSectionIds).toEqual(['description']);
    expect(next.spellcheckIgnoredWords).toEqual(['foo']);
    expect(next.studioFavorites).toEqual([{ category: 'mood', tag: 'brooding' }]);
    expect(next.agentModel).toBeUndefined();
  });

  it('round-trips persona preferences and defaults invalid targets to Compact settings', () => {
    const saved = makeSaved();
    saved.ui.personaAgent = { length: 'custom', customTokens: 85, skillId: 'tone' };
    const file = buildSettingsBackup(saved, false);
    expect(applyBackupToDraft(makeDraft(), parseSettingsBackup(file)).personaAgent).toEqual(saved.ui.personaAgent);
    const ui = { personaAgent: { length: 'unknown', customTokens: -5 } };
    expect(parseSettingsBackup({ ...file, settings: { ...file.settings, ui } }).settings.ui.personaAgent)
      .toEqual(DEFAULT_PERSONA_AGENT);
  });

  it('keeps agent edits off unless the backup turned them on', () => {
    expect(applyBackupToDraft(makeDraft(), buildSettingsBackup(makeSaved(), false)).agentKeepEdits).toBe(
      false,
    );
    const saved = makeSaved();
    saved.ui.agentKeepEdits = true;
    const file = parseSettingsBackup(JSON.parse(JSON.stringify(buildSettingsBackup(saved, false))));
    expect(file.settings.ui.agentKeepEdits).toBe(true);
    expect(applyBackupToDraft(makeDraft(), file).agentKeepEdits).toBe(true);
  });

  it('reads a non-boolean agentKeepEdits as off', () => {
    const file = parseSettingsBackup({
      kind: 'charactervault-settings',
      version: 1,
      settings: { ui: { agentKeepEdits: 'yes' } },
    });
    expect(file.settings.ui.agentKeepEdits).toBe(false);
  });
});

describe('toolbar backup', () => {
  const pirate = { id: 'custom:pirate', label: 'Pirate', icon: '🏴', color: '#0891b2', prompt: 'Yarr: ${text}' };

  function makeSavedWithToolbar() {
    const saved = makeSaved();
    saved.toolbar = { order: ['instruct', 'custom:pirate', 'expand'], customOps: [pirate] };
    saved.promptModels = {
      'custom:pirate': { baseUrl: 'https://example.com/v1', modelId: 'model-a' },
    };
    return saved;
  }

  it('round-trips custom buttons, order, and bindings', () => {
    const built = buildSettingsBackup(makeSavedWithToolbar(), true);
    const parsed = parseSettingsBackup(JSON.parse(JSON.stringify(built)));
    expect(parsed.settings.toolbar.order).toEqual(['instruct', 'custom:pirate', 'expand']);
    expect(parsed.settings.toolbar.customOps).toEqual([pirate]);
    expect(parsed.settings.promptModels['custom:pirate']).toEqual({
      baseUrl: 'https://example.com/v1',
      modelId: 'model-a',
    });
    const next = applyBackupToDraft(makeDraft(), parsed);
    expect(next.toolbar.order).toContain('custom:pirate');
    expect(next.toolbar.customOps).toEqual([pirate]);
  });

  it('falls back to defaults when the backup has no toolbar', () => {
    const file = parseSettingsBackup({
      kind: 'charactervault-settings',
      version: 1,
      settings: {},
    });
    expect(file.settings.toolbar.order).toContain('instruct');
    expect(file.settings.toolbar.customOps).toEqual([]);
  });

  it('drops malformed customs and prunes orphaned bindings', () => {
    const file = parseSettingsBackup({
      kind: 'charactervault-settings',
      version: 1,
      settings: {
        toolbar: {
          order: ['instruct', 'custom:bad', 'custom:pirate'],
          customOps: [
            { id: 'custom:bad', label: 'Bad', icon: '✨', prompt: 'missing placeholder' },
            pirate,
          ],
        },
        promptModels: {
          'custom:bad': { baseUrl: 'https://example.com/v1', modelId: 'm' },
          'custom:pirate': { baseUrl: 'https://example.com/v1', modelId: 'm' },
        },
      },
    });
    expect(file.settings.toolbar.customOps).toEqual([pirate]);
    expect(file.settings.toolbar.order).not.toContain('custom:bad');
    expect(file.settings.promptModels['custom:bad']).toBeUndefined();
    expect(file.settings.promptModels['custom:pirate']).toBeDefined();
  });
});

describe('buildBackupFilename', () => {
  it('embeds the date', () => {
    expect(buildBackupFilename(new Date('2026-09-05T12:00:00Z'))).toBe(
      'charactervault-settings-2026-09-05.json'
    );
  });
});

describe('chat settings in the settings backup', () => {
  const chat = normalizeChatSettings({
    presets: [{ id: 'p1', name: 'Spicy', postHistoryPrompt: 'Be spicy.' }],
    activePresetId: 'p1',
    persona: { name: 'Sam', description: 'A deckhand.' },
  });

  it('builds vault backups with the chat presets and persona', () => {
    const file = buildSettingsBackup({ ...makeSaved(), chat }, false);
    expect(file.settings.chat?.presets.map((p) => p.name)).toEqual(['Spicy']);
    expect(file.settings.chat?.persona).toEqual({ name: 'Sam', description: 'A deckhand.' });
  });

  it('leaves personas and portraits out of the settings file', () => {
    const withPortrait = normalizeChatSettings({
      ...chat,
      personaLibrary: {
        version: 1,
        activeId: 'sam',
        items: [{ id: 'sam', name: 'Sam', description: 'A deckhand.', avatar: 'data:image/png;base64,b2xk' }],
      },
    });
    const file = withoutPersonas(buildSettingsBackup({ ...makeSaved(), chat: withPortrait }, false));
    expect(file.settings.chat?.presets.map((p) => p.name)).toEqual(['Spicy']);
    expect(file.settings.chat).not.toHaveProperty('persona');
    expect(file.settings.chat).not.toHaveProperty('personaLibrary');
    expect(JSON.stringify(file)).not.toContain('b2xk');
  });

  it.each([
    ['without personas', withoutPersonas],
    ['that has personas', (file: ReturnType<typeof buildSettingsBackup>) => file],
  ])('restores chat settings but keeps the current personas from a file %s', (_label, toFile) => {
    const file = toFile(buildSettingsBackup({ ...makeSaved(), chat }, false));
    const backup = parseSettingsBackup(JSON.parse(JSON.stringify(file)));
    const current = normalizeChatSettings({ persona: { name: 'Mara', description: 'A pilot.' } });
    const next = applyBackupToDraft({ ...makeDraft(), chat: current }, backup);
    expect(next.chat.activePresetId).toBe('p1');
    expect(next.chat.presets[0].postHistoryPrompt).toBe('Be spicy.');
    expect(next.chat.persona).toEqual({ name: 'Mara', description: 'A pilot.' });
    expect(next.chat.personaLibrary).toEqual(current.personaLibrary);
  });

  it('keeps the current chat settings when an older backup has none', () => {
    const file = buildSettingsBackup(makeSaved(), false);
    const { chat: _omitted, ...older } = file.settings;
    void _omitted;
    const draft = { ...makeDraft(), chat };
    const next = applyBackupToDraft(draft, parseSettingsBackup({ ...file, settings: older }));
    expect(next.chat).toBe(chat);
  });
});
