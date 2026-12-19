import type {
  ChatReasoningSettings,
  ChatWorldInfoSettings,
  ReasoningEffort,
  ChatPreset,
  ChatPromptBlock,
  ChatPromptBlockId,
  ChatSettings,
  SamplerSettings,
} from '../../db/characterTypes';
import {
  clampContextLength,
  DEFAULT_CHAT_PRESET,
  CHAT_STYLES,
  DEFAULT_CHAT_REASONING,
  DEFAULT_CHAT_WORLD_INFO,
  DEFAULT_CHAT_PROMPT_ORDER,
  MAX_TOKENS_LIMIT,
} from '../../db/characterTypes';

export const CHAT_MAX_TOKENS_LIMIT = MAX_TOKENS_LIMIT;

export const CHAT_BLOCK_LABELS: Record<ChatPromptBlockId, string> = {
  main: 'System prompt',
  worldInfoBefore: 'World info (before)',
  persona: 'Persona',
  description: 'Description',
  personality: 'Personality',
  scenario: 'Scenario',
  worldInfoAfter: 'World info (after)',
  examples: 'Example messages',
  history: 'Chat history',
  postHistory: 'Post-history instructions',
};

const BLOCK_IDS = new Set<string>(DEFAULT_CHAT_PROMPT_ORDER);

function num(value: unknown, fallback: number): number {
  return typeof value === 'number' && Number.isFinite(value) ? value : fallback;
}

function normalizeSampler(raw: unknown): SamplerSettings {
  const s = (raw && typeof raw === 'object' ? raw : {}) as Partial<SamplerSettings>;
  const d = DEFAULT_CHAT_PRESET.sampler;
  return {
    temperature: Math.min(2, Math.max(0, num(s.temperature, d.temperature))),
    topP: Math.min(1, Math.max(0, num(s.topP, d.topP))),
    contextLength: clampContextLength(num(s.contextLength, d.contextLength)),
    maxTokens: Math.min(CHAT_MAX_TOKENS_LIMIT, Math.max(16, Math.round(num(s.maxTokens, d.maxTokens)))),
  };
}

function bool(value: unknown, fallback: boolean): boolean {
  return typeof value === 'boolean' ? value : fallback;
}

function intIn(value: unknown, fallback: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, Math.round(num(value, fallback))));
}

const REASONING_EFFORTS: readonly ReasoningEffort[] = ['minimal', 'low', 'medium', 'high', 'xhigh', 'max'];

export function normalizeReasoningSettings(raw: unknown): ChatReasoningSettings {
  const r = (raw && typeof raw === 'object' ? raw : {}) as Partial<ChatReasoningSettings>;
  const d = DEFAULT_CHAT_REASONING;
  return {
    request: bool(r.request, d.request),
    effort: REASONING_EFFORTS.find((e) => e === r.effort) ?? d.effort,
    show: bool(r.show, d.show),
  };
}

export function normalizeWorldInfoSettings(raw: unknown): ChatWorldInfoSettings {
  const w = (raw && typeof raw === 'object' ? raw : {}) as Partial<ChatWorldInfoSettings>;
  const d = DEFAULT_CHAT_WORLD_INFO;
  return {
    scanDepth: intIn(w.scanDepth, d.scanDepth, 0, 1000),
    budgetPercent: intIn(w.budgetPercent, d.budgetPercent, 1, 100),
    budgetCap: intIn(w.budgetCap, d.budgetCap, 0, 1_000_000),
    recursive: bool(w.recursive, d.recursive),
    maxRecursionSteps: intIn(w.maxRecursionSteps, d.maxRecursionSteps, 0, 100),
    includeNames: bool(w.includeNames, d.includeNames),
    minActivations: intIn(w.minActivations, d.minActivations, 0, 1000),
    caseSensitive: bool(w.caseSensitive, d.caseSensitive),
    matchWholeWords: bool(w.matchWholeWords, d.matchWholeWords),
    useGroupScoring: bool(w.useGroupScoring, d.useGroupScoring),
  };
}

/** Keeps the saved order, drops unknown ids, appends any missing block, and history is always on. */
export function normalizePromptOrder(raw: unknown): ChatPromptBlock[] {
  const seen = new Set<ChatPromptBlockId>();
  const order: ChatPromptBlock[] = [];
  if (Array.isArray(raw)) {
    for (const item of raw) {
      const id = (item as Partial<ChatPromptBlock> | null)?.id;
      if (typeof id !== 'string' || !BLOCK_IDS.has(id) || seen.has(id as ChatPromptBlockId)) continue;
      seen.add(id as ChatPromptBlockId);
      order.push({ id: id as ChatPromptBlockId, enabled: (item as ChatPromptBlock).enabled !== false });
    }
  }
  for (const id of DEFAULT_CHAT_PROMPT_ORDER) {
    if (!seen.has(id)) order.push({ id, enabled: true });
  }
  return order.map((block) => (block.id === 'history' ? { ...block, enabled: true } : block));
}

export function normalizeChatPreset(raw: unknown): ChatPreset | null {
  if (!raw || typeof raw !== 'object') return null;
  const p = raw as Partial<ChatPreset>;
  if (typeof p.id !== 'string' || !p.id) return null;
  return {
    id: p.id,
    name: typeof p.name === 'string' ? p.name : '',
    sampler: normalizeSampler(p.sampler),
    systemPrompt: typeof p.systemPrompt === 'string' ? p.systemPrompt : DEFAULT_CHAT_PRESET.systemPrompt,
    postHistoryPrompt: typeof p.postHistoryPrompt === 'string' ? p.postHistoryPrompt : '',
    preferCardSystemPrompt: p.preferCardSystemPrompt !== false,
    preferCardPostHistory: p.preferCardPostHistory !== false,
    continuePrompt: typeof p.continuePrompt === 'string' ? p.continuePrompt : DEFAULT_CHAT_PRESET.continuePrompt,
    impersonatePrompt:
      typeof p.impersonatePrompt === 'string' ? p.impersonatePrompt : DEFAULT_CHAT_PRESET.impersonatePrompt,
    worldInfo: normalizeWorldInfoSettings(p.worldInfo),
    reasoning: normalizeReasoningSettings(p.reasoning),
    promptOrder: normalizePromptOrder(p.promptOrder),
  };
}

export function cloneDefaultChatPreset(): ChatPreset {
  return {
    ...DEFAULT_CHAT_PRESET,
    sampler: { ...DEFAULT_CHAT_PRESET.sampler },
    worldInfo: { ...DEFAULT_CHAT_PRESET.worldInfo },
    reasoning: { ...DEFAULT_CHAT_PRESET.reasoning },
    promptOrder: DEFAULT_CHAT_PRESET.promptOrder.map((block) => ({ ...block })),
  };
}

export function normalizeChatSettings(raw: unknown): ChatSettings {
  const s = (raw && typeof raw === 'object' ? raw : {}) as Partial<ChatSettings>;
  const ids = new Set<string>();
  const presets: ChatPreset[] = [];
  for (const item of Array.isArray(s.presets) ? s.presets : []) {
    const preset = normalizeChatPreset(item);
    if (!preset || ids.has(preset.id)) continue;
    ids.add(preset.id);
    presets.push(preset);
  }
  if (presets.length === 0) presets.push(cloneDefaultChatPreset());
  const activePresetId =
    typeof s.activePresetId === 'string' && ids.has(s.activePresetId) ? s.activePresetId : presets[0].id;
  const persona = (s.persona && typeof s.persona === 'object' ? s.persona : {}) as Partial<ChatSettings['persona']>;
  return {
    presets,
    activePresetId,
    persona: {
      name: typeof persona.name === 'string' ? persona.name : '',
      description: typeof persona.description === 'string' ? persona.description : '',
    },
    style: CHAT_STYLES.find((style) => style === s.style) ?? 'cv',
  };
}

export function activeChatPreset(settings: ChatSettings): ChatPreset {
  return settings.presets.find((p) => p.id === settings.activePresetId) ?? settings.presets[0];
}

export function validateChatSettings(settings: ChatSettings): string | null {
  if (settings.presets.length === 0) return 'Chat needs at least one preset';
  const blank = settings.presets.some((p) => !p.name.trim());
  return blank ? 'Chat presets need a name' : null;
}
