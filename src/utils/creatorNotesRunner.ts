import { NotesTooComplexError, type RunNotesJob } from './creatorNotesJobs';

const TIME_LIMIT_MS = 5000;

let worker: Worker | null = null;
let queue: Promise<unknown> = Promise.resolve();

function nextMessage(target: Worker, timeLimit?: number): Promise<unknown> {
  return new Promise((resolve, reject) => {
    const fail = (error: Error) => {
      clearTimeout(timer);
      target.terminate();
      worker = null;
      reject(error);
    };
    const timer = timeLimit === undefined
      ? undefined
      : setTimeout(() => fail(new NotesTooComplexError()), timeLimit);
    target.onmessage = (event) => {
      clearTimeout(timer);
      resolve(event.data);
    };
    target.onerror = () => fail(timeLimit === undefined
      ? new Error('Creator Notes worker failed to load')
      : new NotesTooComplexError());
  });
}

/** Runs a text step off the main thread, one at a time, and gives up on one that takes too long. */
export const runNotesJob: RunNotesJob = (job, ...args) => {
  const result = queue.then(async () => {
    if (!worker) {
      worker = new Worker(new URL('./creatorNotesWorker.ts', import.meta.url), { type: 'module' });
      // Loading the worker is not timed, so a slow connection never reads as a complex card.
      await nextMessage(worker);
    }
    const reply = nextMessage(worker, TIME_LIMIT_MS);
    worker.postMessage({ job, args });
    return reply;
  });
  queue = result.catch(() => {});
  return result as ReturnType<typeof runNotesJob<typeof job>>;
};
