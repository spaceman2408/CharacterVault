/**
 * @fileoverview AI section (endpoint and presets, provider options, account, generation, sampler, clear).
 * @module components/settings/tabs/AIConfigTab
 */

import React from 'react';
import { AlertCircle, Bookmark, Loader2, LogIn, Trash2 } from 'lucide-react';
import {
  AI_BASE_URL_PRESETS,
  builtinPresetForUrl,
  findSavedPreset,
  getStoredApiKey,
  getStoredModelId,
  isPresetUrl,
  normalizeBaseUrl,
  suggestPresetLabel,
} from '../config/aiBaseUrlPresets';
import { ModelSelect } from '../components/ModelSelect';
import { NanoGPTAccountOverview } from '../components/NanoGPTAccountOverview';
import { OpenRouterAccountOverview } from '../components/OpenRouterAccountOverview';
import { SyntheticAccountOverview } from '../components/SyntheticAccountOverview';
import { ProviderSelect } from '../components/ProviderSelect';
import { PASSWORD_MANAGER_IGNORE_PROPS, SecretInput } from '../components/SecretInput';
import { SettingsGroup } from '../components/SettingsGroup';
import { SettingsRow } from '../components/SettingsRow';
import { SettingsToggle } from '../components/SettingsToggle';
import {
  OPENROUTER_QUANT_FLOORS,
  OPENROUTER_SORTS,
  type OpenRouterOptions,
  type OpenRouterQuantFloor,
  type ReasoningEffort,
} from '../../../db/characterTypes';
import {
  getOpenRouterPinnedHost,
  isOpenRouterBaseUrl,
  meetsOpenRouterQuantFilter,
  subscriptionPicksProvider,
} from '../../../services/providers';
import { getHiddenChainOfThoughtNote } from '../../../services/reasoning/hiddenChainOfThought';
import type { SettingsTabProps } from '../types';
import { SamplerGroup } from './SamplerGroup';
import { AGENT_NAME } from '../../../utils/agentName';

const QUANT_FLOOR_LABELS: Record<OpenRouterQuantFloor, { bits: string; quants: string }> = {
  fp4: { bits: '4-bit', quants: 'fp4, int4, nvfp4, mxfp4' },
  fp6: { bits: '6-bit', quants: 'fp6' },
  fp8: { bits: '8-bit', quants: 'fp8, int8, mxfp8' },
  fp16: { bits: '16-bit', quants: 'bf16, fp16' },
  fp32: { bits: '32-bit', quants: 'fp32' },
};

const SORT_SHORT: Record<string, string> = {
  '': 'Balanced',
  price: 'Cheapest',
  throughput: 'Fastest',
  latency: 'Quickest start',
};

const ACCOUNT_PRESET_IDS = new Set(['nano-gpt', 'synthetic', 'openrouter']);

const fieldClass =
  'min-h-11 w-full rounded-lg border border-border-strong bg-surface px-3 text-sm text-fg outline-none! focus:ring-2 focus:ring-accent/50 md:min-h-9';

const selectClass =
  'min-h-11 max-w-full rounded-lg border border-border-strong bg-surface px-3 text-sm font-medium text-fg outline-none! focus:ring-2 focus:ring-accent/50 md:min-h-9';

const buttonClass =
  'inline-flex min-h-11 items-center gap-1.5 rounded-lg px-3 text-sm font-medium transition-colors outline-none! focus-visible:ring-2 focus-visible:ring-accent/50 disabled:cursor-not-allowed disabled:opacity-50 md:min-h-9';

const noteRowClass = 'border-t-0! px-4 pb-3 -mt-1 text-xs';

const linkClass = 'font-medium text-fg-muted underline underline-offset-2 hover:text-fg';

export const AIConfigTab: React.FC<SettingsTabProps> = (props) => {
  const { draft, setDraft, helpers } = props;
  const [naming, setNaming] = React.useState<{ key: string; label: string } | null>(null);
  const [removingKey, setRemovingKey] = React.useState<string | null>(null);

  if (!helpers) return null;

  const {
    isFetchingModels,
    isFetchingModelsForCurrentUrl,
    modelFetchErrorForCurrentUrl,
    modelProviders,
    isFetchingProviders,
    supportsProviderSelection,
    isSigningIn,
    showClearConfirm,
    setShowClearConfirm,
    isClearing,
    fetchModels,
    filterModelsForUrl,
    handleCustomUrlChange,
    handleApiKeyChange,
    handleModelChange,
    handleProviderChange,
    selectBuiltinPreset,
    selectSavedPreset,
    saveCustomPreset,
    removeCustomPreset,
    handleClearAISettings,
    startSignIn,
  } = helpers;

  const localAIConfig = draft.ai;
  const orOptions = localAIConfig.openRouter;
  const hiddenCotNote = getHiddenChainOfThoughtNote(localAIConfig.modelId);
  const isOpenRouter = isOpenRouterBaseUrl(localAIConfig.baseUrl);
  const nanoSubscriptionOnly = !isOpenRouter && subscriptionPicksProvider(localAIConfig);
  const openRouterPin = isOpenRouter ? getOpenRouterPinnedHost(localAIConfig) : undefined;
  const quantOptions = isOpenRouter ? orOptions : undefined;
  const quantFloor = quantOptions?.minQuantization;
  const hostOptions = modelProviders.map((host) =>
    meetsOpenRouterQuantFilter(host.quantization, quantOptions)
      ? host
      : {
          ...host,
          available: false,
          unavailableReason:
            quantFloor && host.quantization
              ? `Below ${QUANT_FLOOR_LABELS[quantFloor].bits}`
              : 'Unknown quant',
        }
  );
  const savedPresets = localAIConfig.customBaseUrlPresets ?? [];
  const currentUrl = normalizeBaseUrl(localAIConfig.baseUrl);
  const currentModel = localAIConfig.modelId;
  const builtinPreset = builtinPresetForUrl(currentUrl);
  const builtinId = builtinPreset?.id;
  // Older presets have no model and match their endpoint with any model.
  const savedPreset = findSavedPreset(savedPresets, currentUrl, currentModel);
  const isAlreadySaved = !!savedPreset && (savedPreset.modelId ?? '') === currentModel;
  const currentKey = `${currentUrl}\n${currentModel}`;
  const canSavePreset = !!currentUrl && !isAlreadySaved && (!builtinPreset || !!currentModel);
  const isNaming = canSavePreset && naming?.key === currentKey;
  const presetHint = isAlreadySaved
    ? undefined
    : !currentUrl
      ? 'Set an endpoint and model, then save them as a preset.'
      : !canSavePreset
        ? 'Pick a model, then save this endpoint and model as a preset.'
        : 'Saves this endpoint and model for one-click switching.';
  const isConfirmingRemove = !!savedPreset && removingKey === currentKey;
  const isNano = builtinId === 'nano-gpt';

  const setOpenRouter = (updates: Partial<OpenRouterOptions>) =>
    setDraft((prev) => ({
      ...prev,
      ai: { ...prev.ai, openRouter: { ...prev.ai.openRouter, ...updates } },
    }));

  const commitPresetName = () => {
    if (!naming) return;
    saveCustomPreset(naming.label);
    setNaming(null);
  };

  const selectEndpoint = (value: string) => {
    if (value !== 'custom') {
      selectBuiltinPreset(value);
      return;
    }
    setDraft((prev) => {
      const lastCustom = prev.ai.lastCustomBaseUrl ?? '';
      const customUrl = isPresetUrl(lastCustom, prev.ai.customBaseUrlPresets) ? '' : lastCustom;
      return {
        ...prev,
        ai: {
          ...prev.ai,
          baseUrl: customUrl,
          modelId: customUrl
            ? getStoredModelId(prev.ai.modelIdsByBaseUrl, customUrl)
            : prev.ai.modelId,
          apiKey: customUrl ? getStoredApiKey(prev.ai.apiKeysByBaseUrl, customUrl) : prev.ai.apiKey,
          availableModels: [],
        },
      };
    });
  };

  const presetControls = isNaming && naming ? (
    <>
      <input
        type="text"
        autoFocus
        value={naming.label}
        onChange={(e) => setNaming({ key: currentKey, label: e.target.value })}
        onKeyDown={(e) => {
          if (e.key === 'Enter') {
            e.preventDefault();
            commitPresetName();
          } else if (e.key === 'Escape') {
            e.stopPropagation();
            setNaming(null);
          }
        }}
        {...PASSWORD_MANAGER_IGNORE_PROPS}
        aria-label="Preset name"
        placeholder="Preset name"
        className={`${fieldClass} w-56!`}
      />
      <button
        type="button"
        onClick={commitPresetName}
        className={`${buttonClass} bg-accent text-accent-fg hover:opacity-90`}
      >
        Save
      </button>
      <button
        type="button"
        onClick={() => setNaming(null)}
        className={`${buttonClass} text-fg-muted hover:bg-hover hover:text-fg`}
      >
        Cancel
      </button>
    </>
  ) : isConfirmingRemove && savedPreset ? (
    <>
      <span className="text-xs text-fg-muted">Remove this preset? Key and model stay.</span>
      <button
        type="button"
        onClick={() => {
          removeCustomPreset(savedPreset);
          setRemovingKey(null);
        }}
        className={`${buttonClass} bg-danger text-danger-fg hover:opacity-90`}
      >
        Remove
      </button>
      <button
        type="button"
        onClick={() => setRemovingKey(null)}
        className={`${buttonClass} text-fg-muted hover:bg-hover hover:text-fg`}
      >
        Cancel
      </button>
    </>
  ) : (
    <>
      {savedPresets.length > 0 ? (
        <select
          aria-label="Preset"
          value={savedPreset ? String(savedPresets.indexOf(savedPreset)) : ''}
          onChange={(e) => {
            const preset = savedPresets[Number(e.target.value)];
            if (preset) selectSavedPreset(preset);
          }}
          className={selectClass}
        >
          <option value="" disabled>
            None
          </option>
          {savedPresets.map((preset, index) => (
            <option key={`${preset.baseUrl}\n${preset.modelId ?? ''}`} value={index}>
              {preset.label}
            </option>
          ))}
        </select>
      ) : (
        <span className="text-xs text-fg-muted">None saved</span>
      )}
      {!isAlreadySaved && (
        <button
          type="button"
          disabled={!canSavePreset}
          onClick={() =>
            setNaming({ key: currentKey, label: suggestPresetLabel(currentUrl, currentModel) })
          }
          className={`${buttonClass} text-accent hover:bg-accent-soft disabled:hover:bg-transparent`}
        >
          <Bookmark className="h-3.5 w-3.5" aria-hidden />
          Save as preset
        </button>
      )}
      {savedPreset && (
        <button
          type="button"
          onClick={() => setRemovingKey(currentKey)}
          className={`${buttonClass} text-fg-muted hover:bg-danger-soft hover:text-danger`}
        >
          <Trash2 className="h-3.5 w-3.5" aria-hidden />
          Remove
        </button>
      )}
    </>
  );

  const keyLinks =
    builtinPreset?.keyUrl || builtinPreset?.referralUrl ? (
      <span className="flex flex-wrap gap-x-3">
        {builtinPreset.keyUrl && (
          <a href={builtinPreset.keyUrl} target="_blank" rel="noopener noreferrer" className={linkClass}>
            Get your key ↗
          </a>
        )}
        {builtinPreset.referralUrl && (
          <a
            href={builtinPreset.referralUrl}
            target="_blank"
            rel="noopener noreferrer"
            title={`Referral link: signing up through it supports CharacterVault. ${builtinPreset.referralPerk ?? ''}`.trim()}
            className={linkClass}
          >
            New? Sign up (referral) ↗
          </a>
        )}
      </span>
    ) : builtinId === 'lmstudio' ? (
      'Optional for local endpoints.'
    ) : undefined;

  const orSummary =
    [
      SORT_SHORT[orOptions?.sort ?? ''],
      orOptions?.exactoForAgent && 'Exacto',
      orOptions?.denyDataCollection && 'No training',
      orOptions?.zdrOnly && 'ZDR',
      orOptions?.freeModelsOnly && 'Free only',
    ]
      .filter(Boolean)
      .join(' · ');

  const nanoSummary =
    [
      localAIConfig.subscriptionModelsOnly && 'Subscription only',
      localAIConfig.billingMode === 'paygo' && 'Pay-as-you-go',
      localAIConfig.enableCacheProviderRouting && 'Cache routing',
    ]
      .filter(Boolean)
      .join(' · ') || 'Defaults';

  return (
    <div className="space-y-6">
      <SettingsGroup id="ai-endpoint" title="Endpoint" scope="Saved per endpoint">
        <SettingsRow id="ai-preset" label="Preset" description={presetHint}>
          {presetControls}
        </SettingsRow>
        <SettingsRow id="ai-endpoint-row" label="Endpoint" htmlFor="ai-endpoint-select">
          <select
            id="ai-endpoint-select"
            value={builtinId ?? 'custom'}
            onChange={(e) => selectEndpoint(e.target.value)}
            className={selectClass}
          >
            {AI_BASE_URL_PRESETS.map((preset) => (
              <option key={preset.id} value={preset.id}>
                {preset.label}
              </option>
            ))}
            <option value="custom">Custom URL</option>
          </select>
        </SettingsRow>
        <SettingsRow
          id="ai-base-url-row"
          label="Base URL"
          htmlFor="ai-base-url"
          description={builtinPreset ? builtinPreset.helper : 'Any OpenAI-compatible endpoint.'}
          wide
        >
          <input
            id="ai-base-url"
            type="text"
            value={localAIConfig.baseUrl}
            onChange={(e) => handleCustomUrlChange(e.target.value)}
            {...PASSWORD_MANAGER_IGNORE_PROPS}
            className={fieldClass}
            placeholder="https://nano-gpt.com/api/v1"
          />
        </SettingsRow>
        <SettingsRow id="ai-api-key-row" label="API key" htmlFor="ai-api-key" description={keyLinks} wide>
          <SecretInput
            id="ai-api-key"
            value={localAIConfig.apiKey}
            onChange={(e) => handleApiKeyChange(e.target.value)}
            className={fieldClass}
            placeholder={builtinId === 'lmstudio' ? 'Optional' : 'Enter your API key'}
          />
        </SettingsRow>
        {isNano && (
          <SettingsRow
            id="ai-nano-sign-in"
            indent
            label="Or sign in"
            description="Approve a key in a NanoGPT window. It can spend your balance until you revoke it."
          >
            <button
              type="button"
              onClick={() => startSignIn()}
              disabled={isSigningIn}
              className={`${buttonClass} bg-accent text-accent-fg hover:opacity-90`}
            >
              {isSigningIn ? (
                <Loader2 className="h-4 w-4 animate-spin" aria-hidden />
              ) : (
                <LogIn className="h-4 w-4" aria-hidden />
              )}
              {isSigningIn ? 'Signing in…' : 'Sign in with NanoGPT'}
            </button>
          </SettingsRow>
        )}
        <SettingsRow id="ai-model-row" label="Model" wide>
          <ModelSelect
            hideLabel
            models={filterModelsForUrl(localAIConfig.baseUrl, localAIConfig.availableModels || [])}
            selectedModelId={localAIConfig.modelId}
            onSelect={handleModelChange}
            onFetch={() => void fetchModels()}
            isFetching={isFetchingModels || isFetchingModelsForCurrentUrl}
            disabled={false}
          />
        </SettingsRow>
        {modelFetchErrorForCurrentUrl && !isFetchingModels && !isFetchingModelsForCurrentUrl && (
          <p role="alert" className={`${noteRowClass} text-danger`}>
            Couldn&apos;t load models: {modelFetchErrorForCurrentUrl}
          </p>
        )}
        {hiddenCotNote && (
          <div role="status" className={`${noteRowClass} flex items-start gap-2 text-warning-soft-fg`}>
            <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-warning" aria-hidden />
            <p className="leading-relaxed">{hiddenCotNote}</p>
          </div>
        )}
        {localAIConfig.modelId && supportsProviderSelection && (
          <SettingsRow
            id="ai-host-row"
            label={isOpenRouter ? 'Host' : 'Provider'}
            description={
              nanoSubscriptionOnly
                ? 'Your subscription picks the provider.'
                : isOpenRouter
                  ? 'Hosts your account blocks are skipped. A reply’s info shows which host answered.'
                  : undefined
            }
            wide
          >
            <ProviderSelect
              hideLabel
              providers={hostOptions}
              selectedProvider={
                isOpenRouter
                  ? (openRouterPin ?? '')
                  : nanoSubscriptionOnly
                    ? ''
                    : (localAIConfig.selectedProvider ?? '')
              }
              onSelect={handleProviderChange}
              isLoading={isFetchingProviders}
              disabled={nanoSubscriptionOnly}
              platformName={isOpenRouter ? 'OpenRouter' : 'NanoGPT'}
            />
          </SettingsRow>
        )}
        {openRouterPin && (
          <SettingsToggle
            trailing
            indent
            id="ai-pinned-only"
            checked={orOptions?.pinnedHostOnly ?? false}
            onChange={(checked) => setOpenRouter({ pinnedHostOnly: checked })}
            label="Only use this host"
            description="Fail instead of falling back when it’s down or busy."
          />
        )}
        {isOpenRouter && (
          <>
            <SettingsRow
              id="ai-min-quant"
              label="Minimum quantization"
              htmlFor="openrouter-min-quant"
              description="Skips hosts below this precision."
            >
              <select
                id="openrouter-min-quant"
                value={orOptions?.minQuantization ?? ''}
                onChange={(e) =>
                  setOpenRouter({
                    minQuantization: OPENROUTER_QUANT_FLOORS.find((value) => value === e.target.value),
                  })
                }
                className={selectClass}
              >
                <option value="">Any</option>
                {OPENROUTER_QUANT_FLOORS.map((floor) => (
                  <option key={floor} value={floor} title={QUANT_FLOOR_LABELS[floor].quants}>
                    {QUANT_FLOOR_LABELS[floor].bits} or higher
                  </option>
                ))}
              </select>
            </SettingsRow>
            <SettingsToggle
              trailing
              indent
              id="ai-hide-unknown-quant"
              checked={orOptions?.hideUnknownQuant ?? false}
              onChange={(checked) => setOpenRouter({ hideUnknownQuant: checked })}
              label="Hide unknown"
              description="Also skips hosts that don’t list their precision."
            />
          </>
        )}
      </SettingsGroup>

      {isOpenRouter && (
        <SettingsGroup id="ai-openrouter" title="OpenRouter" collapsible storageKey="cv-settings-openrouter-open" summary={orSummary}>
          <SettingsRow
            id="ai-or-sort"
            label="Host priority"
            htmlFor="openrouter-host-priority"
            description={`A pinned host comes first. Anything but Balanced turns off Auto Exacto for ${AGENT_NAME}.`}
          >
            <select
              id="openrouter-host-priority"
              value={orOptions?.sort ?? ''}
              onChange={(e) =>
                setOpenRouter({ sort: OPENROUTER_SORTS.find((value) => value === e.target.value) })
              }
              className={selectClass}
            >
              <option value="">Balanced</option>
              <option value="price">Cheapest</option>
              <option value="throughput">Fastest</option>
              <option value="latency">Quickest start</option>
            </select>
          </SettingsRow>
          <SettingsToggle
            trailing
            id="ai-or-exacto"
            checked={orOptions?.exactoForAgent ?? false}
            onChange={(checked) => setOpenRouter({ exactoForAgent: checked })}
            label={`Always use Exacto for ${AGENT_NAME}`}
            description="Keeps Exacto even with a host priority. It can switch hosts mid-run and lose cache hits."
          />
          <SettingsToggle
            trailing
            id="ai-or-no-training"
            checked={orOptions?.denyDataCollection ?? false}
            onChange={(checked) => setOpenRouter({ denyDataCollection: checked })}
            label="No training on prompts"
            description="Skips hosts that may train on your prompts."
          />
          <SettingsToggle
            trailing
            id="ai-or-zdr"
            checked={orOptions?.zdrOnly ?? false}
            onChange={(checked) => setOpenRouter({ zdrOnly: checked })}
            label="Zero data retention only"
            description="Lists hide models with no such host."
          />
          <SettingsToggle
            trailing
            id="ai-or-free"
            checked={orOptions?.freeModelsOnly ?? false}
            onChange={(checked) => setOpenRouter({ freeModelsOnly: checked })}
            label="Free models only"
            description="Show only $0 models. Free models have a daily limit."
          />
        </SettingsGroup>
      )}

      {isNano && (
        <SettingsGroup id="ai-nanogpt" title="NanoGPT" collapsible storageKey="cv-settings-nanogpt-open" summary={nanoSummary}>
          <SettingsToggle
            trailing
            id="ai-nano-sub-only"
            checked={localAIConfig.subscriptionModelsOnly ?? false}
            onChange={(subscriptionOnly) => {
              setDraft((prev) => ({
                ...prev,
                ai: { ...prev.ai, subscriptionModelsOnly: subscriptionOnly },
              }));
              if (localAIConfig.baseUrl && localAIConfig.apiKey) {
                void fetchModels({ subscriptionOnly });
              }
            }}
            label="Subscription models only"
            description="Ignores “Also show paid models”."
          />
          <SettingsToggle
            trailing
            id="ai-nano-paygo"
            checked={localAIConfig.billingMode === 'paygo'}
            onChange={(checked) =>
              setDraft((prev) => ({
                ...prev,
                ai: { ...prev.ai, billingMode: checked ? 'paygo' : 'sub' },
              }))
            }
            label="Pay-as-you-go billing"
            description="Needed to pick a provider on subscription models."
          />
          <SettingsToggle
            trailing
            id="ai-nano-cache"
            checked={localAIConfig.enableCacheProviderRouting ?? false}
            onChange={(checked) =>
              setDraft((prev) => ({
                ...prev,
                ai: { ...prev.ai, enableCacheProviderRouting: checked },
              }))
            }
            label="Cache-capable provider routing"
            description="Fails if no cache-capable provider serves the model."
          />
        </SettingsGroup>
      )}

      {builtinId && ACCOUNT_PRESET_IDS.has(builtinId) && (
        <SettingsGroup
          id="ai-account"
          title="Account"
          collapsible
          storageKey="cv-settings-account-open"
          plain
          summary="Balance and usage"
        >
          {builtinId === 'nano-gpt' && (
            <NanoGPTAccountOverview
              baseUrl={localAIConfig.baseUrl}
              apiKey={localAIConfig.apiKey}
              enabled
            />
          )}
          {builtinId === 'synthetic' && (
            <SyntheticAccountOverview
              baseUrl={localAIConfig.baseUrl}
              apiKey={localAIConfig.apiKey}
              enabled
            />
          )}
          {builtinId === 'openrouter' && (
            <OpenRouterAccountOverview
              baseUrl={localAIConfig.baseUrl}
              apiKey={localAIConfig.apiKey}
              enabled
            />
          )}
        </SettingsGroup>
      )}

      <SettingsGroup id="ai-generation" title="Generation" scope="All presets">
        <SettingsToggle
          trailing
          id="ai-streaming"
          checked={localAIConfig.enableStreaming}
          onChange={(checked) =>
            setDraft((prev) => ({ ...prev, ai: { ...prev.ai, enableStreaming: checked } }))
          }
          label="Streaming"
        />
        <SettingsToggle
          trailing
          id="ai-reasoning"
          checked={!!localAIConfig.enableReasoning}
          onChange={(checked) =>
            setDraft((prev) => ({
              ...prev,
              ai: {
                ...prev.ai,
                enableReasoning: checked,
                reasoningEffort: checked ? (prev.ai.reasoningEffort ?? 'medium') : 'medium',
              },
            }))
          }
          label="Reasoning"
        />
        {localAIConfig.enableReasoning && (
          <SettingsRow
            id="ai-reasoning-effort-row"
            indent
            label="Effort"
            htmlFor="ai-reasoning-effort"
            description={
              <a
                href={`${import.meta.env.BASE_URL}docs/configuration/reasoning-effort`}
                target="_blank"
                rel="noopener noreferrer"
                className={linkClass}
              >
                Reasoning effort guide
              </a>
            }
          >
            <select
              id="ai-reasoning-effort"
              value={localAIConfig.reasoningEffort ?? 'medium'}
              onChange={(e) =>
                setDraft((prev) => ({
                  ...prev,
                  ai: { ...prev.ai, reasoningEffort: e.target.value as ReasoningEffort },
                }))
              }
              className={selectClass}
            >
              <option value="minimal">Minimal</option>
              <option value="low">Low</option>
              <option value="medium">Medium</option>
              <option value="high">High</option>
              <option value="xhigh">Extra high (OpenAI-style peak)</option>
              <option value="max">Max (DeepSeek, GLM peak)</option>
            </select>
          </SettingsRow>
        )}
        <SettingsToggle
          trailing
          id="ai-show-reasoning"
          checked={localAIConfig.showReasoning !== false}
          onChange={(checked) =>
            setDraft((prev) => ({ ...prev, ai: { ...prev.ai, showReasoning: checked } }))
          }
          label="Show reasoning"
        />
      </SettingsGroup>

      <SamplerGroup {...props} />

      <section id="ai-clear" className="scroll-mt-4">
        <div className="overflow-hidden rounded-lg border border-border bg-surface">
          <SettingsRow
            id="ai-clear-row"
            label="Clear AI settings"
            description={
              showClearConfirm
                ? 'Removes key, URL and model. Presets stay, without keys. Characters are untouched.'
                : 'Keys are stored in this browser. Removes key, URL and model; presets stay.'
            }
          >
            {showClearConfirm ? (
              <>
                <button
                  type="button"
                  onClick={() => void handleClearAISettings()}
                  disabled={isClearing}
                  className={`${buttonClass} bg-danger text-danger-fg hover:opacity-90`}
                >
                  {isClearing ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden />
                  ) : (
                    <Trash2 className="h-3.5 w-3.5" aria-hidden />
                  )}
                  {isClearing ? 'Clearing…' : 'Clear'}
                </button>
                <button
                  type="button"
                  onClick={() => setShowClearConfirm(false)}
                  disabled={isClearing}
                  className={`${buttonClass} text-fg-muted hover:bg-hover hover:text-fg`}
                >
                  Cancel
                </button>
              </>
            ) : (
              <button
                type="button"
                onClick={() => setShowClearConfirm(true)}
                className={`${buttonClass} border border-danger/40 text-danger hover:bg-danger-soft`}
              >
                <Trash2 className="h-3.5 w-3.5" aria-hidden />
                Clear…
              </button>
            )}
          </SettingsRow>
        </div>
      </section>
    </div>
  );
};
