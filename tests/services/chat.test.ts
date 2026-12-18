import { describe, expect, it } from 'vitest';
import type { CharacterSpec, VaultChatNode } from '../../src/db/characterTypes';
import {
  applyChatMacros,
  buildChatPrompt,
  buildChatTree,
  greetingsFromSpec,
  resolveActivePath,
} from '../../src/services/chat';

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
});

describe('buildChatPrompt', () => {
  const names = { char: 'Ava', user: 'Sam' };
  const path = [node('root', null, 0, 'Hi {{user}}'), node('u1', 'root', 1, 'Hello')];

  it('builds system, history and post-history in order', () => {
    const messages = buildChatPrompt({
      spec: { ...spec, post_history_instructions: 'Keep it short, {{char}}.' },
      path,
      names,
      maxInputTokens: 10_000,
    });
    expect(messages.map((m) => m.role)).toEqual(['system', 'assistant', 'user', 'system']);
    expect(messages[0].content).toContain('Ava is a pilot.');
    expect(messages[0].content).not.toContain('Scenario');
    expect(messages[1].content).toBe('Hi Sam');
    expect(messages[3].content).toBe('Keep it short, Ava.');
  });

  it('drops the oldest history first but keeps the newest message', () => {
    const messages = buildChatPrompt({ spec, path, names, maxInputTokens: 0 });
    expect(messages.map((m) => m.content)).toEqual([expect.any(String), 'Hello']);
  });
});
