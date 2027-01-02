// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  agentActivity,
  closeSession,
  discardAgentRun,
  dismissEndedRun,
  isAgentWorking,
  openSession,
  sessionFor,
  stopAgentRun,
} from '../../../src/agent/session/sessions';
import { heldReview, holdReview } from '../../../src/agent/session/heldReviews';
import { RUN_INTERRUPTED_TOOL } from '../../../src/agent/ui/notices';
import { readRunMarker } from '../../../src/agent/ui/runMarker';
import { composerDraft, composerKey } from '../../../src/components/ai/composerDrafts';
import { reviewStore } from '../../../src/services/agentReviewStore';
import { DEFAULT_SETTINGS, type ChatOwnerType } from '../../../src/db/characterTypes';
import { fakeChatDisk, fakeHost, row, say, scriptModel, useTool as toolCall } from '../ui/agentSessionHarness';

const thread = (ownerId: string, ownerType: ChatOwnerType = 'lorebook') =>
  ({ ownerType, ownerId, panel: 'agent' }) as const;

afterEach(() => {
  vi.restoreAllMocks();
  localStorage.clear();
});

function configured(ownerId: string, flush: () => Promise<void> = async () => undefined, ownerType: ChatOwnerType = 'lorebook') {
  const session = sessionFor(thread(ownerId, ownerType));
  session.configure({
    aiConfig: { ...DEFAULT_SETTINGS.ai, baseUrl: 'http://session.test/v1', modelId: 'mock', enableStreaming: true },
    samplerSettings: DEFAULT_SETTINGS.sampler,
    promptSettings: DEFAULT_SETTINGS.prompts,
    createHost: () => fakeHost({ flush }),
    flushDraft: () => undefined,
    lookupToolNames: new Set(),
  });
  return session;
}

describe('agent sessions', () => {
  it('gives each item one session, and never mixes item types', () => {
    const session = sessionFor(thread('a'));
    expect(sessionFor(thread('a'))).toBe(session);
    expect(sessionFor(thread('b'))).not.toBe(session);
    expect(sessionFor(thread('a', 'character'))).not.toBe(session);
  });

  it('never shares a session between items that have no id yet', () => {
    expect(sessionFor(thread(''))).not.toBe(sessionFor(thread('')));
  });

  it('starts over from what is saved after it was closed', async () => {
    fakeChatDisk([row(1, 'user', 'Saved')]);
    const first = configured('book-1');
    openSession(first);
    await vi.waitFor(() => expect(first.getView().chat.history).toHaveLength(1));
    closeSession(first);
    expect(first.getView().chat.history).toEqual([]);
    const second = configured('book-1');
    expect(second).not.toBe(first);
    openSession(second);
    await vi.waitFor(() => expect(second.getView().chat.history).toHaveLength(1));
    closeSession(first);
    expect(sessionFor(thread('book-1'))).toBe(second);
    closeSession(second);
  });
});

const settled = () => new Promise((resolve) => setTimeout(resolve, 0));

/** Opens an item and starts a run that made one edit and is now waiting for the model. */
async function working(ownerId: string, flush = vi.fn(async () => undefined), ownerType: ChatOwnerType = 'lorebook') {
  const session = configured(ownerId, flush, ownerType);
  openSession(session);
  await settled();
  const run = session.ask(`Work on ${ownerId}`);
  await settled();
  expect(session.isWorking).toBe(true);
  return { session, flush, run };
}

const leaveBlocked = () => {
  const event = new Event('beforeunload', { cancelable: true });
  window.dispatchEvent(event);
  return event.defaultPrevented;
};

describe('deleting an item while it is worked on', () => {
  it.each(['character', 'lorebook', 'persona'] as const)('stops the run, saves nothing and forgets the chat: %s', async (type) => {
    fakeChatDisk();
    const model = scriptModel([toolCall('update_entry', { id: 4 })]);
    model.steps.push(model.hold(['Never finished']).step);
    const { session, flush, run } = await working('doomed', undefined, type);
    closeSession(session);
    await session.ask('And the gate');
    const deleted = await discardAgentRun(type, 'doomed');
    expect(composerDraft(composerKey('agent', type, 'doomed'))).toBe('And the gate');
    await run;
    expect(model.abort).toHaveBeenCalled();
    expect(flush).not.toHaveBeenCalled();
    expect(isAgentWorking(type, 'doomed')).toBe(false);
    deleted();
    expect(readRunMarker(thread('doomed', type))).toBeNull();
    expect(composerDraft(composerKey('agent', type, 'doomed'))).toBe('');
    expect(leaveBlocked()).toBe(false);
  });

  it('only stops the deleted ones', async () => {
    fakeChatDisk();
    const model = scriptModel();
    const holds = [model.hold(), model.hold(), model.hold()];
    model.steps.push(...holds.map(({ step }) => step));
    const [one, two, kept] = [await working('one'), await working('two'), await working('kept')];
    for (const { session } of [one, two, kept]) closeSession(session);
    await discardAgentRun('lorebook', 'one');
    await discardAgentRun('lorebook', 'two');
    expect(isAgentWorking('lorebook', 'kept')).toBe(true);
    holds[2].release({ content: 'Kept going' });
    await kept.run;
    expect([one, two, kept].map(({ flush }) => flush.mock.calls.length)).toEqual([0, 0, 1]);
  });

  it('waits for a save that already began', async () => {
    fakeChatDisk();
    scriptModel([say('Done.')]);
    let finish = () => {};
    const { session, run } = await working('saving', vi.fn(() => new Promise<undefined>((resolve) => { finish = () => resolve(undefined); })));
    closeSession(session);
    let stopped = false;
    const stopping = discardAgentRun('lorebook', 'saving').then(() => { stopped = true; });
    await settled();
    expect(stopped).toBe(false);
    finish();
    await Promise.all([run, stopping]);
    expect(readRunMarker(thread('saving'))).toBeNull();
  });

  it('says the run was not saved when the delete fails', async () => {
    fakeChatDisk();
    const model = scriptModel([toolCall('update_entry', { id: 4 })]);
    model.steps.push(model.hold().step);
    const { session, run } = await working('stays');
    closeSession(session);
    await discardAgentRun('lorebook', 'stays');
    await run;
    const again = configured('stays');
    openSession(again);
    await vi.waitFor(() => expect(Object.values(again.getView().chat.toolEvents).flat().map((event) => event.toolName))
      .toContain(RUN_INTERRUPTED_TOOL));
    expect(again.getView().chat.history[0].content).toBe('Work on stays');
    closeSession(again);
  });

  it('drops a review that is still in memory', async () => {
    vi.spyOn(reviewStore, 'save').mockResolvedValue(false);
    await holdReview('lorebook', 'reviewed', [{ type: 'lorebook', id: 'reviewed', payload: { text: 'new' } }]);
    expect(leaveBlocked()).toBe(true);
    (await discardAgentRun('lorebook', 'reviewed'))();
    expect(heldReview(thread('reviewed'))).toBeUndefined();
    expect(leaveBlocked()).toBe(false);
  });
});

describe('leaving while it works', () => {
  it('carries on, saves, and shows the same run when you return', async () => {
    const disk = fakeChatDisk();
    const model = scriptModel([toolCall('update_entry', { id: 4 })]);
    const held = model.hold(['Half a']);
    model.steps.push(held.step);
    const { session, flush, run } = await working('left');
    const load = disk.rows('left').length;
    for (let visit = 0; visit < 5; visit += 1) {
      closeSession(session);
      expect(sessionFor(thread('left'))).toBe(session);
      openSession(session);
    }
    closeSession(session);
    expect(model.abort).not.toHaveBeenCalled();
    expect(leaveBlocked()).toBe(true);
    expect(disk.rows('left')).toHaveLength(load);
    held.release({ content: 'Finished' });
    await run;
    await settled();
    expect(model.requests).toHaveLength(2);
    expect(flush).toHaveBeenCalledTimes(1);
    expect(disk.text('left')).toEqual(['Work on left', '', 'Finished']);
    expect(leaveBlocked()).toBe(false);
    expect(readRunMarker(thread('left'))).toBeNull();
    expect(sessionFor(thread('left'))).not.toBe(session);
  });

  it('stays usable when it finishes while you are back', async () => {
    fakeChatDisk();
    const model = scriptModel();
    const held = model.hold();
    model.steps.push(held.step);
    const { session, run } = await working('back');
    closeSession(session);
    openSession(session);
    held.release({ content: 'Finished' });
    await run;
    await settled();
    expect(session.getView().chat.history.map(({ content }) => content)).toEqual(['Work on back', 'Finished']);
    await session.ask('More');
    expect(session.getView().chat.history).toHaveLength(4);
    closeSession(session);
    expect(session.getView().chat.history).toEqual([]);
  });

  it('keeps finished edits when the provider fails while you are away', async () => {
    const disk = fakeChatDisk();
    const model = scriptModel([toolCall('update_entry', { id: 4 })]);
    let reject = () => {};
    model.steps.push((service, onChunk) => new Promise((_, no) => { reject = () => no(new Error('Key removed')); }).then(() => say('')(service, onChunk)));
    const { session, flush, run } = await working('broken');
    closeSession(session);
    reject();
    await run;
    expect(flush).toHaveBeenCalledTimes(1);
    expect(disk.rows('broken').at(-1)?.error).toContain('Key removed');
  });

  it('puts a failed save on the row', async () => {
    const disk = fakeChatDisk();
    const model = scriptModel([toolCall('update_entry', { id: 4 })]);
    const held = model.hold();
    model.steps.push(held.step);
    const { session, run } = await working('full', vi.fn(async () => { throw new Error('Storage is full'); }));
    closeSession(session);
    held.release({ content: 'Finished' });
    await run;
    expect(disk.rows('full').at(-1)?.error).toContain('Storage is full');
  });

  it('stops one without touching the others', async () => {
    fakeChatDisk();
    const model = scriptModel();
    const [first, second] = [model.hold(), model.hold()];
    model.steps.push(first.step, second.step);
    const [one, two] = [await working('first'), await working('second')];
    closeSession(one.session);
    two.session.stop();
    await two.run;
    expect(isAgentWorking('lorebook', 'first')).toBe(true);
    first.release({ content: 'Still here' });
    await one.run;
    expect(one.flush).toHaveBeenCalledTimes(1);
    closeSession(two.session);
  });
});

describe('the list of sessions', () => {
  // Runs from the tests above stay listed, as they would in the app.
  const states = () => agentActivity()
    .filter(({ ownerId }) => ownerId.startsWith('list-'))
    .map(({ ownerId, state }) => `${ownerId}: ${state}`);

  async function leaveWorking(ownerId: string) {
    const session = configured(ownerId);
    openSession(session);
    await vi.waitFor(() => expect(session.getView().chat.hydrating).toBe(false));
    const run = session.ask('Go');
    await vi.waitFor(() => expect(session.isWorking).toBe(true));
    closeSession(session);
    return { session, run };
  }

  it('keeps a finished run until its chat is opened', async () => {
    fakeChatDisk();
    const model = scriptModel();
    const held = model.hold();
    model.steps.push(held.step);
    const { session, run } = await leaveWorking('list-1');
    expect(states()).toEqual(['list-1: working']);
    held.release({ content: 'Finished' });
    await run;
    expect(states()).toEqual(['list-1: finished']);
    const back = configured('list-1');
    openSession(back);
    expect(states()).toEqual([]);
    closeSession(back);
    expect(session.isWorking).toBe(false);
  });

  it('leaves out a run that ends while you watch it', async () => {
    fakeChatDisk();
    scriptModel();
    const session = configured('list-2');
    openSession(session);
    await vi.waitFor(() => expect(session.getView().chat.hydrating).toBe(false));
    await session.ask('Go');
    expect(states()).toEqual([]);
    closeSession(session);
    expect(states()).toEqual([]);
  });

  it('drops a run you stop or delete, and one you dismiss', async () => {
    fakeChatDisk();
    const model = scriptModel();
    const holds = [model.hold(), model.hold(), model.hold()];
    model.steps.push(...holds.map(({ step }) => step));
    const stopped = await leaveWorking('list-3');
    stopAgentRun('lorebook', 'list-3');
    await stopped.run;
    expect(states()).toEqual([]);

    await leaveWorking('list-4');
    (await discardAgentRun('lorebook', 'list-4'))();
    expect(states()).toEqual([]);

    const seen = await leaveWorking('list-5');
    holds[2].release({ content: 'Finished' });
    await seen.run;
    expect(states()).toEqual(['list-5: finished']);
    dismissEndedRun('lorebook', 'list-5');
    expect(states()).toEqual([]);
  });

  it('says when a run stopped early', async () => {
    fakeChatDisk();
    const model = scriptModel();
    let reject = () => {};
    model.steps.push(() => new Promise((_, no) => { reject = () => no(new Error('Key removed')); }));
    const { run } = await leaveWorking('list-6');
    reject();
    await run;
    expect(states()).toEqual(['list-6: failed']);
    dismissEndedRun('lorebook', 'list-6');
  });
});
