/**
 * @fileoverview Model list caching and fetch helpers for AI settings.
 * @module components/settings/hooks/useModelCatalog
 */

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type {
  AIConfig,
  AIModelInfo,
  CustomBaseUrlPreset,
  SamplerSettings,
} from '../../../db/characterTypes';
import { AIService, AIError } from '../../../services/AIService';
import {
  OpenRouterProvider,
  filterOpenRouterModels,
  isOpenRouterBaseUrl,
  type ModelProvider,
} from '../../../services/providers';
import {
  AI_BASE_URL_PRESETS,
  MODEL_CACHE_STALENESS_MS,
  SAVED_PRESET_PREFIX,
  addSavedPreset,
  builtinPresetForUrl,
  findSavedPreset,
  getStoredApiKey,
  getStoredModelId,
  isPresetUrl,
  normalizeBaseUrl,
  removeSavedPreset,
} from '../config/aiBaseUrlPresets';
import type { AddToast, SettingsDraft } from '../types';

const openRouterProvider = new OpenRouterProvider();
const OPENROUTER_BASE_URL = AI_BASE_URL_PRESETS.find((preset) => preset.id === 'openrouter')
  ?.baseUrl;

function isAbortError(err: unknown): boolean {
  return err instanceof Error && err.name === 'AbortError';
}

interface CachedModels {
  models: AIModelInfo[];
  fetchedAt: number;
  subscriptionOnly: boolean;
}

export interface FetchModelsCallOptions {
  subscriptionOnly?: boolean;
}

interface UseModelCatalogOptions {
  isOpen: boolean;
  isLoading: boolean;
  draft: SettingsDraft;
  setDraft: React.Dispatch<React.SetStateAction<SettingsDraft>>;
  addToast: AddToast;
}

function withoutKey(record: Record<string, string>, key: string): Record<string, string> {
  if (!(key in record)) return record;
  const next = { ...record };
  delete next[key];
  return next;
}

function moveEntry(
  record: Record<string, string>,
  from: string,
  to: string,
  value: string
): Record<string, string> {
  const next = withoutKey(record, from);
  return to && value ? { ...next, [to]: value } : next;
}

export function useModelCatalog({
  isOpen,
  isLoading,
  draft,
  setDraft,
  addToast,
}: UseModelCatalogOptions) {
  const [isFetchingModels, setIsFetchingModels] = useState(false);
  const [modelsByBaseUrl, setModelsByBaseUrl] = useState<Record<string, CachedModels>>({});
  const [modelFetchErrorByBaseUrl, setModelFetchErrorByBaseUrl] = useState<Record<string, string>>({});
  const [fetchingModelsByBaseUrl, setFetchingModelsByBaseUrl] = useState<Record<string, boolean>>(
    {}
  );
  const [modelProviders, setModelProviders] = useState<ModelProvider[]>([]);
  const [isFetchingProviders, setIsFetchingProviders] = useState(false);
  const [supportsProviderSelection, setSupportsProviderSelection] = useState(false);

  const draftRef = useRef(draft);
  draftRef.current = draft;
  const modelsByBaseUrlRef = useRef(modelsByBaseUrl);
  modelsByBaseUrlRef.current = modelsByBaseUrl;
  const fetchingModelsByBaseUrlRef = useRef(fetchingModelsByBaseUrl);
  fetchingModelsByBaseUrlRef.current = fetchingModelsByBaseUrl;
  const isOpenRef = useRef(isOpen);
  isOpenRef.current = isOpen;
  // A built-in picked from the dropdown stays selected even when its model matches a saved preset.
  const [pickedBuiltinId, setPickedBuiltinId] = useState<string | null>(null);
  const catalogAbortRef = useRef<AbortController | null>(null);
  /** Skip setState after unmount when in-flight model/provider fetches complete */
  const mountedRef = useRef(true);
  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  useEffect(() => {
    if (!isOpen) {
      setPickedBuiltinId(null);
      catalogAbortRef.current?.abort();
      catalogAbortRef.current = null;
      setModelsByBaseUrl({});
      setFetchingModelsByBaseUrl({});
      setModelProviders([]);
      setSupportsProviderSelection(false);
      setIsFetchingModels(false);
      setIsFetchingProviders(false);
      setDraft((prev) =>
        prev.ai.availableModels?.length
          ? { ...prev, ai: { ...prev.ai, availableModels: [] } }
          : prev
      );
      return;
    }

    const controller = new AbortController();
    catalogAbortRef.current = controller;
    return () => {
      controller.abort();
      if (catalogAbortRef.current === controller) {
        catalogAbortRef.current = null;
      }
    };
  }, [isOpen, setDraft]);

  const isCacheStale = (normalizedUrl: string, subscriptionOnly: boolean): boolean => {
    const cached = modelsByBaseUrlRef.current[normalizedUrl];
    if (!cached) return true;
    if (cached.subscriptionOnly !== subscriptionOnly) return true;
    return Date.now() - cached.fetchedAt > MODEL_CACHE_STALENESS_MS;
  };

  const fetchModelsForUrl = useCallback(
    async (
      baseUrl: string,
      apiKey: string,
      options?: FetchModelsCallOptions
    ): Promise<AIModelInfo[]> => {
      const normalizedUrl = normalizeBaseUrl(baseUrl);
      const subscriptionOnly =
        options?.subscriptionOnly ?? !!draftRef.current.ai.subscriptionModelsOnly;
      if (!isOpenRef.current || !mountedRef.current) {
        return modelsByBaseUrlRef.current[normalizedUrl]?.models ?? [];
      }
      if (fetchingModelsByBaseUrlRef.current[normalizedUrl]) {
        return modelsByBaseUrlRef.current[normalizedUrl]?.models ?? [];
      }
      const signal = catalogAbortRef.current?.signal;
      if (signal?.aborted) {
        return modelsByBaseUrlRef.current[normalizedUrl]?.models ?? [];
      }
      setFetchingModelsByBaseUrl((prev) => ({ ...prev, [normalizedUrl]: true }));
      try {
        const aiService = new AIService(
          { ...draftRef.current.ai, baseUrl, apiKey, subscriptionModelsOnly: subscriptionOnly },
          draftRef.current.sampler
        );
        const models = await aiService.fetchModels({
          subscriptionOnly,
          detailed: true,
          signal,
        });
        if (mountedRef.current && isOpenRef.current && !signal?.aborted) {
          setModelsByBaseUrl((prev) => ({
            ...prev,
            [normalizedUrl]: { models, fetchedAt: Date.now(), subscriptionOnly },
          }));
          setModelFetchErrorByBaseUrl((prev) => withoutKey(prev, normalizedUrl));
        }
        return models;
      } catch (err) {
        if (isAbortError(err)) {
          return modelsByBaseUrlRef.current[normalizedUrl]?.models ?? [];
        }
        if (mountedRef.current && isOpenRef.current) {
          const message = err instanceof AIError ? err.message : 'Failed to fetch models';
          setModelFetchErrorByBaseUrl((prev) => ({ ...prev, [normalizedUrl]: message }));
        }
        return [];
      } finally {
        if (mountedRef.current && isOpenRef.current) {
          setFetchingModelsByBaseUrl((prev) => ({ ...prev, [normalizedUrl]: false }));
        }
      }
    },
    []
  );

  const fetchModelsForUrlRef = useRef(fetchModelsForUrl);
  fetchModelsForUrlRef.current = fetchModelsForUrl;

  const showModelsIfCurrent = useCallback(
    (normalizedUrl: string, models: AIModelInfo[]) => {
      setDraft((prev) =>
        normalizeBaseUrl(prev.ai.baseUrl) === normalizedUrl
          ? { ...prev, ai: { ...prev.ai, availableModels: models } }
          : prev
      );
    },
    [setDraft]
  );

  // Auto-fetch models for presets with stored keys when panel opens
  useEffect(() => {
    if (!isOpen || isLoading) return;

    const autoFetch = async () => {
      const fetches: Promise<void>[] = [];

      const presetUrls = new Set([
        ...AI_BASE_URL_PRESETS.map((preset) => normalizeBaseUrl(preset.baseUrl)),
        ...(draftRef.current.ai.customBaseUrlPresets ?? []).map((preset) =>
          normalizeBaseUrl(preset.baseUrl)
        ),
      ]);
      for (const presetUrl of presetUrls) {
        const normalizedUrl = normalizeBaseUrl(presetUrl);
        const apiKey = draftRef.current.ai.apiKeysByBaseUrl?.[normalizedUrl];

        if (!apiKey) continue;

        const subscriptionOnly = !!draftRef.current.ai.subscriptionModelsOnly;

        if (!isCacheStale(normalizedUrl, subscriptionOnly)) {
          const cached = modelsByBaseUrlRef.current[normalizedUrl];
          if (
            normalizeBaseUrl(draftRef.current.ai.baseUrl) === normalizedUrl &&
            cached
          ) {
            setDraft((prev) => ({
              ...prev,
              ai: { ...prev.ai, availableModels: cached.models },
            }));
          }
          continue;
        }

        fetches.push(
          fetchModelsForUrl(presetUrl, apiKey, { subscriptionOnly }).then((models) => {
            if (!mountedRef.current || !isOpenRef.current) return;
            showModelsIfCurrent(normalizedUrl, models);
          })
        );
      }

      await Promise.allSettled(fetches);
    };

    void autoFetch();
  }, [isOpen, isLoading, fetchModelsForUrl, setDraft, showModelsIfCurrent]);

  const fetchModels = useCallback(
    async (options?: FetchModelsCallOptions) => {
      if (mountedRef.current) setIsFetchingModels(true);
      const fetchedUrl = normalizeBaseUrl(draftRef.current.ai.baseUrl);
      try {
        const { ai, sampler } = draftRef.current;
        const subscriptionOnly =
          options?.subscriptionOnly !== undefined
            ? options.subscriptionOnly
            : !!ai.subscriptionModelsOnly;

        if (options?.subscriptionOnly !== undefined) {
          draftRef.current = {
            ...draftRef.current,
            ai: { ...ai, subscriptionModelsOnly: options.subscriptionOnly },
          };
        }

        const signal = catalogAbortRef.current?.signal;
        const aiService = new AIService(
          { ...draftRef.current.ai, subscriptionModelsOnly: subscriptionOnly },
          sampler
        );
        const models = await aiService.fetchModels({
          subscriptionOnly,
          detailed: true,
          signal,
        });
        if (!mountedRef.current || !isOpenRef.current || signal?.aborted) return;
        showModelsIfCurrent(fetchedUrl, models);
        setModelsByBaseUrl((prev) => ({
          ...prev,
          [fetchedUrl]: { models, fetchedAt: Date.now(), subscriptionOnly },
        }));
        setModelFetchErrorByBaseUrl((prev) => withoutKey(prev, fetchedUrl));
        addToast('success', `Fetched ${models.length} ${models.length === 1 ? 'model' : 'models'}`);
      } catch (err) {
        if (!mountedRef.current || !isOpenRef.current || isAbortError(err)) return;
        const message = err instanceof AIError ? err.message : 'Failed to fetch models';
        setModelFetchErrorByBaseUrl((prev) => ({ ...prev, [fetchedUrl]: message }));
        addToast('error', message);
      } finally {
        if (mountedRef.current && isOpenRef.current) setIsFetchingModels(false);
      }
    },
    [addToast, showModelsIfCurrent]
  );

  const fetchModelProviders = useCallback(
    async (modelId: string, ai: AIConfig, sampler: SamplerSettings) => {
      if (!modelId) return;

      if (mountedRef.current) setIsFetchingProviders(true);
      try {
        const signal = catalogAbortRef.current?.signal;
        const aiService = new AIService(ai, sampler);
        const providerInfo = await aiService.fetchModelProviders(modelId, signal);

        if (!mountedRef.current || !isOpenRef.current || signal?.aborted) return;

        setSupportsProviderSelection(providerInfo.supportsProviderSelection);

        if (providerInfo.supportsProviderSelection) {
          setModelProviders(providerInfo.providers);
          const currentProvider = draftRef.current.ai.selectedProvider;
          if (
            !isOpenRouterBaseUrl(ai.baseUrl) &&
            currentProvider &&
            !providerInfo.providers.some((p) => p.provider === currentProvider)
          ) {
            setDraft((prev) => ({
              ...prev,
              ai: {
                ...prev.ai,
                selectedProvider: '',
                providerByModelId: { ...(prev.ai.providerByModelId ?? {}) },
              },
            }));
          }
        } else {
          setModelProviders([]);
        }
      } catch (err) {
        if (isAbortError(err) || !mountedRef.current || !isOpenRef.current) return;
        console.error('Failed to fetch model providers:', err);
        setModelProviders([]);
        setSupportsProviderSelection(false);
      } finally {
        if (mountedRef.current && isOpenRef.current) setIsFetchingProviders(false);
      }
    },
    [setDraft]
  );

  // Fetch providers when model changes
  useEffect(() => {
    if (!isOpen || isLoading) return;

    if (!draft.ai.modelId) {
      setModelProviders([]);
      setSupportsProviderSelection(false);
      return;
    }

    void fetchModelProviders(draft.ai.modelId, draft.ai, draft.sampler);
    // Intentionally depend on modelId primarily; full ai/sampler passed into fetch
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen, isLoading, draft.ai.modelId, fetchModelProviders]);

  const handleBaseUrlChange = useCallback(
    (baseUrl: string, loadStoredProfile: boolean) => {
      const normalizedUrl = normalizeBaseUrl(baseUrl);
      const subscriptionOnly = !!draftRef.current.ai.subscriptionModelsOnly;
      const cached = modelsByBaseUrl[normalizedUrl];
      const cachedModels =
        !cached || isCacheStale(normalizedUrl, subscriptionOnly) ? [] : cached.models;

      setDraft((prev) => {
        const shouldSaveAsCustom =
          prev.ai.baseUrl &&
          !isPresetUrl(prev.ai.baseUrl, prev.ai.customBaseUrlPresets) &&
          baseUrl !== prev.ai.baseUrl;

        return {
          ...prev,
          ai: {
            ...prev.ai,
            baseUrl,
            lastCustomBaseUrl: shouldSaveAsCustom
              ? normalizeBaseUrl(prev.ai.baseUrl)
              : prev.ai.lastCustomBaseUrl,
            modelId: loadStoredProfile
              ? getStoredModelId(prev.ai.modelIdsByBaseUrl, baseUrl)
              : prev.ai.modelId,
            apiKey: loadStoredProfile
              ? getStoredApiKey(prev.ai.apiKeysByBaseUrl, baseUrl)
              : prev.ai.apiKey,
            availableModels: cachedModels,
          },
        };
      });

      if (cachedModels.length === 0) {
        const apiKey = draftRef.current.ai.apiKeysByBaseUrl?.[normalizedUrl];
        if (apiKey) {
          void fetchModelsForUrl(baseUrl, apiKey, { subscriptionOnly }).then((models) => {
            if (!mountedRef.current || !isOpenRef.current) return;
            showModelsIfCurrent(normalizedUrl, models);
          });
        }
      }
    },
    [modelsByBaseUrl, setDraft, fetchModelsForUrl, showModelsIfCurrent]
  );

  const handleCustomUrlChange = useCallback(
    (baseUrl: string) => {
      const normalizedUrl = normalizeBaseUrl(baseUrl);
      const subscriptionOnly = !!draftRef.current.ai.subscriptionModelsOnly;
      const cached = modelsByBaseUrl[normalizedUrl];
      const cachedModels =
        !cached || isCacheStale(normalizedUrl, subscriptionOnly) ? [] : cached.models;

      setDraft((prev) => {
        const prevUrl = normalizeBaseUrl(prev.ai.baseUrl);
        const storedKey = getStoredApiKey(prev.ai.apiKeysByBaseUrl, normalizedUrl);
        const storedModel = getStoredModelId(prev.ai.modelIdsByBaseUrl, normalizedUrl);
        // Editing a custom URL carries its key and model to the new text. A preset's key never
        // follows, built-in or saved (nor one left in the field after picking "Custom URL"), so
        // it can't be sent to another server. Clearing the field moves nothing.
        const editingCustom =
          !!prevUrl &&
          !!normalizedUrl &&
          !isPresetUrl(prevUrl, prev.ai.customBaseUrlPresets) &&
          prevUrl !== normalizedUrl;
        const moveKey = editingCustom && !storedKey;
        const moveModel = editingCustom && !storedModel;
        const keepKey = moveKey || !normalizedUrl;
        const keepModel = moveModel || !normalizedUrl;
        const apiKey = keepKey ? prev.ai.apiKey : storedKey;
        const modelId = keepModel ? prev.ai.modelId : storedModel;
        const apiKeysByBaseUrl = prev.ai.apiKeysByBaseUrl ?? {};
        const modelIdsByBaseUrl = prev.ai.modelIdsByBaseUrl ?? {};

        return {
          ...prev,
          ai: {
            ...prev.ai,
            baseUrl,
            lastCustomBaseUrl: normalizedUrl,
            modelId,
            apiKey,
            apiKeysByBaseUrl: moveKey
              ? moveEntry(apiKeysByBaseUrl, prevUrl, normalizedUrl, apiKey)
              : apiKeysByBaseUrl,
            modelIdsByBaseUrl: moveModel
              ? moveEntry(modelIdsByBaseUrl, prevUrl, normalizedUrl, modelId)
              : modelIdsByBaseUrl,
            availableModels: cachedModels,
          },
        };
      });

      if (cachedModels.length === 0 && normalizedUrl) {
        const apiKey = draftRef.current.ai.apiKeysByBaseUrl?.[normalizedUrl];
        if (apiKey) {
          void fetchModelsForUrl(baseUrl, apiKey, { subscriptionOnly }).then((models) => {
            if (!mountedRef.current || !isOpenRef.current) return;
            showModelsIfCurrent(normalizedUrl, models);
          });
        }
      }
    },
    [modelsByBaseUrl, setDraft, fetchModelsForUrl, showModelsIfCurrent]
  );

  const handleApiKeyChange = useCallback(
    (apiKey: string) => {
      setDraft((prev) => {
        const normalizedBaseUrl = normalizeBaseUrl(prev.ai.baseUrl);
        const apiKeysByBaseUrl = { ...(prev.ai.apiKeysByBaseUrl ?? {}) };

        if (normalizedBaseUrl) {
          if (apiKey) {
            apiKeysByBaseUrl[normalizedBaseUrl] = apiKey;
          } else {
            delete apiKeysByBaseUrl[normalizedBaseUrl];
          }
        }

        return {
          ...prev,
          ai: {
            ...prev.ai,
            apiKey,
            apiKeysByBaseUrl,
          },
        };
      });
    },
    [setDraft]
  );

  const applyModel = useCallback(
    (modelId: string, rememberForUrl: boolean) => {
      setDraft((prev) => {
        const normalizedBaseUrl = normalizeBaseUrl(prev.ai.baseUrl);
        const modelIdsByBaseUrl = { ...(prev.ai.modelIdsByBaseUrl ?? {}) };

        if (normalizedBaseUrl && rememberForUrl) {
          if (modelId) {
            modelIdsByBaseUrl[normalizedBaseUrl] = modelId;
          } else {
            delete modelIdsByBaseUrl[normalizedBaseUrl];
          }
        }

        if (modelId === prev.ai.modelId) {
          return {
            ...prev,
            ai: { ...prev.ai, modelIdsByBaseUrl },
          };
        }

        const savedProvider = prev.ai.providerByModelId?.[modelId];
        const providerToUse =
          savedProvider !== undefined ? savedProvider : prev.ai.selectedProvider;

        return {
          ...prev,
          ai: {
            ...prev.ai,
            modelId,
            modelIdsByBaseUrl,
            selectedProvider: providerToUse,
          },
        };
      });
    },
    [setDraft]
  );

  const handleModelChange = useCallback(
    (modelId: string) => applyModel(modelId, true),
    [applyModel]
  );

  const handleProviderChange = useCallback(
    (providerId: string) => {
      setDraft((prev) => {
        if (isOpenRouterBaseUrl(prev.ai.baseUrl)) {
          if (!prev.ai.modelId) return prev;
          const pins = { ...(prev.ai.openRouter?.providerByModelId ?? {}) };
          if (providerId) {
            pins[prev.ai.modelId] = providerId;
          } else {
            delete pins[prev.ai.modelId];
          }
          return {
            ...prev,
            ai: { ...prev.ai, openRouter: { ...prev.ai.openRouter, providerByModelId: pins } },
          };
        }

        const providerByModelId = { ...(prev.ai.providerByModelId ?? {}) };

        if (prev.ai.modelId) {
          if (providerId) {
            providerByModelId[prev.ai.modelId] = providerId;
          } else {
            delete providerByModelId[prev.ai.modelId];
          }
        }

        return {
          ...prev,
          ai: {
            ...prev.ai,
            selectedProvider: providerId,
            providerByModelId,
          },
        };
      });
    },
    [setDraft]
  );

  const savedPresets = draft.ai.customBaseUrlPresets ?? [];
  const savedPreset = findSavedPreset(savedPresets, draft.ai.baseUrl, draft.ai.modelId);
  const builtinForUrl = builtinPresetForUrl(draft.ai.baseUrl);
  const selectedBaseUrlPreset =
    pickedBuiltinId && builtinForUrl?.id === pickedBuiltinId
      ? pickedBuiltinId
      : savedPreset
        ? `${SAVED_PRESET_PREFIX}${savedPresets.indexOf(savedPreset)}`
        : (builtinForUrl?.id ?? 'custom');

  const selectBuiltinPreset = useCallback(
    (presetId: string) => {
      const preset = AI_BASE_URL_PRESETS.find((p) => p.id === presetId);
      if (!preset) return;
      setPickedBuiltinId(preset.id);
      handleBaseUrlChange(preset.baseUrl, true);
    },
    [handleBaseUrlChange]
  );

  const selectSavedPreset = useCallback(
    (preset: CustomBaseUrlPreset) => {
      setPickedBuiltinId(null);
      handleBaseUrlChange(preset.baseUrl, true);
      if (preset.modelId) applyModel(preset.modelId, false);
    },
    [handleBaseUrlChange, applyModel]
  );

  const saveCustomPreset = useCallback(
    (label: string) => {
      setPickedBuiltinId(null);
      setDraft((prev) => ({
        ...prev,
        ai: {
          ...prev.ai,
          customBaseUrlPresets: addSavedPreset(
            prev.ai.customBaseUrlPresets,
            label,
            prev.ai.baseUrl,
            prev.ai.modelId
          ),
        },
      }));
    },
    [setDraft]
  );

  const removeCustomPreset = useCallback(
    (preset: CustomBaseUrlPreset) => {
      setDraft((prev) => ({
        ...prev,
        ai: {
          ...prev.ai,
          customBaseUrlPresets: removeSavedPreset(prev.ai.customBaseUrlPresets, preset),
        },
      }));
    },
    [setDraft]
  );

  const isFetchingModelsForCurrentUrl =
    !!fetchingModelsByBaseUrl[normalizeBaseUrl(draft.ai.baseUrl)];
  const modelFetchErrorForCurrentUrl =
    modelFetchErrorByBaseUrl[normalizeBaseUrl(draft.ai.baseUrl)] ?? null;

  const resetProviderState = useCallback(() => {
    setModelProviders([]);
    setSupportsProviderSelection(false);
  }, []);

  const openRouterOptions = draft.ai.openRouter;
  const zdrOnly = !!openRouterOptions?.zdrOnly;
  const [zdrModelIds, setZdrModelIds] = useState<Set<string> | null>(null);

  useEffect(() => {
    if (!isOpen || !zdrOnly || !OPENROUTER_BASE_URL) return;
    const controller = new AbortController();
    openRouterProvider
      .fetchZdrModelIds(OPENROUTER_BASE_URL, controller.signal)
      .then((ids) => {
        if (!controller.signal.aborted) setZdrModelIds(ids);
      })
      .catch((err) => {
        if (!isAbortError(err)) console.warn('Failed to fetch OpenRouter ZDR endpoints:', err);
      });
    return () => controller.abort();
  }, [isOpen, zdrOnly]);

  const filterModelsForUrl = useCallback(
    (baseUrl: string, models: AIModelInfo[]) =>
      isOpenRouterBaseUrl(baseUrl)
        ? filterOpenRouterModels(models, openRouterOptions, zdrModelIds)
        : models,
    [openRouterOptions, zdrModelIds]
  );

  const modelsByBaseUrlList = useMemo(
    () =>
      Object.fromEntries(
        Object.entries(modelsByBaseUrl).map(([url, cache]) => [
          url,
          filterModelsForUrl(url, cache.models),
        ])
      ),
    [modelsByBaseUrl, filterModelsForUrl]
  );

  const isFetchingModelsForUrl = useCallback(
    (baseUrl: string) => !!fetchingModelsByBaseUrl[normalizeBaseUrl(baseUrl)],
    [fetchingModelsByBaseUrl]
  );

  const modelFetchErrorForUrl = useCallback(
    (baseUrl: string) => modelFetchErrorByBaseUrl[normalizeBaseUrl(baseUrl)] ?? null,
    [modelFetchErrorByBaseUrl]
  );

  const fetchModelsForUrlPublic = useCallback(
    async (baseUrl: string) => {
      const normalizedUrl = normalizeBaseUrl(baseUrl);
      if (!normalizedUrl) return;
      const apiKey =
        getStoredApiKey(draftRef.current.ai.apiKeysByBaseUrl, normalizedUrl) ||
        (normalizeBaseUrl(draftRef.current.ai.baseUrl) === normalizedUrl
          ? draftRef.current.ai.apiKey
          : '');
      await fetchModelsForUrlRef.current(normalizedUrl, apiKey);
    },
    []
  );

  return {
    isFetchingModels,
    isFetchingModelsForCurrentUrl,
    modelFetchErrorForCurrentUrl,
    modelsByBaseUrl: modelsByBaseUrlList,
    filterModelsForUrl,
    isFetchingModelsForUrl,
    modelFetchErrorForUrl,
    modelProviders,
    isFetchingProviders,
    supportsProviderSelection,
    selectedBaseUrlPreset,
    fetchModels,
    /** Public single-arg fetch for Prompts tab helpers */
    fetchModelsForUrl: fetchModelsForUrlPublic,
    /** Ref form used by NanoGPT sign-in (baseUrl + apiKey) */
    fetchModelsForUrlRef,
    handleBaseUrlChange,
    handleCustomUrlChange,
    handleApiKeyChange,
    handleModelChange,
    handleProviderChange,
    selectBuiltinPreset,
    selectSavedPreset,
    saveCustomPreset,
    removeCustomPreset,
    resetProviderState,
  };
}
