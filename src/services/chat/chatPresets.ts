import { normalizeModelBinding } from '../resolveOperationConfig';
import { activePersona, normalizePersonaLibrary } from './personaLibrary';
import type {
  ChatWorldInfoSettings,
  ChatPreset,
  ChatPromptBlock,
  ChatPromptBlockId,
  ChatSettings,
} from '../../db/characterTypes';
import {
  DEFAULT_CHAT_PRESET,
  CHAT_PERSONS,
  CHAT_STYLES,
  CHAT_TEXT_SCALE,
  CHAT_WIDTHS,
  DEFAULT_CHAT_WORLD_INFO,
  DEFAULT_GUIDE_PROMPT,
  DEFAULT_PERSON_PROMPTS,
  DEFAULT_SUMMARY_PROMPT,
  SUMMARY_INTERVAL,
  DEFAULT_CHAT_PROMPT_ORDER,
  CHAT_PROMPT_SLOTS,
  defaultChatBlock,
} from '../../db/characterTypes';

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

function bool(value: unknown, fallback: boolean): boolean {
  return typeof value === 'boolean' ? value : fallback;
}

function intIn(value: unknown, fallback: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, Math.round(num(value, fallback))));
}

export function normalizeWorldInfoSettings(raw: unknown): ChatWorldInfoSettings {
  const w = (raw && typeof raw === 'object' ? raw : {}) as Partial<ChatWorldInfoSettings>;
  const d = DEFAULT_CHAT_WORLD_INFO;
  return {
    maxDepth: intIn(w.maxDepth, d.maxDepth, 0, 1000),
    insertionStrategy: w.insertionStrategy === 'character' || w.insertionStrategy === 'global'
      ? w.insertionStrategy : d.insertionStrategy,
    alertOnOverflow: bool(w.alertOnOverflow, d.alertOnOverflow),
    scanDepth: intIn(w.scanDepth, d.scanDepth, 0, 1000),
    budgetPercent: intIn(w.budgetPercent, d.budgetPercent, 1, 100),
    budgetCap: intIn(w.budgetCap, d.budgetCap, 0, 1_000_000),
    recursive: bool(w.recursive, d.recursive),
    maxRecursionSteps: intIn(w.minActivations, 0, 0, 1000) > 0
      ? 0 : intIn(w.maxRecursionSteps, d.maxRecursionSteps, 0, 100),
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
      if (typeof id !== 'string' || seen.has(id)) continue;
      if (id.startsWith('custom:') && id.length > 7) {
        const custom = item.custom;
        if (typeof custom?.content !== 'string') continue;
        seen.add(id);
        order.push({ id, enabled: item.enabled !== false, custom: {
          name: typeof custom.name === 'string' ? custom.name : id.slice(7),
          role: custom.role === 'user' || custom.role === 'assistant' ? custom.role : 'system',
          content: custom.content,
        } });
        continue;
      }
      if (!BLOCK_IDS.has(id)) continue;
      seen.add(id);
      order.push({ id, enabled: item.enabled !== false });
    }
  }
  const names = new Set(order.map((block) => block.custom?.name.trim().toLowerCase()));
  for (const id of DEFAULT_CHAT_PROMPT_ORDER) {
    const slot = CHAT_PROMPT_SLOTS.get(id);
    if (!slot) {
      if (!seen.has(id)) order.push(defaultChatBlock(id));
      continue;
    }
    if (names.has(slot.toLowerCase())) continue;
    const block = defaultChatBlock(id);
    if (seen.has(id)) {
      // Older SillyTavern presets can call the built-in auxiliary slot NSFW.
      if (id !== 'custom:nsfw' || seen.has('custom:cv-auxiliary')) continue;
      block.id = 'custom:cv-auxiliary';
    }
    const after = order.findIndex((item) => item.id === 'worldInfoAfter');
    if (after >= 0) order.splice(after, 0, block);
    else order.push(block);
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
    systemPrompt: typeof p.systemPrompt === 'string' ? p.systemPrompt : DEFAULT_CHAT_PRESET.systemPrompt,
    postHistoryPrompt: typeof p.postHistoryPrompt === 'string' ? p.postHistoryPrompt : '',
    preferCardSystemPrompt: p.preferCardSystemPrompt !== false,
    preferCardPostHistory: p.preferCardPostHistory !== false,
    continueEnabled: p.continueEnabled !== false,
    impersonateEnabled: p.impersonateEnabled !== false,
    continuePrompt: typeof p.continuePrompt === 'string' ? p.continuePrompt : DEFAULT_CHAT_PRESET.continuePrompt,
    impersonatePrompt:
      typeof p.impersonatePrompt === 'string' ? p.impersonatePrompt : DEFAULT_CHAT_PRESET.impersonatePrompt,
    ...(typeof p.worldInfoFormat === 'string' && { worldInfoFormat: p.worldInfoFormat }),
    ...(typeof p.scenarioFormat === 'string' && { scenarioFormat: p.scenarioFormat }),
    ...(typeof p.personalityFormat === 'string' && { personalityFormat: p.personalityFormat }),
    worldInfo: normalizeWorldInfoSettings(p.worldInfo),
    promptOrder: normalizePromptOrder(p.promptOrder),
  };
}

export function cloneDefaultChatPreset(): ChatPreset {
  return {
    ...DEFAULT_CHAT_PRESET,
    worldInfo: { ...DEFAULT_CHAT_PRESET.worldInfo },
    promptOrder: DEFAULT_CHAT_PROMPT_ORDER.map(defaultChatBlock),
  };
}

/** Undefined when blank or unchanged, so the default applies. */
function editedPrompt(raw: unknown, fallback: string): string | undefined {
  const text = typeof raw === 'string' ? raw.trim() : '';
  return text && text !== fallback ? text : undefined;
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
  const personaLibrary = normalizePersonaLibrary(s.personaLibrary, s.persona);
  const { name, description } = activePersona(personaLibrary);
  const summaryPrompt = editedPrompt(s.summaryPrompt, DEFAULT_SUMMARY_PROMPT);
  const guidePrompt = editedPrompt(s.guidePrompt, DEFAULT_GUIDE_PROMPT);
  const personPrompts = Object.fromEntries(CHAT_PERSONS.flatMap((person) => {
    const text = editedPrompt(s.personPrompts?.[person], DEFAULT_PERSON_PROMPTS[person]);
    return text ? [[person, text]] : [];
  }));
  const summaryModel = normalizeModelBinding(s.summaryModel);
  const guideModel = normalizeModelBinding(s.guideModel);
  return {
    presets,
    activePresetId,
    personaLibrary,
    persona: { name, description },
    style: CHAT_STYLES.find((style) => style === s.style) ?? 'cv',
    textSize: typeof s.textSize === 'string' && Object.hasOwn(CHAT_TEXT_SCALE, s.textSize) ? s.textSize : 'default',
    width: CHAT_WIDTHS.find((w) => w === s.width) ?? 'default',
    logToConsole: s.logToConsole === true,
    enterToSend: s.enterToSend !== false,
    personaWarning: s.personaWarning !== false,
    guides: s.guides !== false,
    ...(guidePrompt ? { guidePrompt } : {}),
    ...(guideModel ? { guideModel } : {}),
    impersonatePerson: CHAT_PERSONS.find((person) => person === s.impersonatePerson) ?? 'first',
    ...(Object.keys(personPrompts).length ? { personPrompts } : {}),
    ...(summaryPrompt ? { summaryPrompt } : {}),
    ...(summaryModel ? { summaryModel } : {}),
    summaryReminder: s.summaryReminder === true,
    summaryInterval: intIn(s.summaryInterval, SUMMARY_INTERVAL.default, SUMMARY_INTERVAL.min, SUMMARY_INTERVAL.max),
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
