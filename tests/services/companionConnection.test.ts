// @vitest-environment jsdom
import { afterEach, expect, it, vi } from 'vitest';
import { act, cleanup, renderHook } from '@testing-library/react';
import { connectCompanion, fastTransfers, receivePushes, restoreCompanion, supportedVersion, useCompanion } from '../../src/services/companion/connection';

afterEach(() => {
  cleanup();
  localStorage.clear();
  sessionStorage.clear();
  vi.unstubAllGlobals();
});

it('resumes only the approved profile, pauses transfers while SillyTavern is closed and forgets a disconnected pair', async () => {
  const channels: TestChannel[] = [];
  class TestChannel {
    onmessage?: (event: { data: unknown }) => void;
    postMessage = vi.fn();
    close = vi.fn();
    name: string;
    constructor(name: string) {
      this.name = name;
      channels.push(this);
    }
    receive(data: unknown) { this.onmessage?.({ data }); }
  }
  vi.stubGlobal('BroadcastChannel', TestChannel);
  const origin = 'http://127.0.0.1:8000';
  const session = crypto.randomUUID();
  const profile = origin + '/a';
  const ready = { type: 'ready', resume: session, profile, origin, version: '2.1.0' };
  const { result } = renderHook(() => useCompanion());
  const restore = async (account: string) => {
    localStorage.setItem('cv.companion.pair', JSON.stringify({ origin, session, profile }));
    await act(async () => {
      const pending = restoreCompanion();
      channels.at(-1)!.receive({ ...ready, profile: account });
      await pending;
    });
  };
  await restore(origin + '/b');
  expect(result.current).toBeNull();
  expect(localStorage.getItem('cv.companion.pair')).toBeNull();
  await restore(profile);
  const channel = channels.at(-1)!;
  expect(channel.name).toBe('cv:' + session);
  expect(result.current?.profile).toBe(profile);
  act(() => channel.receive({ type: 'pause', vault: true }));
  expect(result.current?.reconnecting).toBeFalsy();
  expect(channel.postMessage).toHaveBeenLastCalledWith({ type: 'cv-connect', session });
  act(() => channel.receive({ type: 'pause' }));
  await expect(result.current!.request('personas.list')).rejects.toThrow(/reconnecting/);
  act(() => channel.receive({ type: 'relay-ready', origin }));
  expect(channel.postMessage).toHaveBeenLastCalledWith({ type: 'cv-connect', session });
  act(() => channel.receive(ready));
  expect(result.current?.reconnecting).toBeFalsy();
  act(() => result.current!.disconnect());
  expect(restoreCompanion()).toBeUndefined();
  expect(channels).toHaveLength(2);
});

it('waits for a remembered SillyTavern without timing out and keeps the pair when the tab closes', async () => {
  vi.useFakeTimers();
  const channels: { name: string; postMessage: ReturnType<typeof vi.fn>; onmessage?: (event: { data: unknown }) => void }[] = [];
  vi.stubGlobal('BroadcastChannel', class {
    postMessage = vi.fn();
    close = vi.fn();
    onmessage?: (event: { data: unknown }) => void;
    name: string;
    constructor(name: string) {
      this.name = name;
      channels.push(this);
    }
  });
  const origin = 'http://127.0.0.1:8000';
  const session = crypto.randomUUID();
  const profile = origin + '/a';
  const pair = JSON.stringify({ origin, session, profile });
  localStorage.setItem('cv.companion.pair', pair);
  const { result } = renderHook(() => useCompanion());
  await act(async () => { await restoreCompanion(); });
  expect(result.current).toMatchObject({ profile, reconnecting: true });
  await act(async () => { vi.advanceTimersByTime(600000); });
  expect(result.current?.reconnecting).toBe(true);
  act(() => channels[0].onmessage?.({ data: { type: 'ready', resume: session, profile, origin, version: '2.1.0' } }));
  expect(result.current?.reconnecting).toBeFalsy();
  act(() => { window.dispatchEvent(new Event('pagehide')); });
  expect(channels[0].postMessage).toHaveBeenLastCalledWith({ type: 'pause', vault: true });
  expect(localStorage.getItem('cv.companion.pair')).toBe(pair);
  act(() => result.current!.disconnect());
  vi.useRealTimers();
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
      mock.channel!.onmessage?.({ data: { type: 'ready', profile: origin + '/' + profile, origin, fastTransfers: enabled, version: '2.1.0' } });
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

it('accepts Companion 2.1.0 or newer and refuses older extensions', async () => {
  expect(['2.1.0', '2.1.1', '2.2.0', '10.0.0'].map(supportedVersion)).toEqual([true, true, true, true]);
  expect(['2.0.0', '1.10.9', undefined, 'x'].map(supportedVersion)).toEqual([false, false, false, false]);
  const sent: unknown[] = [];
  const mock: { channel?: { onmessage?: (event: { data: unknown }) => void } } = {};
  vi.stubGlobal('BroadcastChannel', class {
    onmessage?: (event: { data: unknown }) => void;
    constructor() { mock.channel = this; }
    postMessage(message: unknown) { sent.push(message); }
    close() {}
  });
  const origin = 'http://127.0.0.1:8000';
  const pending = connectCompanion({ origin, session: crypto.randomUUID() }, new AbortController().signal);
  mock.channel!.onmessage?.({ data: { type: 'ready', profile: origin + '/a', origin, version: '1.3.0' } });
  await expect(pending).rejects.toThrow(/Update CharacterVault Companion/);
  expect(sent).toContainEqual(expect.objectContaining({ type: 'disconnect', reason: expect.stringMatching(/2\.1\.0/) }));
});

it('imports each card sent from SillyTavern once and reports the result', async () => {
  const sent: unknown[] = [];
  const mock: { channel?: { onmessage?: (event: { data: unknown }) => void } } = {};
  vi.stubGlobal('BroadcastChannel', class {
    onmessage?: (event: { data: unknown }) => void;
    constructor() { mock.channel = this; }
    postMessage(message: unknown) { sent.push(message); }
    close() {}
  });
  const receiver = vi.fn(async () => ({ name: 'Faye' }));
  receivePushes('card', receiver);
  const origin = 'http://127.0.0.1:8000';
  const { result } = renderHook(() => useCompanion());
  await act(async () => {
    const pending = connectCompanion({ origin, session: crypto.randomUUID() }, new AbortController().signal);
    mock.channel!.onmessage?.({ data: { type: 'ready', profile: origin + '/a', origin, version: '2.1.0' } });
    await pending;
  });
  const card = { type: 'card', id: 'one', payload: { source: 'st' } };
  await act(async () => {
    mock.channel!.onmessage?.({ data: card });
    await vi.waitFor(() => expect(sent).toContainEqual({ type: 'card-result', id: 'one', name: 'Faye' }));
    mock.channel!.onmessage?.({ data: card });
  });
  expect(receiver).toHaveBeenCalledTimes(1);
  receiver.mockRejectedValueOnce(new Error('Broken card'));
  await act(async () => {
    mock.channel!.onmessage?.({ data: { ...card, id: 'two' } });
    await vi.waitFor(() => expect(sent).toContainEqual({ type: 'card-result', id: 'two', error: 'Broken card' }));
  });
  act(() => result.current!.disconnect());
});
