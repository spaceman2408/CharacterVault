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

  it('replaces same-named presets one for one', () => {
    const twins = ['One.', 'Two.'].map((systemPrompt, i) => ({ ...spicy, id: `twin${i}`, systemPrompt }));
    const incoming = parseChatPresetExport(buildChatPresetExport(twins));
    const prompts = (presets: typeof twins) =>
      mergeImportedChatPresets({ ...chat, presets }, incoming, 'replace').chat.presets.map((p) => [p.name, p.systemPrompt]);
    expect(prompts(twins)).toEqual([['Spicy', 'One.'], ['Spicy', 'Two.']]);
    expect(prompts([spicy])).toEqual([['Spicy', 'One.'], ['Spicy (2)', 'Two.']]);
  });
});

it('round-trips SillyTavern prompt roles and order without connection or sampler fields', async () => {
  const { buildSillyTavernPreset } = await import('../../src/services/chat/chatPresetTransfer');
  const keys = ['main', 'custom', 'nsfw', 'chatHistory', 'jailbreak'];
  const raw = {
    prompts: keys.map((identifier) => ({ identifier, content: identifier, role: 'assistant' })),
    prompt_order: [{ character_id: 100001, order: keys.map((identifier) => ({ identifier, enabled: identifier !== 'nsfw' })) }],
    temperature: 9, api_key: 'secret', wi_format: 'Lore {0}', continue_nudge_prompt: 'go',
  };
  let report;
  const [preset] = parseChatPresetExport(raw, 'Probe', (details) => { report = details; });
  expect(report).toEqual({
    enabled: ['System prompt', 'custom', 'Chat history', 'Post-history instructions'],
    disabled: ['Auxiliary Prompt'],
    extras: ['Continue prompt', 'World info format'],
    skipped: [],
  });
  const output = buildSillyTavernPreset({ ...preset, id: 'probe' });
  expect(output.prompt_order[0].order.slice(0, 5)).toEqual(raw.prompt_order[0].order);
  expect(output.prompts[1]).toMatchObject({ content: 'custom', role: 'assistant' });
  expect(output.wi_format).toBe('Lore {0}');
  expect(output.continue_nudge_prompt).toBe('go');
  expect(JSON.stringify(output)).not.toMatch(/temperature|secret/);
});

it('keeps separate auxiliary and NSFW content and exposes unordered built-ins disabled', () => {
  const [preset] = parseChatPresetExport({
    prompts: [
      { identifier: 'nsfw', name: 'Auxiliary Prompt', content: 'aux' },
      { identifier: 'extra', name: 'NSFW', content: 'extra' },
      { identifier: 'enhanceDefinitions', content: 'enhance' },
    ],
    prompt_order: [{ order: [{ identifier: 'extra' }, { identifier: 'nsfw', enabled: false }] }],
  });
  const slots = preset.promptOrder.filter((block) => block.custom);
  expect(slots.map((block) => [block.custom?.name, block.custom?.content, block.enabled])).toEqual([
    ['NSFW', 'extra', true],
    ['Auxiliary Prompt', 'aux', false],
    ['Enhance Definitions', 'enhance', false],
  ]);
});
