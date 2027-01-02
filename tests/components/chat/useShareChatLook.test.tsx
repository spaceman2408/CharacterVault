// @vitest-environment jsdom
import { cleanup, renderHook } from '@testing-library/react';
import { afterEach, expect, it } from 'vitest';
import type { VaultChatNode } from '../../../src/db/characterTypes';
import { useShareChatLook } from '../../../src/pages/chat/useShareChatLook';
import { useChatLook } from '../../../src/utils/chatLook';

afterEach(cleanup);

const mine = { id: 'u', role: 'user', activeSwipe: 0 } as VaultChatNode;
const reply = (id: string, ...labels: string[]) => ({
  id, role: 'character', activeSwipe: 0,
  stats: [{ prompt: { worldInfo: { entries: labels.map((label) => ({ key: `card:${label}`, label, reason: `"${label}"`, tokens: 1 })) } } }],
}) as unknown as VaultChatNode;

function start(path: VaultChatNode[]) {
  const chat = renderHook(({ path: shown, busy }) => useShareChatLook('a', shown, busy), { initialProps: { path, busy: false } });
  const look = renderHook(() => useChatLook());
  return {
    set: (next: VaultChatNode[], busy = false) => chat.rerender({ path: next, busy }),
    leave: chat.unmount,
    news: () => look.result.current.news,
    notices: () => look.result.current.notices,
    look: () => look.result.current.look,
    replying: () => look.result.current.replying,
    replies: () => look.result.current.replies,
  };
}

it('counts only a reply that was just written, and keeps the count when the chat reloads', () => {
  const chat = start([reply('1', 'inn')]);
  expect(chat.look()?.rows).toHaveLength(1);
  expect(chat.news()).toBe(0);
  const before = chat.notices();
  chat.set([reply('1', 'inn'), mine], true);
  const after = [reply('1', 'inn'), mine, reply('2', 'inn', 'king', 'moat')];
  chat.set(after);
  expect(chat.news()).toBe(2);
  expect(chat.notices()).toBe(before + 1);
  chat.set(structuredClone(after));
  expect(chat.news()).toBe(2);
  chat.set(after.slice(0, 1));
  expect(chat.news()).toBe(0);
  chat.leave();
  expect(chat.look()).toBeNull();
});

it('stays quiet when nothing is new or the run was stopped', () => {
  const path = [reply('1', 'inn')];
  const chat = start(path);
  chat.set(path, true);
  chat.set(path);
  expect(chat.news()).toBe(0);
  chat.set(path, true);
  chat.set([...path, reply('2', 'inn')]);
  expect(chat.look()).toBeNull();
});

it('tells when a summary is made, until the chat goes on', () => {
  const path = [mine, reply('1')];
  const chat = start(path);
  chat.set(path, true);
  const summed = [mine, { ...path[1], summary: { startId: 'u', text: 'They met.' } }];
  chat.set(summed);
  expect(chat.news()).toBe(1);
  expect(chat.look()?.summarized).toBe(2);
  chat.set([...summed, { ...mine, id: 'u2' }]);
  expect(chat.look()).toBeNull();
});

it('tells when a reply is on its way, and whether it came', () => {
  const path = [reply('1'), mine];
  const chat = start(path);
  const before = chat.replies();
  chat.set(path, true);
  expect(chat.replying()).toBe(true);
  chat.set(path);
  expect(chat.replying()).toBe(false);
  expect(chat.replies()).toBe(before);
  chat.set(path, true);
  chat.set([...path, reply('2')]);
  expect(chat.replies()).toBe(before + 1);
  chat.set(path, true);
  chat.leave();
  expect(chat.replying()).toBe(false);
});
