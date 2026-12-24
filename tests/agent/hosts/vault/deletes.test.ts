import { describe, expect, it } from 'vitest';
import { parsedActionFromToolCall } from '../../../../src/agent/core/toolCalls';
import type { VaultItem, VaultSource } from '../../../../src/agent/hosts/vault/source';
import { createVaultTools, MAX_DELETES_PER_RUN } from '../../../../src/agent/hosts/vault/tools';
import { formatToolEvent } from '../../../../src/agent/ui/formatToolEvent';
import { toLoopHistory } from '../../../../src/agent/ui/loopHistory';
import { CHARACTER_LOOKUP_TOOLS, toAgentToolEvent, writeRecapLine } from '../../../../src/agent/ui/notices';

const persona = (id: string, name = id): VaultItem => ({ type: 'persona', id, name, title: '', description: 'A pilot.' });

function setup(items: VaultItem[]) {
  const before = structuredClone(items);
  const source: VaultSource = {
    list: async () => items.map(({ type, id, name }) => ({ type, id, name, tokens: 1, tags: [], description: '', usedAt: '' })),
    read: async (id) => items.find((item) => item.id === id),
    create: async () => 'new',
  };
  const run = createVaultTools(source, () => items[0]);
  const ask = async (id: string) => {
    const action = parsedActionFromToolCall({ id: 'x', name: 'delete_item', arguments: JSON.stringify({ id }) })!;
    return { action, result: (await run(action))! };
  };
  return { ask, unchanged: () => expect(items).toEqual(before) };
}

describe('delete_item', () => {
  it('only asks, and points the row at the item', async () => {
    const { ask, unchanged } = setup([persona('open'), persona('p1', 'Tomas'), persona('p2')]);
    const { action, result } = await ask('Tomas');
    expect(result.message).toBe('Asked to delete “Tomas” (persona)\nid p1\nNot deleted yet: the user has to press Delete in the chat.');
    const event = toAgentToolEvent(result, action, CHARACTER_LOOKUP_TOOLS);
    expect(formatToolEvent(event)).toBe('Asked to delete “Tomas” (persona)');
    expect(event.target).toEqual({ type: 'item', itemType: 'persona', id: 'p1' });
    expect(writeRecapLine([event])).toBeNull();
    unchanged();
  });

  it('refuses the open item, a missing one, and the last persona', async () => {
    const { ask } = setup([persona('open', 'Liora'), persona('p1')]);
    expect((await ask('open')).result).toMatchObject({ ok: false, message: 'error: “Liora” is the open item\nThe user can delete it from the library.' });
    expect((await ask('nope')).result.ok).toBe(false);
    const card = { ...persona('c1'), type: 'lorebook' } as unknown as VaultItem;
    const alone = setup([card, persona('p1'), persona('p2')]);
    expect((await alone.ask('p1')).result.ok).toBe(true);
    expect((await alone.ask('p2')).result.message).toBe('error: “p2” is the last persona\nThe vault keeps at least one.');
  });

  it('stops at the limit, and asking twice counts once', async () => {
    const { ask } = setup(Array.from({ length: MAX_DELETES_PER_RUN + 3 }, (_, i) => persona(`p${i}`)));
    await ask('p1');
    for (let i = 1; i <= MAX_DELETES_PER_RUN; i += 1) expect((await ask(`p${i}`)).result.ok).toBe(true);
    expect((await ask(`p${MAX_DELETES_PER_RUN + 1}`)).result.message).toBe(`limit: max ${MAX_DELETES_PER_RUN} deletes per run`);
  });

  it('is never described to the model as done or as an edit', async () => {
    const { ask } = setup([persona('open'), persona('p1', 'Tomas'), persona('p2')]);
    const { action, result } = await ask('p1');
    const event = toAgentToolEvent(result, action, CHARACTER_LOOKUP_TOOLS);
    const history = [
      { id: 'u', role: 'user' as const, content: 'Delete Tomas', timestamp: 0 },
      { id: 'a', role: 'assistant' as const, content: 'Press Delete.', timestamp: 1 },
    ];
    expect(toLoopHistory(history, { a: [event] }, CHARACTER_LOOKUP_TOOLS).at(-1)?.content).toBe(
      'Press Delete.\n\n[App note: the user may have confirmed or ignored these, check with find_items: Asked to delete “Tomas” (persona)]',
    );
  });
});
