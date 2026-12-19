import { describe, expect, it } from 'vitest';
import {
  addSavedPreset,
  applySavedPreset,
  defaultPresetLabel,
  findSavedPreset,
  isPresetUrl,
  rememberModelForUrl,
  removeSavedPreset,
  suggestPresetLabel,
} from '../../../src/components/settings/config/aiBaseUrlPresets';
import { DEFAULT_SETTINGS } from '../../../src/db/characterTypes';

const MINE = 'https://my.host/v1';
const OPENROUTER = 'https://openrouter.ai/api/v1';
const saved = [{ label: 'Mine', baseUrl: MINE }];

describe('saved base URL presets', () => {
  it('treats saved URLs as presets only when the list is given', () => {
    expect(isPresetUrl('https://nano-gpt.com/api/v1/')).toBe(true);
    expect(isPresetUrl(MINE)).toBe(false);
    expect(isPresetUrl(`${MINE}/`, saved)).toBe(true);
    expect(isPresetUrl('', saved)).toBe(false);
  });

  it('finds the preset pinned to the current model before one that pins none', () => {
    const list = [
      { label: 'Mine', baseUrl: MINE },
      { label: 'Mine · big', baseUrl: MINE, modelId: 'big' },
    ];
    expect(findSavedPreset(list, ` ${MINE}/ `, 'big')?.label).toBe('Mine · big');
    expect(findSavedPreset(list, MINE, 'other')?.label).toBe('Mine');
    expect(findSavedPreset(list, MINE)?.label).toBe('Mine');
    expect(findSavedPreset([list[1]], MINE, 'other')).toBeUndefined();
    expect(findSavedPreset(undefined, MINE)).toBeUndefined();
  });

  it('adds with a trimmed name, falling back to the endpoint and model', () => {
    expect(addSavedPreset([], '  Mine ', `${MINE}/`)).toEqual(saved);
    expect(addSavedPreset(undefined, ' ', MINE)).toEqual([{ label: 'my.host', baseUrl: MINE }]);
    expect(addSavedPreset(undefined, '', OPENROUTER, 'moonshotai/kimi-k3')).toEqual([
      { label: 'OpenRouter · kimi-k3', baseUrl: OPENROUTER, modelId: 'moonshotai/kimi-k3' },
    ]);
  });

  it('keeps one preset per URL and model, so an endpoint can have several', () => {
    const one = addSavedPreset([], 'Kimi', OPENROUTER, 'moonshotai/kimi-k3');
    const two = addSavedPreset(one, 'GLM', OPENROUTER, 'z-ai/glm-5.3');
    expect(two).toHaveLength(2);
    expect(addSavedPreset(two, 'Again', `${OPENROUTER}/`, 'z-ai/glm-5.3')).toBe(two);
  });

  it('does not add an empty URL or a built-in URL without a model', () => {
    expect(addSavedPreset(saved, 'Again', MINE)).toBe(saved);
    expect(addSavedPreset(saved, 'Nano', 'https://nano-gpt.com/api/v1')).toBe(saved);
    expect(addSavedPreset(saved, 'Blank', '  ', 'some-model')).toBe(saved);
  });

  it('removes only the preset with that URL and model', () => {
    const list = [
      { label: 'Kimi', baseUrl: OPENROUTER, modelId: 'moonshotai/kimi-k3' },
      { label: 'GLM', baseUrl: OPENROUTER, modelId: 'z-ai/glm-5.3' },
    ];
    expect(removeSavedPreset(list, { label: '', baseUrl: `${OPENROUTER}/`, modelId: 'z-ai/glm-5.3' }))
      .toEqual([list[0]]);
    expect(removeSavedPreset(list, { label: '', baseUrl: OPENROUTER })).toEqual(list);
  });

  it('remembers a model for its URL unless a saved preset pins that pair', () => {
    const list = [{ label: 'OR · kimi', baseUrl: OPENROUTER, modelId: 'kimi' }];
    const map = { [OPENROUTER]: 'glm' };
    expect(rememberModelForUrl(map, list, `${OPENROUTER}/`, 'kimi')).toEqual(map);
    expect(rememberModelForUrl(map, list, OPENROUTER, 'deepseek')).toEqual({ [OPENROUTER]: 'deepseek' });
    expect(rememberModelForUrl(map, saved, MINE, 'any')).toEqual({ ...map, [MINE]: 'any' });
    expect(rememberModelForUrl(map, list, OPENROUTER, '')).toEqual(map);
  });

  it('labels a URL by its host, or the URL itself when it does not parse', () => {
    expect(defaultPresetLabel('http://127.0.0.1:4599/char/v1')).toBe('127.0.0.1:4599');
    expect(defaultPresetLabel('not a url')).toBe('not a url');
    expect(suggestPresetLabel(MINE, 'org/model-x')).toBe('my.host · model-x');
  });
});

describe('switching to a saved preset outside the panel', () => {
  const ai = {
    ...DEFAULT_SETTINGS.ai,
    baseUrl: OPENROUTER,
    apiKey: 'or-key',
    modelId: 'or/model',
    customBaseUrlPresets: [{ label: 'Mine', baseUrl: MINE, modelId: 'local-model' }, { label: 'OR', baseUrl: OPENROUTER }],
    apiKeysByBaseUrl: { [OPENROUTER]: 'or-key', [MINE]: 'mine-key' },
    modelIdsByBaseUrl: { [OPENROUTER]: 'or/model', [MINE]: 'old-model' },
    availableModels: [{ id: 'or/model', name: 'OR model' }],
    enableReasoning: true,
    reasoningEffort: 'high' as const,
  };

  it("takes that URL's key and the preset's model, and keeps everything else", () => {
    const next = applySavedPreset(ai, ai.customBaseUrlPresets[0]);
    expect(next).toMatchObject({ baseUrl: MINE, apiKey: 'mine-key', modelId: 'local-model', availableModels: [] });
    expect(next.enableReasoning).toBe(true);
    expect(next.reasoningEffort).toBe('high');
  });

  it("falls back to the URL's remembered model when the preset pins none", () => {
    const next = applySavedPreset({ ...ai, baseUrl: MINE, apiKey: 'mine-key', modelId: 'x' }, ai.customBaseUrlPresets[1]);
    expect(next).toMatchObject({ baseUrl: OPENROUTER, apiKey: 'or-key', modelId: 'or/model' });
  });
});
