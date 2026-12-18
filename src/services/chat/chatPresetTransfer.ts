import { v4 as uuidv4 } from 'uuid';
import type { ChatPreset, ChatSettings } from '../../db/characterTypes';
import { normalizeChatPreset } from './chatPresets';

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

export function parseChatPresetExport(input: unknown): PortableChatPreset[] {
  if (!isRecord(input)) throw new Error('That file is not a CharacterVault chat preset file.');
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

function uniqueName(base: string, taken: ReadonlySet<string>): string {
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
  const taken = new Set(presets.map((p) => nameKey(p.name)));
  let firstId: string | null = null;
  let added = 0;
  let replaced = 0;

  for (const item of incoming) {
    const match = presets.findIndex((p) => nameKey(p.name) === nameKey(item.name));
    if (match !== -1 && strategy === 'replace') {
      presets[match] = { ...item, id: presets[match].id, name: presets[match].name };
      firstId ??= presets[match].id;
      replaced += 1;
      continue;
    }
    const name = uniqueName(item.name, taken);
    taken.add(nameKey(name));
    const created: ChatPreset = { ...item, id: uuidv4(), name };
    presets.push(created);
    firstId ??= created.id;
    added += 1;
  }

  return { chat: { ...chat, presets, activePresetId: firstId ?? chat.activePresetId }, added, replaced };
}

export function downloadChatPresetExport(file: ChatPresetExportFile, filename: string): void {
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
