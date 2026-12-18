import { describe, expect, it } from 'vitest';
import { cloneDefaultChatPreset, normalizeChatSettings } from '../../src/services/chat/chatPresets';
import {
  buildChatPresetExport,
  buildChatPresetExportFilename,
  findChatPresetConflicts,
  mergeImportedChatPresets,
  parseChatPresetExport,
} from '../../src/services/chat/chatPresetTransfer';

const spicy = { ...cloneDefaultChatPreset(), id: 'spicy', name: 'Spicy', systemPrompt: 'Be bold.' };
const chat = normalizeChatSettings({
  presets: [cloneDefaultChatPreset(), spicy],
  activePresetId: 'default',
  persona: { name: 'Sam', description: 'Private.' },
});

describe('chat preset sharing', () => {
  it('round-trips presets without ids or persona', () => {
    const file = JSON.parse(JSON.stringify(buildChatPresetExport([spicy])));
    expect(file.kind).toBe('charactervault-chat-presets');
    expect(file.presets[0]).not.toHaveProperty('id');
    expect(JSON.stringify(file)).not.toContain('Private.');
    const parsed = parseChatPresetExport(file);
    expect(parsed[0]).toMatchObject({ name: 'Spicy', systemPrompt: 'Be bold.' });
    expect(parsed[0].worldInfo.scanDepth).toBe(2);
  });

  it('names the file after a single preset', () => {
    expect(buildChatPresetExportFilename([{ name: 'Spicy Café!' }])).toBe('charactervault-chat-preset-spicy-cafe.json');
    expect(buildChatPresetExportFilename([spicy, spicy], new Date('2026-12-17T00:00:00Z'))).toBe(
      'charactervault-chat-presets-2026-12-17.json',
    );
  });

  it('rejects other files with a clear message', () => {
    expect(() => parseChatPresetExport({ kind: 'charactervault-settings' })).toThrow(/Backup tab/);
    expect(() => parseChatPresetExport({ kind: 'other' })).toThrow(/not a CharacterVault chat preset/);
    expect(() => parseChatPresetExport({ kind: 'charactervault-chat-presets', version: 1, presets: [] })).toThrow(
      /does not contain/,
    );
  });

  it('keeps both by renaming, or replaces in place keeping the id', () => {
    const incoming = parseChatPresetExport(buildChatPresetExport([{ ...spicy, systemPrompt: 'New.' }]));
    expect(findChatPresetConflicts(chat.presets, incoming)).toEqual(['Spicy']);

    const both = mergeImportedChatPresets(chat, incoming, 'keep-both');
    expect(both.chat.presets.map((p) => p.name)).toEqual(['Default', 'Spicy', 'Spicy (2)']);
    expect(both.chat.activePresetId).toBe(both.chat.presets[2].id);
    expect(both.chat.persona).toEqual(chat.persona);

    const replaced = mergeImportedChatPresets(chat, incoming, 'replace');
    expect(replaced.chat.presets).toHaveLength(2);
    expect(replaced.chat.presets[1]).toMatchObject({ id: 'spicy', systemPrompt: 'New.' });
    expect(replaced).toMatchObject({ added: 0, replaced: 1 });
  });
});
