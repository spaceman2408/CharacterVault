import { describe, expect, it } from 'vitest';
import { parsedActionFromToolCall } from '../../../../src/agent/core/toolCalls';
import { MAX_CREATES_PER_RUN } from '../../../../src/agent/hosts/vault/create';
import type { VaultDraft, VaultRow, VaultSource } from '../../../../src/agent/hosts/vault/source';
import { createVaultTools } from '../../../../src/agent/hosts/vault/tools';
import { formatToolEvent } from '../../../../src/agent/ui/formatToolEvent';
import { toLoopHistory } from '../../../../src/agent/ui/loopHistory';
import {
  CHARACTER_LOOKUP_TOOLS,
  interruptedRunNotice,
  RUN_INTERRUPTED_TOOL,
  toAgentToolEvent,
  writeRecapLine,
} from '../../../../src/agent/ui/notices';

function setup() {
  const made: VaultDraft[] = [];
  const rows: VaultRow[] = [{ type: 'character', id: 'c1', name: 'Mira', tokens: 1, tags: [], description: '', usedAt: '' }];
  const source: VaultSource = {
    list: async () => rows,
    read: async () => undefined,
    create: async (draft) => {
      made.push(draft);
      const id = `n${made.length}`;
      rows.push({ type: draft.type, id, name: draft.name, tokens: 1, tags: [], description: '', usedAt: '' });
      return id;
    },
  };
  const run = createVaultTools(source, () => undefined);
  const create = async (args: Record<string, unknown>) => {
    const action = parsedActionFromToolCall({ id: 'x', name: 'create_item', arguments: JSON.stringify(args) })!;
    return { action, result: (await run(action))! };
  };
  return { made, create };
}

const entry = (name: string, keys: unknown, content: string) => ({ name, keys, content });

describe('create_item', () => {
  it('makes a whole card in one call', async () => {
    const { made, create } = setup();
    const { result } = await create({
      type: 'character', name: 'Maren', description: 'A shipwright.', first_mes: 'You are late.', tags: 'sister, harbor',
      alternate_greetings: ['Ahoy, you.', 'Rain,\nagain.'], creator_notes: 'Hi', height: '6ft',
      entries: [entry('Yard', 'yard, dock', 'Tar.'), entry('Fire', ['fire', 'burn'], 'Long ago, {{char}} ran.')],
    });
    expect(result.message).toBe('Created character “Maren” (2 entries)\nid n1\nSaved in the vault. Your editing tools still change only the open item. To change this one, use update_item with its id.\nignored unknown fields: height');
    expect(made).toHaveLength(1);
    expect(made[0]).toMatchObject({
      type: 'character', name: 'Maren',
      spec: {
        name: 'Maren', description: 'A shipwright.', first_mes: 'You are late.', tags: ['sister', 'harbor'], creator_notes: 'Hi',
        alternate_greetings: ['Ahoy, you.', 'Rain,\nagain.'],
      },
      book: { entries: [{ comment: 'Yard', keys: ['yard', 'dock'] }, { comment: 'Fire', keys: ['fire', 'burn'], content: 'Long ago, {{char}} ran.' }] },
    });
  });

  it.each([
    ['a list written as text', '["Hello, you.", "Rain, again."]', ['Hello, you.', 'Rain, again.']],
    ['that text cut at every comma', ['["Hello', 'you."', '"Rain', 'again."]'], ['Hello, you.', 'Rain, again.']],
    ['cut text with bare quotes and line breaks', ['["*Dawn', 'cold.*\n\n"You', 'there', 'pull."', 'she says."]'], ['*Dawn, cold.*\n\n"You, there, pull.", she says.']],
    ['one plain greeting', 'Hello, you.', ['Hello, you.']],
    ['a greeting that opens with a bracket', ['[Night, rain.] "Hey."', 'Hi.'], ['[Night, rain.] "Hey."', 'Hi.']],
  ])('reads greetings from %s', async (_label, alternate_greetings, expected) => {
    const { made, create } = setup();
    await create({ type: 'character', name: 'Pia', description: 'A ferrywoman.', alternate_greetings });
    expect(made[0]).toMatchObject({ spec: { alternate_greetings: expected } });
  });

  it('rejoins entries that were cut at commas', async () => {
    const { made, create } = setup();
    const text = JSON.stringify([entry('A', 'a, b', 'One, two.')]);
    await create({ type: 'lorebook', name: 'Coast', entries: text.split(',').map((part) => part.trim()) });
    expect(made[0]).toMatchObject({ book: { entries: [{ comment: 'A', keys: ['a', 'b'], content: 'One, two.' }] } });
  });

  it('makes a lorebook and a persona', async () => {
    const { made, create } = setup();
    expect((await create({ type: 'lorebook', name: 'Coast', description: 'Ports', entries: [entry('A', 'a', 'x')] })).result.message)
      .toContain('Created lorebook “Coast” (1 entry)');
    await create({ type: 'persona', name: 'Mira', title: 'Twin', description: 'A twin.' });
    expect(made[0]).toMatchObject({ type: 'lorebook', description: 'Ports', book: { name: 'Coast', description: 'Ports' } });
    expect(made[1]).toEqual({ type: 'persona', name: 'Mira', title: 'Twin', description: 'A twin.' });
  });

  it.each([
    [{ type: 'chat', name: 'A', description: 'b' }, 'type must be'],
    [{ type: 'character', name: ' ', description: 'b' }, 'name is empty'],
    [{ type: 'character', name: 'A' }, 'description is empty'],
    [{ type: 'character', name: ' mira ', description: 'b' }, 'already exists'],
    [{ type: 'lorebook', name: 'A', description: '', entries: 'oops' }, 'entries must be a list'],
    [{ type: 'lorebook', name: 'A', description: '', entries: [entry('A', 'a', 'x'), entry('B', '', 'y')] }, 'entry 2: non-constant entries need'],
  ])('makes nothing from %o', async (args, message) => {
    const { made, create } = setup();
    const { result } = await create(args);
    expect(result.ok).toBe(false);
    expect(result.message).toContain(message);
    expect(made).toEqual([]);
  });

  it('refuses a repeat of its own item and stops at the limit', async () => {
    const { made, create } = setup();
    await create({ type: 'persona', name: 'P', description: 'x' });
    expect((await create({ type: 'persona', name: 'P', description: 'x' })).result.message).toContain('id is n1');
    for (let i = 1; i < MAX_CREATES_PER_RUN; i += 1) await create({ type: 'persona', name: `P${i}`, description: 'x' });
    expect((await create({ type: 'persona', name: 'One more', description: 'x' })).result.message).toContain('limit');
    expect(made).toHaveLength(MAX_CREATES_PER_RUN);
  });
});

describe('a created item in the chat', () => {
  const created = async () => {
    const { action, result } = await setup().create({ type: 'lorebook', name: 'Coast', description: 'Ports', entries: [entry('A', 'a', 'x')] });
    return toAgentToolEvent(result, action, CHARACTER_LOOKUP_TOOLS);
  };

  it('links to the item and is not counted as an edit of the open one', async () => {
    const event = await created();
    expect(formatToolEvent(event)).toBe('Created lorebook “Coast” (1 entry)');
    expect(event.target).toEqual({ type: 'item', itemType: 'lorebook', id: 'n1' });
    expect(writeRecapLine([event])).toBeNull();
    expect(interruptedRunNotice(false, false, true)).not.toContain('Nothing was changed');
  });

  it('is still known to exist after a run that lost its edits', async () => {
    const event = await created();
    const history = [
      { id: 'u', role: 'user' as const, content: 'Make a book', timestamp: 0 },
      { id: 'a', role: 'assistant' as const, content: '', timestamp: 0 },
    ];
    const lost = { toolName: RUN_INTERRUPTED_TOOL, ok: false, message: 'cut off' };
    const [, reply] = toLoopHistory(history, { a: [event, lost] }, CHARACTER_LOOKUP_TOOLS);
    expect(reply.content).toContain('none of its edits were saved');
    expect(reply.content).toContain('already saved in the vault, whatever happened to the edits: Created lorebook “Coast”');
  });
});
