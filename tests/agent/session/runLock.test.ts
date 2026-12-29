// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { borrowItem, claimRun, isBorrowed, workingInAnotherTab } from '../../../src/agent/session/runLock';
import { closeSession, openSession, sessionFor } from '../../../src/agent/session/sessions';
import { RUN_INTERRUPTED_TOOL } from '../../../src/agent/ui/notices';
import { writeRunMarker } from '../../../src/agent/ui/runMarker';
import { DEFAULT_SETTINGS } from '../../../src/db/characterTypes';
import { fakeChatDisk, fakeHost, row, scriptModel } from '../ui/agentSessionHarness';

const thread = { ownerType: 'lorebook', ownerId: 'book-1', panel: 'agent' } as const;
const NAME = 'cv.agent-run:lorebook:book-1';
let locks: Set<string>;

beforeEach(() => {
  locks = new Set();
  vi.stubGlobal('BroadcastChannel', class extends EventTarget { postMessage() {} });
  Object.defineProperty(navigator, 'locks', {
    configurable: true,
    value: {
      request: async (name: string, _: object, work: (lock: object | null) => Promise<void> | undefined) => {
        await Promise.resolve();
        if (locks.has(name)) return work(null);
        locks.add(name);
        try {
          return await work({ name });
        } finally {
          locks.delete(name);
        }
      },
      query: async () => ({ held: [...locks].map((name) => ({ name })) }),
    },
  });
});

afterEach(() => {
  Reflect.deleteProperty(navigator, 'locks');
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  localStorage.clear();
});

const settled = () => new Promise((resolve) => setTimeout(resolve, 0));

async function opened() {
  const session = sessionFor(thread);
  session.configure({
    aiConfig: { ...DEFAULT_SETTINGS.ai, baseUrl: 'http://session.test/v1', modelId: 'mock' },
    samplerSettings: DEFAULT_SETTINGS.sampler,
    promptSettings: DEFAULT_SETTINGS.prompts,
    createHost: () => fakeHost(),
    flushDraft: () => undefined,
    lookupToolNames: new Set(),
  });
  openSession(session);
  await settled();
  return session;
}

const events = (session: Awaited<ReturnType<typeof opened>>) =>
  Object.values(session.getView().chat.toolEvents).flat().map((event) => event.toolName);

describe('one run per item across tabs', () => {
  it('sends nothing while another tab works on it', async () => {
    const disk = fakeChatDisk();
    const model = scriptModel();
    locks.add(NAME);
    const session = await opened();
    await session.ask('Me too');
    expect(model.requests).toHaveLength(0);
    expect(disk.rows()).toEqual([]);
    expect(session.getView().chat.error).toContain('another tab');
    locks.delete(NAME);
    await session.ask('Now');
    expect(disk.text()).toEqual(['Now', 'Done.']);
    closeSession(session);
  });

  it('holds the item until the run has saved, and ignores a double send', async () => {
    const disk = fakeChatDisk();
    const model = scriptModel();
    const held = model.hold();
    model.steps.push(held.step);
    const session = await opened();
    const runs = [session.ask('Go'), session.ask('Go')];
    await settled();
    expect(locks.has(NAME)).toBe(true);
    expect(await workingInAnotherTab(thread)).toBe(false);
    held.release({ content: 'Ok' });
    await Promise.all(runs);
    await settled();
    expect(disk.text()).toEqual(['Go', 'Ok']);
    expect(locks.size).toBe(0);
    closeSession(session);
  });

  it('keeps a message sent just before leaving', async () => {
    const disk = fakeChatDisk();
    scriptModel();
    const session = await opened();
    const run = session.ask('Quick');
    closeSession(session);
    await run;
    expect(disk.text()).toEqual(['Quick', 'Done.']);
  });

  it('stays claimed until every run in this tab is done', async () => {
    const first = await claimRun(thread);
    const second = await claimRun(thread);
    first?.();
    first?.();
    await settled();
    expect(locks.has(NAME)).toBe(true);
    second?.();
    await settled();
    expect(locks.has(NAME)).toBe(false);
  });

  it('does not call another tab\'s run cut off, but does once that tab is gone', async () => {
    fakeChatDisk([row(1, 'user', 'Go'), row(2, 'assistant', 'Working')]);
    writeRunMarker(thread, { reviewWaiting: false });
    locks.add(NAME);
    const session = await opened();
    expect(events(session)).not.toContain(RUN_INTERRUPTED_TOOL);
    locks.delete(NAME);
    session.reload();
    await vi.waitFor(() => expect(events(session)).toContain(RUN_INTERRUPTED_TOOL));
    closeSession(session);
  });

  it('gives an item to one run at a time when another chat changes it', async () => {
    const release = await borrowItem(thread);
    expect(isBorrowed(thread)).toBe(true);
    expect(await borrowItem(thread)).toBeNull();
    expect(await claimRun(thread)).toBeNull();
    release!();
    expect(isBorrowed(thread)).toBe(false);
    await settled();
    const run = await claimRun(thread);
    expect(await borrowItem(thread)).toBeNull();
    run!();
  });

  it('tells the item\'s own chat why it cannot start', async () => {
    fakeChatDisk();
    const release = await borrowItem(thread);
    const session = await opened();
    await session.ask('hi');
    expect(session.getView().chat.error).toBe('Vega is changing this from another chat. Wait for it to finish.');
    release!();
    closeSession(session);
  });
});
