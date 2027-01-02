import { expect, it } from 'vitest';
import type { StoredChatPromptSummary, VaultChatNode } from '../../src/db/characterTypes';
import { replyLore } from '../../src/services/chat/replyLore';

type Entry = NonNullable<StoredChatPromptSummary['worldInfo']>['entries'][number];
const on = (key: string, extra: Partial<Entry> = {}): Entry => ({ key, label: key, reason: `"${key}"`, tokens: 1, ...extra });
const reply = (entries?: Entry[]) => ({
  role: 'character', activeSwipe: 0, stats: entries && [{ prompt: { worldInfo: { entries } } }],
}) as unknown as VaultChatNode;
const mine = { role: 'user', activeSwipe: 0 } as VaultChatNode;

it('lists what the reply before did not have, each followed by what it set off', () => {
  const lore = replyLore([reply(), mine, reply([on('inn')]), mine, reply([
    on('moat', { parent: 'castle' }), on('inn'), on('rules', { reason: 'constant' }), on('king'),
    on('curse', { reason: 'sticky' }), on('castle', { parent: 'king' }), on('ale', { parent: 'inn' }),
  ])]);
  expect(lore.rows.map(({ label, depth }) => [label, depth])).toEqual([['king', 0], ['castle', 1], ['moat', 2], ['ale', 0]]);
  expect(lore).toMatchObject({ alwaysOn: 1, stillOn: 2 });
});

it('compares by name with replies saved before entries had a key', () => {
  const old = on('inn', { key: undefined });
  expect(replyLore([reply([old]), reply([{ ...on('card:1'), label: 'inn' }, on('king')])]).rows.map((row) => row.label)).toEqual(['king']);
});

it('has nothing to tell without a reply', () => {
  expect(replyLore([mine]).rows).toEqual([]);
  expect(replyLore([reply()]).rows).toEqual([]);
});
