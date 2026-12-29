/**
 * @fileoverview Preset OpenAI-compatible API base URLs for AI settings.
 * @module components/settings/config/aiBaseUrlPresets
 */

export {
  normalizeBaseUrl,
  getStoredApiKey,
  getStoredModelId,
  defaultPresetLabel,
} from '../../../utils/aiBaseUrl';

import type { AIConfig, CustomBaseUrlPreset, ReasoningEffort, SamplerSettings } from '../../../db/characterTypes';
import { CONTEXT_LENGTH_PRESETS } from '../../../db/characterTypes';
import {
  defaultPresetLabel,
  getStoredApiKey,
  getStoredModelId,
  normalizeBaseUrl,
} from '../../../utils/aiBaseUrl';

export const SAVED_PRESET_PREFIX = 'saved:';

export interface AIBaseUrlPreset {
  id: string;
  label: string;
  baseUrl: string;
  helper: string;
  keyUrl?: string;
  referralUrl?: string;
  referralPerk?: string;
}

export const AI_BASE_URL_PRESETS: AIBaseUrlPreset[] = [
  {
    id: 'nano-gpt',
    label: 'Nano-GPT',
    baseUrl: 'https://nano-gpt.com/api/v1',
    helper: 'Hosted OpenAI-compatible endpoint.',
    keyUrl: 'https://nano-gpt.com/api',
    referralUrl: 'https://nano-gpt.com/r/6YU364c4',
    referralPerk: 'You get 5% off usage.',
  },
  {
    id: 'synthetic',
    label: 'Synthetic',
    baseUrl: 'https://api.synthetic.new/v1',
    helper:
      'OpenAI-compatible endpoint. Prefer syn: aliases so you always get the latest recommended model.',
    keyUrl: 'https://dev.synthetic.new/docs/api/getting-started',
    referralUrl: 'https://synthetic.new/?referral=eZOSi642hhtJQM7',
    referralPerk: 'You get $10 in subscription credit when you subscribe (does not stack with other offers).',
  },
  {
    id: 'openrouter',
    label: 'OpenRouter',
    baseUrl: 'https://openrouter.ai/api/v1',
    helper:
      'OpenAI-compatible gateway. Use org/model slugs such as openai/gpt-4o.',
    keyUrl: 'https://openrouter.ai/workspaces/default/keys',
  },
  {
    id: 'openai',
    label: 'OpenAI',
    baseUrl: 'https://api.openai.com/v1',
    helper: 'GPT models direct from OpenAI.',
    keyUrl: 'https://platform.openai.com/api-keys',
  },
  {
    id: 'gemini',
    label: 'Google Gemini',
    baseUrl: 'https://generativelanguage.googleapis.com/v1beta/openai',
    helper: 'Gemini models direct from Google. Free tier available.',
    keyUrl: 'https://aistudio.google.com/apikey',
  },
  {
    id: 'minimax',
    label: 'Minimax',
    baseUrl: 'https://api.minimax.io/v1',
    helper: 'OpenAI-compatible endpoint. API keys start with sk-cp.',
    keyUrl: 'https://platform.minimax.io/console/plan',
  },
  {
    id: 'moonshot',
    label: 'Moonshot (Kimi)',
    baseUrl: 'https://api.moonshot.ai/v1',
    helper: 'Kimi models direct from Moonshot. Use a key from the Moonshot platform.',
    keyUrl: 'https://platform.moonshot.ai/console/api-keys',
  },
  {
    id: 'zai',
    label: 'Z.ai (GLM)',
    baseUrl: 'https://api.z.ai/api/paas/v4',
    helper: 'GLM models, pay as you go. On a GLM Coding Plan? Pick Z.ai Coding Plan instead.',
    keyUrl: 'https://z.ai/manage-apikey/apikey-list',
  },
  {
    id: 'zai-coding',
    label: 'Z.ai Coding Plan',
    baseUrl: 'https://api.z.ai/api/coding/paas/v4',
    helper: 'GLM models on your Coding Plan quota. Uses a normal Z.ai API key.',
    keyUrl: 'https://z.ai/manage-apikey/apikey-list',
  },
  {
    id: 'deepseek',
    label: 'DeepSeek',
    baseUrl: 'https://api.deepseek.com/v1',
    helper: 'DeepSeek models direct from DeepSeek.',
    keyUrl: 'https://platform.deepseek.com/api_keys',
  },
  {
    id: 'lmstudio',
    label: 'LM Studio / localhost',
    baseUrl: 'http://127.0.0.1:1234/v1',
    helper: 'Default local endpoint for LM Studio.',
  },
];

/** Model list cache staleness window. */
export const MODEL_CACHE_STALENESS_MS = 10 * 60 * 1000;

export function builtinPresetForUrl(url: string): AIBaseUrlPreset | undefined {
  const normalized = normalizeBaseUrl(url);
  if (!normalized) return undefined;
  return AI_BASE_URL_PRESETS.find((preset) => normalizeBaseUrl(preset.baseUrl) === normalized);
}

/** True for a built-in preset URL, or a saved one when `saved` is given. */
export function isPresetUrl(url: string, saved?: CustomBaseUrlPreset[]): boolean {
  const normalized = normalizeBaseUrl(url);
  return (
    !!builtinPresetForUrl(normalized) ||
    (!!normalized && !!saved?.some((preset) => normalizeBaseUrl(preset.baseUrl) === normalized))
  );
}

/** The saved preset for this URL and model: one pinned to that model first, then one pinning none. */
export function findSavedPreset(
  saved: CustomBaseUrlPreset[] | undefined,
  url: string,
  modelId?: string
): CustomBaseUrlPreset | undefined {
  const normalized = normalizeBaseUrl(url);
  if (!normalized || !saved) return undefined;
  const forUrl = saved.filter((preset) => normalizeBaseUrl(preset.baseUrl) === normalized);
  return (
    forUrl.find((preset) => !!preset.modelId && preset.modelId === modelId) ??
    forUrl.find((preset) => !preset.modelId)
  );
}

/** Skips the write when `url` + `modelId` is a saved preset pinning that model, so the URL keeps its own model. */
export function rememberModelForUrl(
  modelIdsByBaseUrl: Record<string, string> | undefined,
  saved: CustomBaseUrlPreset[] | undefined,
  url: string,
  modelId: string
): Record<string, string> {
  const map = { ...(modelIdsByBaseUrl ?? {}) };
  const normalized = normalizeBaseUrl(url);
  if (!normalized || !modelId) return map;
  if (findSavedPreset(saved, normalized, modelId)?.modelId === modelId) return map;
  map[normalized] = modelId;
  return map;
}

export function suggestPresetLabel(url: string, modelId?: string): string {
  const base = builtinPresetForUrl(url)?.label ?? defaultPresetLabel(url);
  const model = modelId?.trim();
  return model ? `${base} · ${model.split('/').pop()}` : base;
}

function isSamePreset(preset: CustomBaseUrlPreset, url: string, modelId: string): boolean {
  return normalizeBaseUrl(preset.baseUrl) === url && (preset.modelId ?? '') === modelId;
}

/** Unchanged for an empty URL, a built-in URL with no model, or a URL and model already saved. */
export function addSavedPreset(
  saved: CustomBaseUrlPreset[] | undefined,
  label: string,
  url: string,
  modelId?: string
): CustomBaseUrlPreset[] {
  const list = saved ?? [];
  const baseUrl = normalizeBaseUrl(url);
  const model = modelId?.trim() ?? '';
  if (!baseUrl || (!model && builtinPresetForUrl(baseUrl))) return list;
  if (list.some((preset) => isSamePreset(preset, baseUrl, model))) return list;
  return [
    ...list,
    {
      label: label.trim() || suggestPresetLabel(baseUrl, model),
      baseUrl,
      ...(model ? { modelId: model } : {}),
    },
  ];
}

export function removeSavedPreset(
  saved: CustomBaseUrlPreset[] | undefined,
  target: CustomBaseUrlPreset
): CustomBaseUrlPreset[] {
  const url = normalizeBaseUrl(target.baseUrl);
  const model = target.modelId ?? '';
  return (saved ?? []).filter((preset) => !isSamePreset(preset, url, model));
}

/**
 * Switch to a saved preset outside the settings panel, the way picking it there does:
 * the URL's own key, the preset's model (or the URL's remembered one), and that model's host.
 */
export function applySavedPreset(ai: AIConfig, preset: CustomBaseUrlPreset): AIConfig {
  const baseUrl = preset.baseUrl;
  const sameUrl = normalizeBaseUrl(baseUrl) === normalizeBaseUrl(ai.baseUrl);
  const leavingCustom = !!ai.baseUrl && !isPresetUrl(ai.baseUrl, ai.customBaseUrlPresets) && !sameUrl;
  const storedModel = getStoredModelId(ai.modelIdsByBaseUrl, baseUrl);
  const modelId = preset.modelId || storedModel;
  const savedProvider = ai.providerByModelId?.[modelId];
  return {
    ...ai,
    baseUrl,
    lastCustomBaseUrl: leavingCustom ? normalizeBaseUrl(ai.baseUrl) : ai.lastCustomBaseUrl,
    apiKey: getStoredApiKey(ai.apiKeysByBaseUrl, baseUrl),
    modelId,
    selectedProvider:
      modelId !== storedModel && savedProvider !== undefined ? savedProvider : ai.selectedProvider,
    availableModels: sameUrl ? ai.availableModels : [],
  };
}

const EFFORT_LABELS: Record<ReasoningEffort, string> = {
  minimal: 'Minimal',
  low: 'Low',
  medium: 'Medium',
  high: 'High',
  xhigh: 'Extra high',
  max: 'Max',
};

/** The saved preset's name, else endpoint and model. */
export function aiConfigLabel(ai: AIConfig): string {
  const saved = findSavedPreset(ai.customBaseUrlPresets ?? [], ai.baseUrl, ai.modelId);
  if (saved) return saved.label;
  const endpoint = builtinPresetForUrl(ai.baseUrl)?.label ?? (ai.baseUrl ? 'Custom URL' : 'Not set up');
  return ai.modelId ? `${endpoint} · ${ai.modelId}` : endpoint;
}

/** One-line readouts of the AI settings, for places that use them without editing them. */
export function describeAISettings(ai: AIConfig, sampler: SamplerSettings) {
  const context =
    CONTEXT_LENGTH_PRESETS.find((p) => p.value === sampler.contextLength)?.label.replace(/ tokens$/, '') ??
    sampler.contextLength.toLocaleString();
  return {
    model: ai.modelId || 'No model',
    thinking: ai.enableReasoning ? `On · ${EFFORT_LABELS[ai.reasoningEffort ?? 'medium']}` : 'Off',
    sampler: `Temp ${sampler.temperature} · Top P ${sampler.topP} · ${sampler.maxTokens.toLocaleString()} max · ${context} context`,
  };
}
