import { v4 as uuidv4 } from 'uuid';
import { CHAT_PROMPT_SLOTS } from '../../db/characterTypes';
import type { ChatPromptBlock, ChatPromptBlockId, ChatPreset, ChatSettings } from '../../db/characterTypes';
import { PERSONALITY_FORMAT, SCENARIO_FORMAT } from './ChatPromptBuilder';
import { CHAT_BLOCK_LABELS, cloneDefaultChatPreset, normalizeChatPreset, normalizePromptOrder } from './chatPresets';

export const CHAT_PRESET_EXPORT_KIND = 'charactervault-chat-presets';
export const CHAT_PRESET_EXPORT_VERSION = 1;

/** A preset as shared: no id, so importing never collides with the importer's own presets. */
export type PortableChatPreset = Omit<ChatPreset, 'id'>;

export interface ChatPresetExportFile {
  kind: typeof CHAT_PRESET_EXPORT_KIND;
  version: typeof CHAT_PRESET_EXPORT_VERSION;
  exportedAt: string;
  presets: PortableChatPreset[];
}

export type ChatPresetImportStrategy = 'replace' | 'keep-both';

export interface SillyTavernImportReport {
  enabled: string[];
  disabled: string[];
  extras: string[];
  skipped: string[];
}

export interface ChatPresetImportResult {
  chat: ChatSettings;
  added: number;
  replaced: number;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function nameKey(name: string): string {
  return name.trim().toLowerCase();
}

function slug(name: string): string {
  const out = name
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 50)
    .replace(/-+$/g, '');
  return out || 'preset';
}

export function buildChatPresetExport(presets: readonly ChatPreset[], now: Date = new Date()): ChatPresetExportFile {
  if (presets.length === 0) throw new Error('No presets to export.');
  return {
    kind: CHAT_PRESET_EXPORT_KIND,
    version: CHAT_PRESET_EXPORT_VERSION,
    exportedAt: now.toISOString(),
    presets: presets.map(({ id: _id, ...rest }) => {
      void _id;
      return { ...rest, name: rest.name.trim() || 'Untitled' };
    }),
  };
}

export function buildChatPresetExportFilename(presets: readonly Pick<ChatPreset, 'name'>[], now: Date = new Date()): string {
  if (presets.length === 1) return `charactervault-chat-preset-${slug(presets[0].name)}.json`;
  return `charactervault-chat-presets-${now.toISOString().slice(0, 10)}.json`;
}

export function parseChatPresetExport(input: unknown, filename = 'Imported preset', report?: (details: SillyTavernImportReport) => void): PortableChatPreset[] {
  if (!isRecord(input)) throw new Error('That file is not a CharacterVault chat preset file.');
  if (!input.kind && Array.isArray(input.prompts) && Array.isArray(input.prompt_order)) {
    return [readSillyTavernPreset(input, filename, report)];
  }
  if (input.kind === 'charactervault-settings') {
    throw new Error('That file is a full settings backup. Import it from the Backup tab instead.');
  }
  if (input.kind !== CHAT_PRESET_EXPORT_KIND) throw new Error('That file is not a CharacterVault chat preset file.');
  if (input.version !== CHAT_PRESET_EXPORT_VERSION) {
    throw new Error(
      `Unsupported chat preset file version (${String(input.version)}). Expected version ${CHAT_PRESET_EXPORT_VERSION}.`,
    );
  }
  if (!Array.isArray(input.presets)) throw new Error('Chat preset file is missing its presets list.');
  const presets: PortableChatPreset[] = [];
  for (const raw of input.presets) {
    if (!isRecord(raw)) continue;
    const preset = normalizeChatPreset({ ...raw, id: 'import' });
    if (!preset) continue;
    const { id: _id, ...rest } = preset;
    void _id;
    presets.push({ ...rest, name: rest.name.trim() || 'Imported preset' });
  }
  if (presets.length === 0) throw new Error('Chat preset file does not contain any presets.');
  return presets;
}

export function findChatPresetConflicts(existing: readonly ChatPreset[], incoming: readonly PortableChatPreset[]): string[] {
  const taken = new Set(existing.map((p) => nameKey(p.name)));
  return incoming.filter((p) => taken.has(nameKey(p.name))).map((p) => p.name);
}

export function uniquePresetName(base: string, presets: readonly Pick<ChatPreset, 'name'>[]): string {
  const taken = new Set(presets.map((p) => nameKey(p.name)));
  if (!taken.has(nameKey(base))) return base;
  let n = 2;
  while (taken.has(nameKey(`${base} (${n})`))) n += 1;
  return `${base} (${n})`;
}

/** Adds the presets (or overwrites same-named ones) and makes the first imported one active. */
export function mergeImportedChatPresets(
  chat: ChatSettings,
  incoming: readonly PortableChatPreset[],
  strategy: ChatPresetImportStrategy,
): ChatPresetImportResult {
  const presets = chat.presets.map((p) => ({ ...p }));
  const written = new Set<string>();
  let firstId: string | null = null;
  let added = 0;
  let replaced = 0;

  for (const item of incoming) {
    const match = presets.findIndex((p) => !written.has(p.id) && nameKey(p.name) === nameKey(item.name));
    if (match !== -1 && strategy === 'replace') {
      presets[match] = { ...item, id: presets[match].id, name: presets[match].name };
      written.add(presets[match].id);
      firstId ??= presets[match].id;
      replaced += 1;
      continue;
    }
    const created: ChatPreset = { ...item, id: uuidv4(), name: uniquePresetName(item.name, presets) };
    presets.push(created);
    written.add(created.id);
    firstId ??= created.id;
    added += 1;
  }

  return { chat: { ...chat, presets, activePresetId: firstId ?? chat.activePresetId }, added, replaced };
}

export function downloadChatPresetExport(file: ChatPresetExportFile | ReturnType<typeof buildSillyTavernPreset>, filename: string): void {
  if (typeof document === 'undefined') return;
  const blob = new Blob([JSON.stringify(file, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  // Delay revocation so Firefox finishes reading the blob URL before it is freed.
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

const identifiers: Record<ChatPromptBlockId, string> = {
  main: 'main',
  worldInfoBefore: 'worldInfoBefore',
  persona: 'personaDescription',
  description: 'charDescription',
  personality: 'charPersonality',
  scenario: 'scenario',
  worldInfoAfter: 'worldInfoAfter',
  examples: 'dialogueExamples',
  history: 'chatHistory',
  postHistory: 'jailbreak',
};

function readSillyTavernPreset(raw: Record<string, unknown>, filename: string, report?: (details: SillyTavernImportReport) => void) {
  const prompts = new Map<string, Record<string, unknown>>();
  for (const p of raw.prompts as unknown[]) {
    if (isRecord(p) && typeof p.identifier === 'string') prompts.set(p.identifier, p);
  }
  const groups = (raw.prompt_order as unknown[]).filter(isRecord);
  const group = groups.find((g) => Number(g.character_id) === 100001) ?? groups[0];
  if (!Array.isArray(group?.order) || !prompts.size) throw new Error('Missing SillyTavern prompts or order.');
  const blocks: ChatPromptBlock[] = [];
  const skipped: string[] = [];
  const ids = new Map(Object.entries(identifiers).map(([id, key]) => [key, id as ChatPromptBlockId]));
  if (groups.length > 1) skipped.push('Other character-specific prompt orders');
  const addPrompt = (key: string, p: Record<string, unknown>, enabled: boolean) => {
    const name = typeof p.name === 'string' && p.name.trim() ? p.name : CHAT_PROMPT_SLOTS.get(`custom:${key}`) ?? key;
    blocks.push({
      id: `custom:${key}`,
      enabled,
      custom: {
        name,
        role: p.role === 'assistant' || p.role === 'user' ? p.role : 'system',
        content: typeof p.content === 'string' ? p.content : '',
      },
    });
    if (p.injection_position || (Array.isArray(p.injection_trigger) && p.injection_trigger.length)) {
      skipped.push(`Depth or trigger rules for ${name}`);
    }
  };
  const ordered = new Set<string>();
  for (const row of group.order) {
    if (!isRecord(row) || typeof row.identifier !== 'string' || ordered.has(row.identifier)) continue;
    const key = row.identifier;
    ordered.add(key);
    const id = ids.get(key);
    const enabled = row.enabled !== false;
    const p = prompts.get(key);
    if (id) {
      blocks.push({ id, enabled });
      if (id === 'history' && !enabled) skipped.push('Disabled history setting (chat history stays on)');
    } else if (p && !p.marker && (typeof p.content === 'string' || CHAT_PROMPT_SLOTS.has(`custom:${key}`))) {
      addPrompt(key, p, enabled);
    } else skipped.push(key);
  }
  if (!blocks.length) throw new Error('No supported prompts in SillyTavern order.');
  for (const [key, prompt] of prompts) {
    if (ordered.has(key)) continue;
    const slot = CHAT_PROMPT_SLOTS.get(`custom:${key}`);
    if (slot && typeof prompt.content === 'string') {
      addPrompt(key, prompt, false);
    } else skipped.push(String(prompt.name || key) + ' (outside the prompt order)');
  }
  const { id: _id, ...base } = cloneDefaultChatPreset();
  void _id;
  const text = (value: unknown, fallback = '') => typeof value === 'string' ? value : fallback;
  const promptOrder = normalizePromptOrder(blocks);
  const importedIds = new Set(blocks.map(({ id }) => id));
  for (const block of promptOrder) {
    if (!importedIds.has(block.id)) block.enabled = block.id === 'history';
  }
  const fields = {
    impersonation_prompt: 'Impersonation prompt',
    continue_nudge_prompt: 'Continue prompt',
    wi_format: 'World info format',
    scenario_format: 'Scenario format',
    personality_format: 'Personality format',
  };
  const details: SillyTavernImportReport = {
    enabled: [],
    disabled: [],
    extras: Object.entries(fields).filter(([key]) => typeof raw[key] === 'string').map(([, label]) => label),
    skipped,
  };
  for (const block of promptOrder) {
    if (!importedIds.has(block.id)) continue;
    const list = block.enabled ? details.enabled : details.disabled;
    list.push(block.custom?.name || CHAT_BLOCK_LABELS[block.id] || block.id.slice(7));
  }
  report?.(details);
  return {
    ...base,
    name: text(raw.name).trim() || filename,
    systemPrompt: text(prompts.get('main')?.content),
    postHistoryPrompt: text(prompts.get('jailbreak')?.content),
    impersonatePrompt: text(raw.impersonation_prompt, base.impersonatePrompt),
    continuePrompt: text(raw.continue_nudge_prompt, base.continuePrompt),
    worldInfoFormat: text(raw.wi_format, '{0}'),
    scenarioFormat: text(raw.scenario_format, '{{scenario}}'),
    personalityFormat: text(raw.personality_format, '{{personality}}'),
    promptOrder,
  };
}

export function buildSillyTavernPreset(preset: ChatPreset) {
  const prompts = preset.promptOrder.map(({ id, custom }) => {
    const identifier = custom ? id.slice(7) : identifiers[id];
    const content = id === 'main' ? preset.systemPrompt : id === 'postHistory' ? preset.postHistoryPrompt : custom?.content;
    return {
      identifier,
      name: custom?.name ?? CHAT_BLOCK_LABELS[id],
      role: custom?.role ?? 'system',
      system_prompt: !custom || identifier === 'nsfw' || identifier === 'enhanceDefinitions',
      ...(content === undefined ? { marker: true } : { content }),
    };
  });
  return {
    prompts,
    prompt_order: [{ character_id: 100001, order: prompts.map(({ identifier }, i) => ({
      identifier, enabled: preset.promptOrder[i].enabled,
    })) }],
    impersonation_prompt: preset.impersonateEnabled ? preset.impersonatePrompt : '',
    continue_nudge_prompt: preset.continueEnabled ? preset.continuePrompt : '',
    wi_format: preset.worldInfoFormat ?? '{0}',
    personality_format: preset.personalityFormat ?? PERSONALITY_FORMAT,
    scenario_format: preset.scenarioFormat ?? SCENARIO_FORMAT,
  };
}
