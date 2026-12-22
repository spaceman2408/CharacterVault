// @vitest-environment jsdom
import { act, cleanup, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { useCompanionNotice } from '../../src/hooks/useCompanionNotice';
import { connectCompanion, getCompanion, setCompanionOutdated } from '../../src/services/companion/connection';

const origin = 'http://127.0.0.1:8000';
const mock: { channel?: { onmessage?: (event: { data: unknown }) => void } } = {};

beforeEach(() => {
  localStorage.setItem('characterVaultStagingPromoDismissed', 'true');
  vi.stubGlobal('BroadcastChannel', class {
    onmessage?: (event: { data: unknown }) => void;
    constructor() { mock.channel = this; }
    postMessage() {}
    close() {}
  });
});

afterEach(() => {
  act(() => { getCompanion()?.disconnect(); setCompanionOutdated(false); });
  cleanup();
  localStorage.clear();
  vi.unstubAllGlobals();
});

const pair = (version: string) => act(async () => {
  const pending = connectCompanion({ origin, session: crypto.randomUUID() }, new AbortController().signal).catch(() => undefined);
  mock.channel!.onmessage?.({ data: { type: 'ready', profile: origin + '/a', origin, version } });
  await pending;
});

it('introduces the Companion once, even to people who dismissed the old Export notice', () => {
  localStorage.setItem('characterVaultPromoDismissed', 'true');
  const { result } = renderHook(useCompanionNotice);
  expect(result.current.notice).toBe('introduce');
  act(() => result.current.dismiss());
  expect(result.current.notice).toBeNull();
  expect(renderHook(useCompanionNotice).result.current.notice).toBeNull();
});

it('waits while the staging banner is showing', () => {
  localStorage.removeItem('characterVaultStagingPromoDismissed');
  expect(renderHook(useCompanionNotice).result.current.notice).toBeNull();
});

it('asks for an update after refusing an old extension, until a supported one pairs', async () => {
  const { result } = renderHook(useCompanionNotice);
  act(() => result.current.dismiss());
  await pair('2.0.0');
  expect(result.current.notice).toBe('update');
  await pair('2.1.0');
  expect(result.current.notice).toBeNull();
  act(() => getCompanion()!.disconnect());
  expect(result.current.notice).toBeNull();
});
