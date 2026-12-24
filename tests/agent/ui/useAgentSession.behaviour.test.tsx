// @vitest-environment jsdom
import { act, cleanup } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { RUN_INTERRUPTED_TOOL, TURN_LIMIT_NOTICE } from '../../../src/agent/ui/notices';
import { isAgentWorking, subscribeSessions } from '../../../src/agent/session/sessions';
import { readRunMarker, writeRunMarker } from '../../../src/agent/ui/runMarker';
import { DEFAULT_SETTINGS, type RequestCost } from '../../../src/db/characterTypes';
import { AIError } from '../../../src/services/AIService';
import { chatHistoryService } from '../../../src/services/ChatHistoryService';
import * as nanoBilling from '../../../src/services/providers/nanoGPTBilling';
import { flushChatSessions } from '../../../src/utils/chatSessionFlush';
import { fail, fakeChatDisk, fakeHost, renderSession, row, say, scriptModel, useTool as toolCall } from './agentSessionHarness';

const thread = { ownerType: 'lorebook', ownerId: 'book-1', panel: 'agent' } as const;

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.restoreAllMocks();
  localStorage.clear();
});

const conversation = () => [
  row(1, 'user', 'First'),
  row(2, 'assistant', 'First reply', { toolEvents: [{ toolName: 'update_entry', ok: true, message: 'ok #4 Harbor' }] }),
  row(3, 'user', 'Second'),
  row(4, 'assistant', 'Second reply', { error: 'Old problem' }),
];

function deferred() {
  let resolve = () => {};
  const promise = new Promise<void>((done) => {
    resolve = done;
  });
  return { promise, resolve };
}

describe('loading a chat', () => {
  it.each([false, true])('shows the saved messages, tool lines and errors (strict: %s)', async (strict) => {
    fakeChatDisk(conversation());
    const session = await renderSession({}, { strict });
    expect(session.shown()).toEqual(['First', 'First reply', 'Second', 'Second reply']);
    expect(session.now().toolEventsByMessageId.m2).toHaveLength(1);
    expect(session.now().errorByMessageId).toEqual({ m4: 'Old problem' });
    expect(session.now().isHydrating).toBe(false);
    expect(session.now().hasOlderMessages).toBe(false);
  });

  it('pages older messages in, once, in order', async () => {
    fakeChatDisk(Array.from({ length: 100 }, (_, i) => row(i + 1, i % 2 ? 'assistant' : 'user', `Row ${i + 1}`)));
    const session = await renderSession();
    expect(session.shown()[0]).toBe('Row 21');
    expect(session.now().hasOlderMessages).toBe(true);
    await act(async () => {
      await Promise.all([session.now().handleLoadOlder(), session.now().handleLoadOlder()]);
    });
    expect(session.shown()).toEqual(Array.from({ length: 100 }, (_, i) => `Row ${i + 1}`));
    expect(session.now().hasOlderMessages).toBe(false);
    expect(chatHistoryService.loadBefore).toHaveBeenCalledTimes(1);
  });

  it('refuses to send over a chat it could not load', async () => {
    const disk = fakeChatDisk(conversation());
    vi.mocked(chatHistoryService.loadTail).mockRejectedValue(new Error('blocked'));
    const model = scriptModel();
    const session = await renderSession();
    expect(session.now().error).toBe('Could not load chat history.');
    expect(session.now().isHydrating).toBe(false);
    await session.ask('Hello');
    expect(model.chat).not.toHaveBeenCalled();
    expect(disk.text()).toEqual(['First', 'First reply', 'Second', 'Second reply']);
  });

  it('swaps to another item without mixing the two', async () => {
    const disk = fakeChatDisk([...conversation(), row(1, 'user', 'Other book', { id: 'other', ownerId: 'book-2' })]);
    scriptModel();
    const session = await renderSession();
    await session.update({ chatOwnerId: 'book-2' });
    expect(session.shown()).toEqual(['Other book']);
    await session.ask('Next');
    expect(disk.text('book-2')).toEqual(['Other book', 'Next', 'Done.']);
    expect(disk.text()).toHaveLength(4);
  });

  it('ignores a slow load for the item you already left', async () => {
    fakeChatDisk([...conversation(), row(1, 'user', 'Other book', { id: 'other', ownerId: 'book-2' })]);
    const slow = deferred();
    const load = vi.mocked(chatHistoryService.loadTail).getMockImplementation()!;
    vi.mocked(chatHistoryService.loadTail).mockImplementation(async (ref, limit) => {
      if (ref.ownerId === 'book-1') await slow.promise;
      return load(ref, limit);
    });
    const session = await renderSession();
    expect(session.now().isHydrating).toBe(true);
    await session.update({ chatOwnerId: 'book-2' });
    await act(async () => slow.resolve());
    expect(session.shown()).toEqual(['Other book']);
  });

  it('notes a run that a refresh cut off, once', async () => {
    const disk = fakeChatDisk([row(1, 'user', 'Go')]);
    writeRunMarker(thread, { reviewWaiting: false });
    const session = await renderSession();
    expect(disk.rows().at(-1)?.toolEvents?.map((event) => event.toolName)).toEqual([RUN_INTERRUPTED_TOOL]);
    session.unmount();
    const again = await renderSession();
    expect(again.now().chatHistory).toHaveLength(2);
    expect(disk.rows().at(-1)?.toolEvents).toHaveLength(1);
  });
});

describe('sending', () => {
  it('sends the chat so far and saves the turn in order', async () => {
    const disk = fakeChatDisk(conversation());
    const model = scriptModel([toolCall('update_entry', { id: 4 }), say('All done.')]);
    const order: string[] = [];
    const session = await renderSession({
      flushDraft: async () => { order.push('draft saved'); },
      createHost: () => {
        order.push('host made');
        return fakeHost({ flush: async () => { order.push('run saved'); } });
      },
    });
    const stop = subscribeSessions(() => order.push(isAgentWorking('lorebook', 'book-1') ? 'busy' : 'idle'));
    await session.ask('  Third  ');

    expect(model.requests[0].map((message) => message.role)).toEqual(['system', 'user', 'assistant', 'user', 'assistant', 'user']);
    expect(model.requests[0].at(-1)?.content).toBe('Third');
    expect(model.requests[1].at(-1)).toEqual({ role: 'tool', content: 'ok #4 Harbor' });
    stop();
    expect(order).toEqual(['busy', 'draft saved', 'host made', 'run saved', 'idle']);
    expect(disk.text().slice(4)).toEqual(['Third', '', 'All done.']);
    expect(disk.rows().map((saved) => saved.seq)).toEqual([1, 2, 3, 4, 5, 6, 7]);
    expect(disk.rows()[5].toolEvents).toMatchObject([{ toolName: 'update_entry', ok: true }]);
    expect(session.now()).toMatchObject({ isProcessing: false, isStreaming: false, busyAction: null, streamingContent: '' });
    expect(readRunMarker(thread)).toBeNull();
  });

  it('is busy, marked as unsaved and showing text while it runs, and ignores a second send', async () => {
    const disk = fakeChatDisk();
    const model = scriptModel();
    const held = model.hold(['Half a ', 'sentence']);
    model.steps.push(held.step);
    const session = await renderSession();
    const run = await session.start('Go');
    await act(async () => { await new Promise((done) => setTimeout(done, 300)); });
    expect(session.now()).toMatchObject({ isProcessing: true, isStreaming: true, streamingContent: 'Half a sentence' });
    expect(session.now().livePromptTokens).toBeGreaterThan(0);
    expect(readRunMarker(thread)).toEqual({ reviewWaiting: false });

    await session.ask('Me too');
    act(() => session.now().handleDeleteMessage(session.now().chatHistory[0].id));
    expect(session.shown()).toEqual(['Go']);
    held.release({ content: 'Half a sentence, finished.' });
    await run.finish();
    expect(disk.text()).toEqual(['Go', 'Half a sentence, finished.']);
    expect(model.chat).toHaveBeenCalledTimes(1);
  });

  it('asks for settings instead of sending without a model', async () => {
    fakeChatDisk();
    const model = scriptModel();
    const session = await renderSession({ aiConfig: { ...DEFAULT_SETTINGS.ai, modelId: ' ' } });
    await session.ask('Go');
    expect(session.now().isAIConfigured).toBe(false);
    expect(session.now().error).toBe('Please configure AI settings first');
    expect(model.chat).not.toHaveBeenCalled();
    act(() => session.now().clearError());
    expect(session.now().error).toBeNull();
  });

  it('uses the settings as they are at the next send', async () => {
    fakeChatDisk();
    const model = scriptModel();
    const session = await renderSession();
    await session.ask('One');
    await session.update({ createHost: () => fakeHost({ buildSystemPrompt: () => 'new instructions' }) });
    await session.ask('Two');
    expect(model.requests.map((request) => request[0].content)).toEqual(['sys', 'new instructions']);
  });

  it('stops at the turn limit and says so on the last reply', async () => {
    const disk = fakeChatDisk();
    const model = scriptModel(Array.from({ length: 40 }, () => toolCall('update_entry', { id: 4 })));
    const session = await renderSession();
    await session.ask('Go');
    expect(model.chat).toHaveBeenCalledTimes(32);
    expect(session.now().error).toBe(TURN_LIMIT_NOTICE);
    expect(disk.rows().at(-1)?.error).toBe(TURN_LIMIT_NOTICE);
  });

  it('keeps only the newest messages in view on a long chat, and all of them saved', async () => {
    const disk = fakeChatDisk(Array.from({ length: 200 }, (_, i) => row(i + 1, i % 2 ? 'assistant' : 'user', `Row ${i + 1}`)));
    scriptModel();
    const session = await renderSession();
    for (let i = 0; i < 2; i += 1) await act(async () => { await session.now().handleLoadOlder(); });
    expect(session.now().chatHistory).toHaveLength(160);
    await session.ask('Next');
    expect(session.now().chatHistory).toHaveLength(160);
    expect(session.now().hasOlderMessages).toBe(true);
    expect(disk.rows()).toHaveLength(202);
  });
});

describe('Stop', () => {
  it('keeps finished edits and streamed text, saves once, and can send again', async () => {
    const disk = fakeChatDisk();
    const model = scriptModel([toolCall('update_entry', { id: 4 })]);
    model.steps.push(model.hold(['And then']).step);
    const flush = vi.fn(async () => undefined);
    const session = await renderSession({ createHost: () => fakeHost({ flush }) });
    const run = await session.start('Go');
    act(() => session.now().handleAbort());
    await run.finish();
    expect(flush).toHaveBeenCalledTimes(1);
    expect(disk.text()).toEqual(['Go', '', 'And then']);
    expect(session.now()).toMatchObject({ isProcessing: false, error: null });
    expect(readRunMarker(thread)).toBeNull();
    await session.ask('Again');
    expect(session.shown().at(-1)).toBe('Done.');
  });

  it('sends nothing when it lands while your typing is still being saved', async () => {
    fakeChatDisk();
    const model = scriptModel();
    const draft = deferred();
    const createHost = vi.fn(() => fakeHost());
    const session = await renderSession({ flushDraft: () => draft.promise, createHost });
    const run = await session.start('Go');
    act(() => session.now().handleAbort());
    draft.resolve();
    await run.finish();
    expect(createHost).not.toHaveBeenCalled();
    expect(model.chat).not.toHaveBeenCalled();
    expect(session.now().isProcessing).toBe(false);
  });

  it('after a retry keeps only the text of the last try', async () => {
    const disk = fakeChatDisk();
    const model = scriptModel([
      async (_service, onChunk) => {
        onChunk?.({ content: 'Broken half' });
        throw new AIError('Overloaded', 'server', 503, 0);
      },
    ]);
    model.steps.push(model.hold(['Second try']).step);
    const session = await renderSession();
    const run = await session.start('Go');
    await vi.waitFor(() => expect(model.chat).toHaveBeenCalledTimes(2));
    act(() => session.now().handleAbort());
    await run.finish();
    expect(disk.text()).toEqual(['Go', 'Second try']);
  });
});

describe('the tab title', () => {
  it('says a run finished while you were away, but not one you stopped', async () => {
    document.title = 'Vault';
    vi.spyOn(document, 'hasFocus').mockReturnValue(false);
    fakeChatDisk();
    const model = scriptModel();
    model.steps.push(model.hold().step);
    const session = await renderSession();
    const run = await session.start('Go');
    act(() => session.now().handleAbort());
    await run.finish();
    expect(document.title).toBe('Vault');
    await session.ask('Again');
    expect(document.title).toMatch(/finished.*Vault/);
    vi.mocked(document.hasFocus).mockReturnValue(true);
    window.dispatchEvent(new Event('focus'));
    expect(document.title).toBe('Vault');
  });
});

describe('regenerate', () => {
  it('replaces the last answer, sending the same chat again', async () => {
    const disk = fakeChatDisk(conversation());
    const model = scriptModel([say('Better reply')]);
    const session = await renderSession();
    await act(async () => { await session.now().handleRegenerate(); });
    expect(model.requests[0].slice(1).map((message) => message.content).filter((text) => text.startsWith('Second'))).toEqual(['Second']);
    expect(session.shown()).toEqual(['First', 'First reply', 'Second', 'Better reply']);
    expect(disk.text()).toEqual(['First', 'First reply', 'Second', 'Better reply']);
    expect(session.now().errorByMessageId).toEqual({});
    expect(session.now().toolEventsByMessageId.m2).toHaveLength(1);
  });

  it('does the same for a blank send, and nothing on an empty chat', async () => {
    const disk = fakeChatDisk(conversation());
    const model = scriptModel([say('Better reply')]);
    const session = await renderSession();
    await session.ask('  ');
    expect(disk.text().at(-1)).toBe('Better reply');
    await session.update({ chatOwnerId: 'empty' });
    await session.ask('');
    expect(model.chat).toHaveBeenCalledTimes(1);
  });
});

describe('deleting messages', () => {
  it('removes that message and everything after it, here and on disk', async () => {
    const disk = fakeChatDisk(conversation());
    scriptModel();
    const session = await renderSession();
    act(() => session.now().handleDeleteMessage('m3'));
    expect(session.shown()).toEqual(['First', 'First reply']);
    expect(session.now().errorByMessageId).toEqual({});
    expect(disk.text()).toEqual(['First', 'First reply']);
    await session.ask('Edited');
    expect(disk.text()).toEqual(['First', 'First reply', 'Edited', 'Done.']);
    expect(new Set(disk.rows().map((saved) => saved.seq)).size).toBe(4);
  });
});

describe('New chat', () => {
  it('clears the chat, and a run it cut off adds nothing afterwards', async () => {
    const disk = fakeChatDisk(conversation());
    const model = scriptModel([toolCall('update_entry', { id: 4 })]);
    const held = model.hold(['Late text']);
    model.steps.push(held.step);
    const flush = vi.fn(async () => undefined);
    const session = await renderSession({ createHost: () => fakeHost({ flush }) });
    const run = await session.start('Go');
    act(() => session.now().handleNewChat());
    expect(session.now()).toMatchObject({ isProcessing: false, chatHistory: [], streamingContent: '', livePromptTokens: null });
    expect(isAgentWorking('lorebook', 'book-1')).toBe(false);
    expect(model.abort).toHaveBeenCalled();
    await run.finish();
    expect(flush).not.toHaveBeenCalled();
    expect(session.shown()).toEqual([]);
    expect(disk.rows()).toEqual([]);
    expect(readRunMarker(thread)).toBeNull();
    await session.ask('Fresh');
    expect(disk.text()).toEqual(['Fresh', 'Done.']);
    expect(model.requests.at(-1)?.slice(1)).toEqual([{ role: 'user', content: 'Fresh' }]);
  });

  it('can send at once while the old run is still saving its edits', async () => {
    const disk = fakeChatDisk();
    const model = scriptModel();
    const oldReply = model.hold();
    const newReply = model.hold();
    model.steps.push(oldReply.step, newReply.step);
    model.abort.mockImplementation(() => undefined);
    const session = await renderSession();
    const oldRun = await session.start('Old');
    act(() => session.now().handleNewChat());
    const newRun = await session.start('New');
    oldReply.release({ content: 'Old answer' });
    await oldRun.finish();
    expect(readRunMarker(thread)).toEqual({ reviewWaiting: false });
    expect(session.now().isProcessing).toBe(true);
    expect(isAgentWorking('lorebook', 'book-1')).toBe(true);
    newReply.release({ content: 'New answer' });
    await newRun.finish();
    expect(session.shown()).toEqual(['New', 'New answer']);
    expect(disk.text()).toEqual(['New', 'New answer']);
  });

  it('drops the note about a review that could not be saved', async () => {
    fakeChatDisk(conversation());
    const session = await renderSession();
    act(() => session.now().holdRunForReview(Promise.resolve(false)));
    expect(readRunMarker(thread)).toEqual({ reviewWaiting: true });
    act(() => session.now().handleNewChat());
    expect(readRunMarker(thread)).toBeNull();
  });
});

describe('leaving a persona mid-run', () => {
  it.each(['closing the panel', 'opening another item'])('stops, saves the finished edits and adds nothing late: %s', async (how) => {
    const disk = fakeChatDisk();
    const model = scriptModel([toolCall('update_entry', { id: 4 })]);
    model.steps.push(model.hold(['Never finished']).step);
    const flush = vi.fn(async () => undefined);
    const persona = { createHost: () => fakeHost({ flush }), chatOwnerType: 'persona' as const };
    const session = await renderSession(persona);
    const run = await session.start('Go');
    if (how === 'closing the panel') session.unmount();
    else await session.update({ ...persona, chatOwnerId: 'book-2' });
    await run.finish();
    expect(model.abort).toHaveBeenCalled();
    expect(isAgentWorking('persona', 'book-1')).toBe(false);
    expect(flush).toHaveBeenCalledTimes(1);
    expect(disk.text()).toEqual(['Go', '']);
    expect(disk.rows('book-2')).toEqual([]);
    expect(readRunMarker({ ...thread, ownerType: 'persona' })).toBeNull();
  });

  it('waits for the edits to save before the app moves on, then accepts messages again', async () => {
    fakeChatDisk();
    const model = scriptModel();
    model.steps.push(model.hold().step);
    const saved = deferred();
    const session = await renderSession({ createHost: () => fakeHost({ flush: () => saved.promise }), chatOwnerType: 'persona' });
    await session.start('Go');
    let left = false;
    let leaving: Promise<void> = Promise.resolve();
    await act(async () => { leaving = flushChatSessions().then(() => { left = true; }); });
    expect(session.now().isProcessing).toBe(false);
    expect(left).toBe(false);
    await session.ask('Too soon');
    expect(session.shown()).toEqual(['Go']);
    await act(async () => {
      saved.resolve();
      await leaving;
    });
    expect(left).toBe(true);
    await session.ask('Now');
    expect(session.shown()).toEqual(['Go', 'Now', 'Done.']);
  });
});

describe('errors and retries', () => {
  it('puts a failed request on your message, and the next send clears it', async () => {
    const disk = fakeChatDisk();
    scriptModel([fail(new AIError('Bad key', 'auth', 401))]);
    const flush = vi.fn(async () => undefined);
    const session = await renderSession({ createHost: () => fakeHost({ flush }) });
    await session.ask('Go');
    expect(session.now()).toMatchObject({ error: 'Bad key', isProcessing: false });
    expect(disk.rows()[0].error).toBe('Bad key');
    expect(flush).toHaveBeenCalledTimes(1);
    await session.ask('Again');
    expect(session.now().error).toBeNull();
    expect(disk.rows()[0].error).toBeUndefined();
  });

  it('shows a failed save and leaves the busy state', async () => {
    const disk = fakeChatDisk();
    scriptModel();
    const session = await renderSession({
      createHost: () => fakeHost({ flush: async () => { throw new Error('Storage is full'); } }),
    });
    await session.ask('Go');
    expect(session.now()).toMatchObject({ error: 'Storage is full', isProcessing: false });
    expect(disk.rows().at(-1)?.error).toBe('Storage is full');
    expect(readRunMarker(thread)).toBeNull();
  });

  it('retries a hiccup without leaving its half reply behind', async () => {
    const disk = fakeChatDisk();
    const model = scriptModel([
      async (_service, onChunk) => {
        onChunk?.({ content: 'Broken half' });
        throw new AIError('Overloaded', 'server', 503, 0);
      },
      say('Whole reply'),
    ]);
    const session = await renderSession();
    await session.ask('Go');
    expect(model.chat).toHaveBeenCalledTimes(2);
    expect(disk.text()).toEqual(['Go', 'Whole reply']);
    expect(session.now().error).toBeNull();
  });

  it('gives up after five tries', async () => {
    fakeChatDisk();
    const model = scriptModel(Array.from({ length: 9 }, () => fail(new AIError('Overloaded', 'server', 503, 0))));
    const session = await renderSession();
    await session.ask('Go');
    expect(model.chat).toHaveBeenCalledTimes(5);
    expect(session.now().error).toBe('Overloaded');
  });
});

describe('usage and cost', () => {
  const usage = (promptTokens: number, outputTokens: number) => ({ promptTokens, outputTokens }) as never;
  const estimated: RequestCost = { currency: 'USD', amount: 0.1, estimated: true };
  const final: RequestCost = { currency: 'USD', amount: 0.25 };

  it('adds up the whole run on the last reply and saves it', async () => {
    const disk = fakeChatDisk();
    scriptModel([
      toolCall('update_entry', { id: 4 }, { usage: usage(100, 10) }),
      say('Done.', { usage: usage(200, 20) }),
    ]);
    const session = await renderSession();
    await session.ask('Go');
    const stats = session.now().chatHistory.at(-1)?.stats;
    expect(stats?.agentRun).toMatchObject({ requests: 2, responses: 2, promptTokens: 300, outputTokens: 30 });
    expect(stats).toMatchObject({ modelId: 'mock', promptTokens: 200 });
    expect(disk.rows().at(-1)?.stats?.agentRun).toMatchObject({ requests: 2, promptTokens: 300 });
  });

  function billedRun() {
    let settle: (cost: RequestCost) => void = () => {};
    vi.spyOn(nanoBilling, 'lookupNanoGPTCharge').mockImplementation(
      () => new Promise((resolve) => { settle = resolve; }),
    );
    scriptModel([async (service) => {
      service.onBilling?.({ requestId: 'req-1', cost: estimated });
      return { content: 'Done.' };
    }]);
    return (cost: RequestCost) => act(async () => settle(cost));
  }

  it('swaps the estimate for the final charge when it arrives, here and on disk', async () => {
    const disk = fakeChatDisk();
    const settle = billedRun();
    const session = await renderSession();
    await session.ask('Go');
    expect(session.now().chatHistory.at(-1)?.stats?.costs).toEqual([estimated]);
    await settle(final);
    expect(session.now().chatHistory.at(-1)?.stats?.costs).toEqual([final]);
    expect(disk.rows().at(-1)?.stats?.costs).toEqual([final]);
  });

  it('does not bring a cleared chat back when a charge arrives late', async () => {
    const disk = fakeChatDisk();
    const settle = billedRun();
    const session = await renderSession();
    await session.ask('Go');
    act(() => session.now().handleNewChat());
    await settle(final);
    expect(session.shown()).toEqual([]);
    expect(disk.rows()).toEqual([]);
  });
});
