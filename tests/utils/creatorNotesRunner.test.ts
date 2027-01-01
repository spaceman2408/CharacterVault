import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { NotesTooComplexError } from '../../src/utils/creatorNotesJobs';
import { runNotesJob } from '../../src/utils/creatorNotesRunner';

const workers: FakeWorker[] = [];

class FakeWorker {
  onmessage: ((event: { data: unknown }) => void) | null = null;
  onerror: (() => void) | null = null;
  terminate = vi.fn();
  constructor() {
    workers.push(this);
    setTimeout(() => this.onmessage?.({ data: 'ready' }), 20_000);
  }
  postMessage({ args }: { args: string[] }) {
    if (args[0] === 'crash') setTimeout(() => this.onerror?.());
    else if (args[0] !== 'hang') setTimeout(() => this.onmessage?.({ data: `<p>${args[0]}</p>` }));
  }
}

beforeEach(() => {
  vi.useFakeTimers();
  vi.stubGlobal('Worker', FakeWorker);
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

it('stops a step that takes too long and carries on with a new worker', async () => {
  const run = (text: string) => runNotesJob('toHtml', text, 'Aria', 'User').catch((error: unknown) => error);
  const results = Promise.all([run('slow to load'), run('hang'), run('next'), run('crash'), run('last')]);
  await vi.runAllTimersAsync();

  expect(await results).toEqual([
    '<p>slow to load</p>', expect.any(NotesTooComplexError), '<p>next</p>', expect.any(NotesTooComplexError), '<p>last</p>',
  ]);
  expect(workers).toHaveLength(3);
  expect(workers[0].terminate).toHaveBeenCalled();
  expect(workers[1].terminate).toHaveBeenCalled();
});
