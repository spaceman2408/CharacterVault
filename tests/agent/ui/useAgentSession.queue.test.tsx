// @vitest-environment jsdom
import { act, cleanup } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { MESSAGE_RECEIVED_REPLY } from '../../../src/agent/core/runLoop';
import { REVIEW_NOTE_TOOL } from '../../../src/agent/ui/notices';
import { toLoopHistory } from '../../../src/agent/ui/loopHistory';
import { composerDraft, composerKey, setComposerDraft } from '../../../src/components/ai/composerDrafts';
import { fail, fakeChatDisk, fakeHost, renderSession, row, say, scriptModel, useTool as callTool } from './agentSessionHarness';

const KEY = composerKey('agent', 'lorebook', 'book-1');
const edit = { toolCalls: [{ id: 'c1', name: 'update_entry', arguments: '{"id":4}' }] };
const lookups = new Set(['read_entry']);

beforeEach(() => setComposerDraft(KEY, ''));
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

describe('a message sent while the agent works', () => {
  it('waits until he is done, then goes in the same run, which saves once', async () => {
    const disk = fakeChatDisk();
    const model = scriptModel();
    const first = model.hold();
    model.steps.push(first.step, say('Renamed.'), callTool('update_entry', { id: 5 }), say('Shorter now.'));
    const flush = vi.fn(async () => undefined);
    const session = await renderSession({ createHost: () => fakeHost({ flush }) });
    const run = await session.start('Rename Harbor');
    await session.ask('Make it shorter');
    await session.ask('And darker');
    expect(session.now().queued).toEqual({ text: 'Make it shorter\n\nAnd darker', now: false });
    expect(session.shown()).toEqual(['Rename Harbor']);

    first.release(edit);
    await run.finish();
    expect(model.requests[1].at(-1)).toMatchObject({ role: 'tool' });
    expect(model.requests[2].slice(-2)).toEqual([
      { role: 'assistant', content: 'Renamed.' },
      { role: 'user', content: 'Make it shorter\n\nAnd darker' },
    ]);
    expect(session.now().queued).toBeNull();
    expect(session.now().isProcessing).toBe(false);
    expect(flush).toHaveBeenCalledOnce();
    expect(disk.rows().filter((message) => message.midRun).map((message) => message.content)).toEqual(['Make it shorter\n\nAnd darker']);
  });

  it('goes in after the current step with Send now', async () => {
    fakeChatDisk();
    const model = scriptModel();
    const first = model.hold();
    model.steps.push(first.step);
    const session = await renderSession();
    const run = await session.start('Rename Harbor');
    await session.ask('Call it Bay');
    act(() => session.now().sendQueuedNow());
    expect(session.now().queued?.now).toBe(true);
    first.release(edit);
    await run.finish();
    expect(model.requests[1].slice(-3)).toEqual([
      { role: 'tool', content: 'ok #4 Harbor' },
      { role: 'assistant', content: MESSAGE_RECEIVED_REPLY },
      { role: 'user', content: 'Call it Bay' },
    ]);
  });

  it('still goes in when the chat was closed', async () => {
    const disk = fakeChatDisk();
    const model = scriptModel();
    const first = model.hold();
    model.steps.push(first.step);
    const session = await renderSession();
    const run = await session.start('Rename Harbor');
    await session.ask('Make it shorter');
    session.unmount();
    first.release({ content: 'Renamed.' });
    await run.finish();
    expect(disk.text()).toEqual(['Rename Harbor', 'Renamed.', 'Make it shorter', 'Done.']);
  });

  it.each(['stop', 'failure'])('returns to the box after a %s', async (end) => {
    fakeChatDisk();
    const model = scriptModel();
    const first = model.hold();
    model.steps.push(first.step, fail(new Error('No credits')));
    const session = await renderSession();
    const run = await session.start('Rename Harbor');
    setComposerDraft(KEY, 'typing');
    await session.ask('Make it shorter');
    if (end === 'stop') act(() => session.now().handleAbort());
    else first.release(edit);
    await run.finish();
    expect(composerDraft(KEY)).toBe('typing\n\nMake it shorter');
    expect(session.now().queued).toBeNull();
    expect(session.shown()).not.toContain('Make it shorter');
  });

  it('can be taken back', async () => {
    fakeChatDisk();
    const model = scriptModel();
    const first = model.hold();
    model.steps.push(first.step);
    const session = await renderSession();
    const run = await session.start('Rename Harbor');
    await session.ask('Make it shorter');
    let text = '';
    act(() => { text = session.now().unqueue(); });
    expect(text).toBe('Make it shorter');
    first.release({ content: 'Renamed.' });
    await run.finish();
    expect(session.shown()).toEqual(['Rename Harbor', 'Renamed.']);
  });
});

const ok = { toolName: 'update_entry', ok: true, message: 'ok #4 Harbor' };
const reviewed = { toolName: REVIEW_NOTE_TOOL, ok: true, message: 'The user rejected everything.' };
const saved = [
  row(1, 'user', 'Rename Harbor'),
  row(2, 'assistant', 'Renamed.', { toolEvents: [ok] }),
  row(3, 'user', 'Make it shorter', { midRun: true }),
  row(4, 'assistant', 'Shorter.', { toolEvents: [ok, reviewed] }),
];

describe('a run with a message in the middle', () => {
  it('tells the model how the review went for both halves', async () => {
    fakeChatDisk(saved);
    const { now } = await renderSession();
    const history = toLoopHistory(now().chatHistory, now().toolEventsByMessageId, lookups);
    expect(history.filter((message) => message.content?.includes('rejected everything'))).toHaveLength(2);
  });

  it('keeps the review outcome of the first half when the second is tried again', async () => {
    const disk = fakeChatDisk(saved);
    scriptModel();
    const session = await renderSession();
    await act(() => session.now().handleRegenerate());
    expect(session.shown()).toEqual(['Rename Harbor', 'Renamed.', 'Make it shorter', 'Done.']);
    expect(disk.rows()[1].toolEvents).toEqual([ok, reviewed]);
    expect(disk.rows()[2].midRun).toBeUndefined();
  });

  it('marks denied edits in both halves', async () => {
    const disk = fakeChatDisk(saved);
    const session = await renderSession();
    act(() => session.now().noteDeniedEdits((event) => event.toolName === 'update_entry'));
    expect(disk.rows().filter((message) => message.toolEvents?.some((event) => 'denied' in event))).toHaveLength(2);
  });
});
