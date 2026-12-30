import { describe, expect, it } from 'vitest';
import type { CharacterSpec, ChatPreset, VaultChatNode } from '../../src/db/characterTypes';
import {
  applyChatMacros,
  assembleChatPrompt,
  buildChatPrompt,
  buildChatPromptParts,
  buildChatTree,
  cloneDefaultChatPreset,
  deepestLeaf,
  moveLeaf,
  rememberedLeaf,
  greetingsFromSpec,
  greetingForPersona,
  joinContinuation,
  normalizeChatSettings,
  normalizePromptOrder,
  parseExampleBlocks,
  resolveActivePath,
  subtreeIds,
} from '../../src/services/chat';
import { EMPTY_WORLD_INFO } from '../../src/services/chat/worldInfo';
import { DEFAULT_SETTINGS } from '../../src/db/characterTypes';
import { formatChatText } from '../../src/pages/chat/formatChatText';
import type React from 'react';

function node(id: string, parentId: string | null, order: number, text = id): VaultChatNode {
  return {
    id,
    chatId: 'c',
    parentId,
    role: order % 2 === 0 ? 'character' : 'user',
    swipes: [text],
    activeSwipe: 0,
    createdAt: new Date(Date.UTC(2026, 0, 1, 0, 0, order)).toISOString(),
  };
}

const spec = {
  name: 'Ava',
  description: '{{char}} is a pilot.',
  personality: 'Bold',
  scenario: '',
  first_mes: 'Hi {{user}}',
  mes_example: '',
  system_prompt: '',
  post_history_instructions: '',
  alternate_greetings: ['Hey', '  '],
  physical_description: '',
} as CharacterSpec;

describe('chat tree', () => {
  const nodes = [
    node('root', null, 0),
    node('u1', 'root', 1),
    node('a1', 'u1', 2),
    node('u2', 'root', 3),
    node('a2', 'u2', 4),
  ];
  const tree = buildChatTree(nodes);

  it('follows the given leaf back to the root', () => {
    expect(resolveActivePath(tree, 'a1').map((n) => n.id)).toEqual(['root', 'u1', 'a1']);
  });

  it('stops at an inner node when it is the leaf', () => {
    expect(resolveActivePath(tree, 'u2').map((n) => n.id)).toEqual(['root', 'u2']);
  });

  it('falls back to the newest branch when the leaf is missing', () => {
    expect(resolveActivePath(tree, 'gone').map((n) => n.id)).toEqual(['root', 'u2', 'a2']);
    expect(resolveActivePath(tree, null).map((n) => n.id)).toEqual(['root', 'u2', 'a2']);
  });

  it('orders siblings by creation time', () => {
    expect(tree.children.get('root')?.map((n) => n.id)).toEqual(['u1', 'u2']);
  });

  it('collects a node and every branch below it', () => {
    expect(subtreeIds(tree, 'root').sort()).toEqual(['a1', 'a2', 'root', 'u1', 'u2']);
    expect(subtreeIds(tree, 'u1').sort()).toEqual(['a1', 'u1']);
  });

  it('finds the newest leaf below a node', () => {
    expect(deepestLeaf(tree, 'root')).toBe('a2');
    expect(deepestLeaf(tree, 'u1')).toBe('a1');
  });

  it('returns an empty path for an empty chat', () => {
    expect(resolveActivePath(buildChatTree([]), null)).toEqual([]);
  });
});

describe('greetingsFromSpec', () => {
  it('puts first_mes first and drops blank greetings', () => {
    expect(greetingsFromSpec(spec)).toEqual(['Hi {{user}}', 'Hey']);
  });
});

describe('applyChatMacros', () => {
  it('replaces char and user in either form', () => {
    expect(applyChatMacros('{{char}} meets {{USER}}, <BOT> and <user>', { char: 'Ava', user: 'Sam' })).toBe(
      'Ava meets Sam, Ava and Sam',
    );
  });

  it('fills card fields before names so macros inside them resolve', () => {
    expect(
      applyChatMacros('{{description}}{{newline}}{{// hidden}}{{noop}}{{persona}}', {
        char: 'Ava',
        user: 'Sam',
        description: '{{char}} flies',
        persona: '{{user}} walks',
      }),
    ).toBe('Ava flies\nSam walks');
  });

  it('leaves {{original}} alone when there is nothing to insert', () => {
    expect(applyChatMacros('{{original}}', { char: 'A', user: 'B' })).toBe('{{original}}');
    expect(applyChatMacros('x {{original}} y', { char: 'A', user: 'B', original: '$&' })).toBe('x $& y');
  });
});

describe('parseExampleBlocks', () => {
  it('splits on <START> and drops empty blocks', () => {
    expect(parseExampleBlocks('<START>\na\n<start>\n\n<START>b')).toEqual(['a', 'b']);
  });
});

describe('chat presets', () => {
  it('keeps saved order, drops unknown blocks, appends missing ones and forces history on', () => {
    const order = normalizePromptOrder([
      { id: 'history', enabled: false },
      { id: 'bogus', enabled: true },
      { id: 'main', enabled: false },
      { id: 'main', enabled: true },
    ]);
    expect(order.slice(0, 2)).toEqual([
      { id: 'history', enabled: true },
      { id: 'main', enabled: false },
    ]);
    expect(order).toHaveLength(13);
    expect(order.filter((block) => block.custom).map((block) => block.custom?.name)).toEqual([
      'Enhance Definitions', 'Auxiliary Prompt', 'NSFW',
    ]);
  });

  it('falls back to the default preset and a valid active id', () => {
    const settings = normalizeChatSettings({ presets: [], activePresetId: 'gone' });
    expect(settings.presets).toHaveLength(1);
    expect(settings.activePresetId).toBe(settings.presets[0].id);
  });
});

describe('buildChatPrompt', () => {
  const names = { char: 'Ava', user: 'Sam' };
  const path = [node('root', null, 0, 'Hi {{user}}'), node('u1', 'root', 1, 'Hello')];
  const preset = (patch: Partial<ChatPreset> = {}): ChatPreset => ({ ...cloneDefaultChatPreset(), ...patch });
  const sampler = DEFAULT_SETTINGS.sampler;

  it('follows the default SillyTavern order', () => {
    const messages = buildChatPrompt({
      spec: { ...spec, scenario: 'At sea', mes_example: '<START>\n{{user}}: hi\n{{char}}: yo' },
      path,
      names,
      preset: preset({ postHistoryPrompt: 'Be brief.' }),
      sampler,
      persona: '{{user}} is a sailor.',
      worldInfo: { ...EMPTY_WORLD_INFO, before: 'WI-before', after: 'WI-after' },
    });
    expect(messages.map((m) => m.content)).toEqual([
      expect.stringContaining('fictional chat between Ava and Sam'),
      'WI-before',
      'Sam is a sailor.',
      'Ava is a pilot.',
      "[Ava's personality: Bold]",
      '[Circumstances and context of the dialogue: At sea]',
      'WI-after',
      '[Example Chat]\nSam: hi\nAva: yo',
      'Hi Sam',
      'Hello',
      'Be brief.',
    ]);
    expect(messages.at(-3)?.role).toBe('assistant');
    expect(messages.at(-2)?.role).toBe('user');
  });

  it("uses the card's prompts with {{original}} when preferred", () => {
    const messages = buildChatPrompt({
      spec: { ...spec, system_prompt: 'Card. {{original}}', post_history_instructions: 'Card post' },
      path,
      names,
      preset: preset({ systemPrompt: 'Preset for {{char}}', postHistoryPrompt: 'Preset post' }),
      sampler: DEFAULT_SETTINGS.sampler,
    });
    expect(messages[0].content).toBe('Card. Preset for Ava');
    expect(messages.at(-1)?.content).toBe('Card post');
  });

  it("ignores the card's prompts when not preferred", () => {
    const messages = buildChatPrompt({
      spec: { ...spec, system_prompt: 'Card', post_history_instructions: 'Card post' },
      path,
      names,
      preset: preset({ preferCardSystemPrompt: false, preferCardPostHistory: false, postHistoryPrompt: 'P' }),
      sampler: DEFAULT_SETTINGS.sampler,
    });
    expect(messages[0].content).toContain('fictional chat');
    expect(messages.at(-1)?.content).toBe('P');
  });

  it('suppresses disabled action prompts without clearing them', () => {
    const base = preset({ continueEnabled: false, impersonateEnabled: false });
    for (const mode of ['continue', 'impersonate'] as const) {
      const input = { mode, character: { data: { spec } }, path, names, sampler };
      expect(assembleChatPrompt({ ...input, preset: base }).parts.some((p) => p.section === 'nudge')).toBe(false);
      expect(assembleChatPrompt({ ...input, preset: preset() }).parts.at(-1)?.section).toBe('nudge');
    }
  });

  it('keeps disabled slot text and sends only enabled prompts', () => {
    const base = preset();
    for (const block of base.promptOrder) {
      if (block.custom) block.custom.content = block.custom.name;
      block.enabled = block.id === 'custom:nsfw' || block.id === 'history';
    }
    const messages = buildChatPrompt({ spec, path, names, preset: base, sampler });
    expect(messages.map((m) => m.content)).toEqual(['Auxiliary Prompt', 'Hi Sam', 'Hello']);
    expect(preset().promptOrder.find((b) => b.custom)?.custom?.content).toBe('');
  });

  it('keeps custom prompt names, roles and positions when saving and assembling', () => {
    const base = preset();
    base.promptOrder.splice(1, 0, {
      id: 'custom:style', enabled: true,
      custom: { name: 'Style', role: 'user', content: 'Describe {{char}}.' },
    });
    base.promptOrder.push({
      id: 'custom:reply', enabled: true,
      custom: { name: 'Opening', role: 'assistant', content: 'Once upon a time' },
    });
    const saved = normalizeChatSettings({ presets: [base] }).presets[0];
    const { parts } = buildChatPromptParts({ spec, path, names, preset: saved, sampler });
    expect(parts[1]).toMatchObject({ label: 'Style', message: { role: 'user', content: 'Describe Ava.' } });
    expect(parts.at(-1)).toMatchObject({ label: 'Opening', message: { role: 'assistant', content: 'Once upon a time' } });
  });

  it('honours custom order and disabled blocks', () => {
    const base = preset();
    const order = base.promptOrder.filter((b) => b.id !== 'description');
    order.splice(order.findIndex((b) => b.id === 'history') + 1, 0, { id: 'description', enabled: true });
    const messages = buildChatPrompt({
      spec,
      path,
      names,
      preset: preset({ promptOrder: order.map((b) => (b.id === 'personality' ? { ...b, enabled: false } : b)) }),
      sampler: DEFAULT_SETTINGS.sampler,
    });
    expect(messages.map((m) => m.content)).toEqual([
      expect.stringContaining('fictional chat'),
      'Hi Sam',
      'Hello',
      'Ava is a pilot.',
    ]);
  });

  it('drops oldest history, then examples, but keeps the newest message', () => {
    const messages = buildChatPrompt({
      spec: { ...spec, mes_example: '<START>example' },
      path,
      names,
      preset: preset(),
      sampler: { temperature: 1, topP: 1, contextLength: 2048, maxTokens: 2048 },
    });
    expect(messages.map((m) => m.content)).not.toContain('Hi Sam');
    expect(messages.some((m) => m.content?.startsWith('[Example Chat]'))).toBe(false);
    expect(messages.at(-1)?.content).toBe('Hello');
  });
});

describe('joinContinuation', () => {
  it('adds a space only between two words', () => {
    expect(joinContinuation('Hello', 'world')).toBe('Hello world');
    expect(joinContinuation('Hello ', 'world')).toBe('Hello world');
    expect(joinContinuation('Hello', ', world')).toBe('Hello, world');
    expect(joinContinuation('Hello', ' world')).toBe('Hello world');
    expect(joinContinuation('He said', '*smiles*')).toBe('He said *smiles*');
  });
});

describe('buildChatPrompt nudge', () => {
  it('puts the nudge last, after post-history', () => {
    const messages = buildChatPrompt({
      spec,
      path: [node('root', null, 0, 'Hi')],
      names: { char: 'Ava', user: 'Sam' },
      preset: { ...cloneDefaultChatPreset(), postHistoryPrompt: 'Post' },
      sampler: DEFAULT_SETTINGS.sampler,
      nudge: 'Write as {{user}}.',
    });
    expect(messages.slice(-2).map((m) => m.content)).toEqual(['Post', 'Write as Sam.']);
  });
});

describe("author's note and persona", () => {
  const path = [node('root', null, 0, 'Hi {{user}}'), node('u1', 'root', 1, 'one'), node('c2', 'u1', 2, 'two')];
  const names = { char: 'Ava', user: 'Sam' };
  const base = { spec, path, names, preset: cloneDefaultChatPreset(), sampler: DEFAULT_SETTINGS.sampler };

  it('injects the note in the chat at its depth and role, wrapped by author\'s note world info', () => {
    const { parts } = buildChatPromptParts({
      ...base,
      worldInfo: { ...EMPTY_WORLD_INFO, anTop: 'top', anBottom: 'bottom' },
      authorsNote: { text: 'Keep {{char}} terse.', position: 'chat', depth: 1, role: 1 },
    });
    const history = parts.filter((p) => p.section === 'history' || p.section === 'authorsNote');
    expect(history.map((p) => p.message.content)).toEqual([
      'Hi Sam',
      'one',
      'top\nKeep Ava terse.\nbottom',
      'two',
    ]);
    expect(parts.find((p) => p.section === 'authorsNote')?.message.role).toBe('user');
  });

  it('places the note before or after the system prompt as a system message', () => {
    const before = buildChatPromptParts({ ...base, authorsNote: { text: 'N', position: 'before', depth: 4, role: 2 } });
    expect(before.parts[0]).toMatchObject({ section: 'authorsNote', message: { role: 'system', content: 'N' } });
    const after = buildChatPromptParts({ ...base, authorsNote: { text: 'N', position: 'after', depth: 4, role: 0 } });
    expect(after.parts.map((p) => p.section).slice(0, 2)).toEqual(['main', 'authorsNote']);
  });

  it('leaves the note out when it and its world info are empty', () => {
    expect(buildChatPromptParts(base).parts.some((p) => p.section === 'authorsNote')).toBe(false);
  });

  it('fills {{user}} and {{persona}} from the persona', () => {
    const messages = buildChatPrompt({ ...base, persona: '{{user}} is a sailor.' });
    expect(messages.map((m) => m.content)).toContain('Sam is a sailor.');
  });

  it('addresses the selected persona in the opening greeting and first reply only until history exists', () => {
    const original = { ...path[0], userName: 'Vantage', swipes: ['Hello', 'Hi {{user}}'], activeSwipe: 1 };
    const greeting = greetingForPersona([original], names.user)!;
    expect(greeting.userName).toBe('Sam');
    expect(greeting.swipes).toEqual(original.swipes);
    const firstTurn = [greeting, { ...path[1], userName: names.user }];
    for (const messages of [[greeting], firstTurn]) {
      const { parts } = buildChatPromptParts({ ...base, path: messages });
      expect(parts.find(p => p.section === 'history')?.message.content).toBe('Hi Sam');
    }
    expect(greetingForPersona(firstTurn, 'Vantage')).toBeNull();
    expect(greetingForPersona([firstTurn[1]], 'Vantage')).toBeNull();
  });

  it('uses the current persona in the prompt and each saved user name in its own message', () => {
    const { parts } = buildChatPromptParts({
      ...base,
      persona: '{{user}} is a sailor.',
      path: [
        { ...node('g', null, 0, 'Hello {{user}}.'), userName: 'Lee' },
        { ...node('a', 'g', 1, 'I am <USER>.'), userName: 'Lee', personaId: 'old' },
        { ...node('b', 'a', 2, 'Welcome {{user}}.'), userName: 'Sam' },
      ],
    });
    expect(parts.find(p => p.section === 'persona')?.message.content).toBe('Sam is a sailor.');
    expect(parts.filter(p => p.section === 'history').map(p => p.message.content)).toEqual([
      'Hello Lee.', 'I am Lee.', 'Welcome Sam.',
    ]);
  });

  it('keeps the persona through settings normalization', () => {
    expect(normalizeChatSettings({ persona: { name: 'Sam', description: 'd' } }).persona).toEqual({
      name: 'Sam',
      description: 'd',
    });
    expect(normalizeChatSettings({}).persona).toEqual({ name: '', description: '' });
  });
});

describe('messages hidden from the AI', () => {
  const path = [node('root', null, 0, 'Hi'), { ...node('u1', 'root', 1, 'secret dragon'), hidden: true }, node('c2', 'u1', 2, 'two')];
  const base = { names: { char: 'Ava', user: 'Sam' }, preset: cloneDefaultChatPreset(), sampler: DEFAULT_SETTINGS.sampler };
  const characterBook = { entries: [{ id: 1, keys: ['dragon'], content: 'Dragon lore', enabled: true, insertion_order: 0, extensions: {} }], extensions: {} };
  const assemble = (mode: 'reply' | 'continue' | 'swipe', nodes: VaultChatNode[], book?: object) =>
    assembleChatPrompt({ ...base, mode, path: nodes, character: { data: { spec, characterBook: book } } as never });
  const sent = (mode: 'reply' | 'continue' | 'swipe', nodes: VaultChatNode[]) =>
    assemble(mode, nodes).parts.filter((p) => p.section === 'history').map((p) => p.message.content);

  it('leaves them out of the history', () => {
    expect(sent('reply', path)).toEqual(['Hi', 'two']);
    expect(sent('swipe', path)).toEqual(['Hi']);
  });

  it('does not let them trigger lorebook entries', () => {
    const shown = path.map((n) => ({ ...n, hidden: false }));
    expect(assemble('reply', shown, characterBook).worldInfo?.scan.activated).toHaveLength(1);
    expect(assemble('reply', path, characterBook).worldInfo?.scan.activated).toHaveLength(0);
  });

  it('still sends a hidden message that is being continued', () => {
    const tip = [path[0], { ...path[2], hidden: true }];
    expect(sent('continue', tip)).toEqual(['Hi', 'two']);
    expect(sent('reply', tip)).toEqual(['Hi']);
  });
});

describe("character's note", () => {
  const path = [node('root', null, 0, 'Hi'), node('u1', 'root', 1, 'one'), node('c2', 'u1', 2, 'two')];
  const base = {
    mode: 'reply' as const, path, names: { char: 'Ava', user: 'Sam' },
    preset: cloneDefaultChatPreset(), sampler: DEFAULT_SETTINGS.sampler,
  };
  const assemble = (depth_prompt: unknown, extra: object = {}) =>
    assembleChatPrompt({ ...base, character: { data: { spec, extensions: { depth_prompt } } }, ...extra }).parts;

  it("sends the card's note at its depth and role with macros filled", () => {
    const parts = assemble({ prompt: '{{char}} is terse with {{user}}.', depth: 1, role: 'user' });
    const chat = parts.filter((p) => p.section === 'history' || p.section === 'characterNote');
    expect(chat.map((p) => p.message.content)).toEqual(['Hi', 'one', 'Ava is terse with Sam.', 'two']);
    expect(parts.find((p) => p.section === 'characterNote')?.message.role).toBe('user');
  });

  it("falls back to SillyTavern's depth 4 and system role", () => {
    const longer = [...path, node('u3', 'c2', 3), node('c4', 'u3', 4), node('u5', 'c4', 5)];
    const chat = assemble({ prompt: 'N' }, { path: longer }).filter((p) => p.section === 'history' || p.section === 'characterNote');
    expect(chat[2]).toMatchObject({ section: 'characterNote', message: { role: 'system', content: 'N' } });
  });

  it("is sent alongside the author's note", () => {
    const parts = assemble(
      { prompt: 'card', depth: 0, role: 'system' },
      { authorsNote: { text: 'mine', position: 'chat', depth: 0, role: 0 } },
    );
    const notes = parts.filter((p) => p.section === 'characterNote' || p.section === 'authorsNote');
    expect(notes.map((p) => p.message.content)).toEqual(['card', 'mine']);
  });

  it('sends nothing for a blank or malformed note', () => {
    for (const value of [undefined, null, 'text', { prompt: '  ', depth: 4 }, { depth: 4 }]) {
      expect(assemble(value).some((p) => p.section === 'characterNote')).toBe(false);
    }
  });
});

describe('chat text formatting', () => {
  it('italicises actions and bolds emphasis without touching other text', () => {
    const nodes = formatChatText('*waves* Hi **there** snake_case _quietly_ 2*3');
    const kinds = nodes.map((n) => (typeof n === 'string' ? n : `${(n as React.ReactElement).type}:${String((n as React.ReactElement<{ children: string }>).props.children)}`));
    expect(kinds).toEqual(['em:waves', ' Hi ', 'strong:there', ' snake_case ', 'em:quietly', ' 2*3']);
  });

  it('marks quoted dialogue, even across an action, but not inch marks', () => {
    const dialogue: string[] = [];
    const collect = (nodes: React.ReactNode[]) => {
      for (const n of nodes) {
        if (typeof n === 'string' || !n) continue;
        const el = n as React.ReactElement<{ className?: string; children: React.ReactNode }>;
        const kids = ([] as React.ReactNode[]).concat(el.props.children);
        if (el.props.className === 'text-(--rp-dialogue)') dialogue.push(kids.join(''));
        else collect(kids);
      }
    };
    collect(formatChatText('He is 6\'2" tall. "I *really* mean it," she said.'));
    expect(dialogue).toEqual(['"I ', 'really', ' mean it,"']);
  });
});

describe('chat thinking', () => {
  it('drops the sampler and thinking that older presets carried', () => {
    const settings = normalizeChatSettings({
      presets: [{ id: 'p', name: 'P', sampler: { temperature: 2 }, reasoning: { request: true } }],
    });
    expect(settings.presets[0]).not.toHaveProperty('sampler');
    expect(settings.presets[0]).not.toHaveProperty('reasoning');
  });

  it('never sends thinking back in the history', () => {
    const thought: VaultChatNode = { ...node('root', null, 0, 'Hi'), reasoning: ['secret plan'] };
    const messages = buildChatPrompt({ spec, path: [thought], names: { char: 'Ava', user: 'Sam' }, preset: cloneDefaultChatPreset(), sampler: DEFAULT_SETTINGS.sampler });
    expect(JSON.stringify(messages)).not.toContain('secret plan');
  });
});

describe('chat style setting', () => {
  it('defaults to the CharacterVault style and drops unknown values', () => {
    expect(normalizeChatSettings(undefined).style).toBe('cv');
    expect(normalizeChatSettings({ style: 'bubbles' }).style).toBe('bubbles');
    expect(normalizeChatSettings(undefined).textSize).toBe('default');
    expect(normalizeChatSettings({ textSize: 'large' }).textSize).toBe('large');
    expect(normalizeChatSettings({ textSize: 'toString' }).textSize).toBe('default');
    expect(normalizeChatSettings(undefined)).toMatchObject({ width: 'default', enterToSend: true });
    expect(normalizeChatSettings({ width: 'wide', enterToSend: false })).toMatchObject({ width: 'wide', enterToSend: false });
    expect(normalizeChatSettings({ width: 'huge' }).width).toBe('default');
    expect(normalizeChatSettings({ style: 'waifu' }).style).toBe('cv');
  });
});

describe('branch navigation', () => {
  // root -> u1 -> (a1 -> u2 -> b1 | b2), a2, a3
  const nodes = [
    node('root', null, 0),
    node('u1', 'root', 1),
    node('a1', 'u1', 2),
    node('a2', 'u1', 4),
    node('a3', 'u1', 6),
    node('u2', 'a1', 3),
    node('b1', 'u2', 4),
    node('b2', 'u2', 6),
  ];
  const tree = buildChatTree(nodes);

  it('reopens a branch where it was left, else at its newest ending', () => {
    expect(rememberedLeaf(tree, {}, 'a1')).toBe('b2');
    expect(rememberedLeaf(tree, { b1: '2026-01-02T00:00:00.000Z', b2: '2026-01-01T00:00:00.000Z' }, 'a1')).toBe('b1');
    // A message and its reply stamped in the same instant: the reply wins.
    expect(rememberedLeaf(tree, { u2: 'T', b1: 'T' }, 'a1')).toBe('b1');
  });

  it('remembers where a jump came from and forgets deleted messages', () => {
    const start = { activeLeafId: 'b1', leafVisits: { b1: 'T1' }, previousLeafId: null };
    const jumped = moveLeaf(start, 'a2', { jump: true, now: 'T2' });
    expect(jumped).toEqual({ activeLeafId: 'a2', leafVisits: { b1: 'T1', a2: 'T2' }, previousLeafId: 'b1' });
    expect(moveLeaf(jumped, 'x', { now: 'T3' }).previousLeafId).toBe('b1');
    const pruned = moveLeaf(jumped, 'u1', { removed: new Set(['b1']), now: 'T3' });
    expect(pruned).toEqual({ activeLeafId: 'u1', leafVisits: { a2: 'T2', u1: 'T3' }, previousLeafId: null });
  });
});

describe('guides', () => {
  const characterBook = { entries: [{ id: 1, keys: ['dragon'], content: 'Dragon lore', enabled: true, insertion_order: 0, extensions: {} }], extensions: {} };
  const assemble = (template: string, text: string, mode: 'reply' | 'impersonate' = 'reply') => assembleChatPrompt({
    mode, path: [node('root', null, 0, 'Hi')], names: { char: 'Ava', user: 'Sam' }, preset: cloneDefaultChatPreset(),
    sampler: DEFAULT_SETTINGS.sampler, character: { data: { spec, characterBook } } as never, guide: { template, text },
  });
  const last = (prompt: ReturnType<typeof assemble>) => prompt.messages.at(-1)?.content;

  it('fills the text in last, macros and dollar signs included', () => {
    expect(last(assemble('[Do: {{input}}]', '{{char}} pays $& now'))).toBe('[Do: Ava pays $& now]');
  });

  it('still sends the text when the prompt has no place for it', () => {
    expect(last(assemble('Follow this:', 'She lies'))).toBe('Follow this:\nShe lies');
  });

  it('goes after the impersonate prompt', () => {
    const prompt = assemble('In first person. {{input}}', '', 'impersonate');
    expect(prompt.parts.slice(-2).map((p) => p.section)).toEqual(['nudge', 'guide']);
    expect(last(prompt)).toBe('In first person.');
    expect(prompt.messages.slice(-2).map((m) => m.role)).toEqual(['user', 'user']);
    expect(prompt.tokens).toBe(prompt.parts.reduce((sum, p) => sum + p.tokens, 0));
  });

  it('triggers lorebook entries', () => {
    expect(assemble('{{input}}', 'A dragon lands').worldInfo?.scan.activated[0]).toMatchObject({ source: 'Guide' });
    expect(assemble('{{input}}', 'Rain').worldInfo?.scan.activated).toHaveLength(0);
  });

  it('saves only prompts that were changed', () => {
    expect(normalizeChatSettings({})).toMatchObject({ guides: true, impersonatePerson: 'first' });
    const saved = normalizeChatSettings({
      guides: false, impersonatePerson: 'nobody', guidePrompt: '  ', personPrompts: { second: 'You: {{input}}', third: ' ' },
    });
    expect(saved).toMatchObject({ guides: false, impersonatePerson: 'first', personPrompts: { second: 'You: {{input}}' } });
    expect(saved).not.toHaveProperty('guidePrompt');
    expect(Object.keys(saved.personPrompts ?? {})).toEqual(['second']);
  });
});
