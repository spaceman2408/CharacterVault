// @vitest-environment jsdom
import { afterEach, expect, it, vi } from 'vitest';
import { act, cleanup, renderHook } from '@testing-library/react';
import { connectCompanion, fastTransfers, useCompanion } from '../../src/services/companion/connection';

afterEach(() => {
  cleanup();
  localStorage.clear();
  vi.unstubAllGlobals();
});

it('requires both opt-ins on every request, scopes trust to the profile, and reacts to revocation', async () => {
  const origin = 'http://127.0.0.1:8000';
  const mock: { channel?: TestChannel } = {};
  class TestChannel {
    onmessage?: (event: { data: unknown }) => void;
    requests: boolean[] = [];
    constructor() { mock.channel = this; }
    postMessage(message: { type?: string; id?: string; fastTransfers: boolean }) {
      if (message.id) {
        this.requests.push(message.fastTransfers);
        this.onmessage?.({ data: { id: message.id, result: 'ok' } });
      }
    }
    close() {}
  }
  vi.stubGlobal('BroadcastChannel', TestChannel);
  const { result } = renderHook(() => useCompanion());
  const open = async (profile: string, enabled: boolean) => {
    await act(async () => {
      const ready = connectCompanion({ origin, session: crypto.randomUUID() }, new AbortController().signal);
      mock.channel!.onmessage?.({ data: { type: 'ready', profile: origin + '/' + profile, origin, fastTransfers: enabled } });
      await ready;
    });
  };
  await open('a', false);
  const request = () => result.current!.request('personas.list');
  await request();
  act(() => result.current!.setFast(true));
  await request();
  act(() => mock.channel!.onmessage?.({ data: { type: 'preferences', fastTransfers: true } }));
  expect(fastTransfers(result.current!)).toBe(true);
  await request();
  act(() => mock.channel!.onmessage?.({ data: { type: 'preferences', fastTransfers: false } }));
  await request();
  expect(mock.channel!.requests).toEqual([false, false, true, false]);
  act(() => result.current!.disconnect());
  await open('b', true);
  await request();
  expect(mock.channel!.requests).toEqual([false]);
  act(() => result.current!.disconnect());
  await open('a', true);
  await request();
  act(() => result.current!.setFast(false));
  await request();
  expect(mock.channel!.requests).toEqual([true, false]);
  act(() => result.current!.disconnect());
});
