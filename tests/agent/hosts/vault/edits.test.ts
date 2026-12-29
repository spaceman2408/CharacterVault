import { describe, expect, it, vi } from 'vitest';
import { createEmptyCharacterBook } from '../../../../src/db/characterTypes';
import { parsedActionFromToolCall } from '../../../../src/agent/core/toolCalls';
import { emptyCharacterSpec } from '../../../../src/agent/hosts/character/fields';
import { createVaultEdits, MAX_ITEMS_CHANGED_PER_RUN, type ClaimItem } from '../../../../src/agent/hosts/vault/edits';
import type { VaultItem, VaultSource } from '../../../../src/agent/hosts/vault/source';
import { createVaultTools } from '../../../../src/agent/hosts/vault/tools';
import { reviewCharacterChanges, reviewLorebookChanges } from '../../../../src/agent/review/diff';
import { personaChanges } from '../../../../src/agent/review/persona';
import type { CharacterReviewPayload, LorebookReviewPayload } from '../../../../src/agent/review/types';
import type { PersonaReview } from '../../../../src/agent/hosts/persona/createHost';
import { formatToolEvent, isNoChangeWrite } from '../../../../src/agent/ui/formatToolEvent';
import { CHARACTER_LOOKUP_TOOLS, toAgentToolEvent, writeRecapLine } from '../../../../src/agent/ui/notices';

const book = (name: string) => ({
  ...createEmptyCharacterBook(name),
  entries: [
    { id: 0, name: 'Yard', keys: ['yard'], content: 'Tar and rope.', enabled: true },
    { id: 4, name: 'Fire', keys: ['fire'], content: 'Long ago.', enabled: true },
  ],
}) as unknown as ReturnType<typeof createEmptyCharacterBook>;

const card = (id: string, name: string): VaultItem => ({
  type: 'character', id, name, book: book(name),
  spec: { ...emptyCharacterSpec(), name, description: 'Copper hair, grey eyes.', scenario: 'Docks.', alternate_greetings: ['Ahoy.', 'Rain.'] },
});

function setup(claim?: ClaimItem) {
  const items = new Map<string, VaultItem>([
    ['open', card('open', 'Liora')],
    ['c1', card('c1', 'Maren')],
    ['b1', { type: 'lorebook', id: 'b1', name: 'Coast', description: '', book: book('Coast') }],
    ['p1', { type: 'persona', id: 'p1', name: 'Tomas', title: '', description: 'A pilot.' }],
  ]);
  const before = structuredClone([...items.values()]);
  const source: VaultSource = {
    list: async () => [...items.values()].map(({ type, id, name }) => ({ type, id, name, tokens: 1, tags: [], description: '', usedAt: '' })),
    read: async (id) => items.get(id),
    create: async () => 'new',
  };
  const edits = createVaultEdits(claim);
  const run = createVaultTools(source, () => items.get('open'), edits);
  const call = async (name: string, args: Record<string, unknown>) => {
    const action = parsedActionFromToolCall({ id: 'x', name, arguments: JSON.stringify(args) })!;
    return { action, result: (await run(action))! };
  };
  const update = async (args: Record<string, unknown>) => (await call('update_item', args)).result.message;
  return { items, before, edits, call, update };
}

const line = (message: string) => message.split('\n', 1)[0];

describe('update_item', () => {
  it('changes a card part by part, and only for review', async () => {
    const { items, before, edits, update } = setup();
    expect(await update({ id: 'c1', part: 'description', old: 'grey eyes', new: 'green eyes' }))
      .toBe('Replaced 1 in Description in “Maren” (character)\nid c1\nNot saved yet: the user reviews it after this run.');
    expect(line(await update({ id: 'c1', part: 'Scenario', content: 'The yard.' }))).toBe('Updated Scenario in “Maren” (character)');
    expect(line(await update({ id: 'c1', part: 'greeting 2', content: 'Storm.' }))).toBe('Updated greeting 2 in “Maren” (character)');
    expect(line(await update({ id: 'c1', part: 'new greeting', content: 'Hello.' }))).toBe('Added greeting 3 in “Maren” (character)');
    expect(line(await update({ id: 'c1', part: 'entry 4', delete: true }))).toBe('Deleted “Fire” in “Maren” (character)');
    expect(line(await update({ id: 'c1', part: 'Yard', keys: 'yard, dock' }))).toBe('Updated “Yard” in “Maren” (character)');
    expect(line(await update({ id: 'c1', part: 'new entry', name: 'Sea', keys: 'sea', content: 'Cold.' }))).toBe('Added “Sea” in “Maren” (character)');
    expect([...items.values()]).toEqual(before);

    const [edit, ...rest] = edits.waiting();
    expect(rest).toEqual([]);
    expect(edit).toMatchObject({ type: 'character', id: 'c1', name: 'Maren' });
    const latest = items.get('c1') as Extract<VaultItem, { type: 'character' }>;
    const changes = reviewCharacterChanges(edit.payload as CharacterReviewPayload, latest);
    expect(changes.map((change) => change.id).sort()).toEqual([
      'entry-added:1', 'entry-deleted:4', 'entry-updated:0', 'field:description', 'field:scenario', 'greeting:1', 'greeting:2',
    ]);
  });

  it('changes a lorebook and a persona', async () => {
    const { items, edits, update } = setup();
    expect(line(await update({ id: 'b1', part: 'description', content: 'The harbor.' }))).toBe('Updated description in “Coast” (lorebook)');
    expect(line(await update({ id: 'b1', part: '0', old: 'Tar', new: 'Pitch' }))).toBe('Replaced 1 in “Yard” in “Coast” (lorebook)');
    expect(line(await update({ id: 'p1', part: 'description', old: 'pilot', new: 'harbor pilot' }))).toBe('Replaced 1 in description in “Tomas” (persona)');
    const [lorebook, persona] = edits.waiting();
    const latest = items.get('b1') as Extract<VaultItem, { type: 'lorebook' }>;
    expect(reviewLorebookChanges(lorebook.payload as LorebookReviewPayload, latest.book).map((change) => change.id).sort())
      .toEqual(['book-settings', 'entry-updated:0']);
    expect(personaChanges(persona.payload as PersonaReview, items.get('p1') as never)).toEqual([
      { id: 'description', kind: 'persona', label: 'Description', before: 'A pilot.', after: 'A harbor pilot.', conflict: false },
    ]);
  });

  it('reads back its own changes', async () => {
    const { call, update } = setup();
    await update({ id: 'c1', part: 'scenario', content: 'The yard.' });
    expect((await call('read_item', { id: 'c1', part: 'scenario' })).result.message).toContain('The yard.');
  });

  it('refuses the open item, unknown parts, empty text and missing names', async () => {
    const { edits, update } = setup();
    expect(line(await update({ id: 'open', part: 'description', content: 'x' }))).toBe('error: “Liora” is the open item');
    expect(line(await update({ id: 'Liora', part: 'description', content: 'x' }))).toBe('error: “Liora” is the open item');
    expect(line(await update({ id: 'c1', part: 'greeting 9', content: 'x' }))).toMatch(/^error: /);
    expect(line(await update({ id: 'c1', part: 'height', content: 'x' }))).toBe('error: “Maren” has no part "height"');
    expect(line(await update({ id: 'c1', part: 'description' }))).toBe('error: content is empty');
    expect(line(await update({ id: 'c1', part: 'entry 4' }))).toBe('error: content is empty');
    expect(await update({ id: 'c1', part: 'name', delete: 'true' })).toBe('error: a character needs a name');
    expect(await update({ id: 'c1', part: 'name', old: 'Maren', new: ' ' })).toBe('error: a character needs a name');
    expect(await update({ id: 'p1', part: 'name', delete: 'true' })).toBe('error: a persona needs a name');
    expect(await update({ id: 'b1', part: 'name', delete: 'true' })).toBe('error: a lorebook needs a name');
    expect(await update({ id: 'p1', part: 'description', old: 'sailor', new: 'x' })).toMatch(/^error: /);
    expect(edits.waiting()).toEqual([]);
  });

  it('keeps nothing when a change is undone in the same run', async () => {
    const { edits, update } = setup();
    await update({ id: 'c1', part: 'scenario', content: 'The yard.' });
    await update({ id: 'c1', part: 'scenario', content: 'Docks.' });
    expect(edits.waiting()).toEqual([]);
  });

  it('says an item was deleted while it worked', async () => {
    const { items, update } = setup();
    await update({ id: 'c1', part: 'scenario', content: 'The yard.' });
    items.delete('c1');
    expect(line(await update({ id: 'c1', part: 'scenario', content: 'x' }))).toBe('error: no item with id "c1"');
  });

  it('claims an item once, gives it back, and stops when another run has it', async () => {
    const release = vi.fn();
    const claim = vi.fn<ClaimItem>(async (type) => (type === 'persona' ? null : release));
    const { edits, update } = setup(claim);
    await update({ id: 'c1', part: 'scenario', content: 'One.' });
    await update({ id: 'c1', part: 'scenario', content: 'Two.' });
    expect(claim).toHaveBeenCalledTimes(1);
    expect(line(await update({ id: 'p1', part: 'title', content: 'x' }))).toBe('error: “Tomas” is being worked on in another chat');
    expect(edits.waiting().map((edit) => edit.id)).toEqual(['c1']);
    edits.release();
    expect(release).toHaveBeenCalledTimes(1);
  });

  it('caps how many items one run may change', async () => {
    const { items, update } = setup();
    for (let index = 0; index < MAX_ITEMS_CHANGED_PER_RUN; index += 1) {
      items.set(`n${index}`, card(`n${index}`, `N${index}`));
      expect(await update({ id: `n${index}`, part: 'scenario', content: 'x' })).toMatch(/^Updated/);
    }
    expect(await update({ id: 'c1', part: 'scenario', content: 'x' })).toMatch(/^limit: /);
  });

  it('shows one row that links to the item', async () => {
    const { call } = setup();
    const event = async (args: Record<string, unknown>) => {
      const { result, action } = await call('update_item', args);
      return toAgentToolEvent(result, action, CHARACTER_LOOKUP_TOOLS);
    };
    const changed = await event({ id: 'c1', part: 'scenario', content: 'The yard.' });
    expect(formatToolEvent(changed)).toBe('Updated Scenario in “Maren” (character)');
    expect(changed.target).toEqual({ type: 'item', itemType: 'character', id: 'c1' });
    const same = await event({ id: 'c1', part: 'scenario', content: 'The yard.' });
    expect(formatToolEvent(same)).toBe('No change in “Maren” (character)');
    expect(isNoChangeWrite(same)).toBe(true);
    expect(writeRecapLine([changed, same])).toBe('1 edit');
    const failed = await event({ id: 'c1', part: 'height', content: 'x' });
    expect(formatToolEvent(failed)).toBe('Couldn\'t update item: “Maren” has no part "height"');
  });
});
