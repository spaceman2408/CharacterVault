type FlushFn = () => void;

/**
 * 'draft' runs before 'save' so text still held by an editor reaches the save
 * queue before the queue is written out.
 */
export type PageHideStage = 'draft' | 'save';

const stages: Record<PageHideStage, Set<FlushFn>> = {
  draft: new Set(),
  save: new Set(),
};
let listening = false;

export function runPageHideFlushes(): void {
  for (const fn of [...stages.draft, ...stages.save]) {
    try {
      fn();
    } catch (error) {
      console.error('Page hide flush failed:', error);
    }
  }
}

function onVisibilityChange(): void {
  if (document.visibilityState === 'hidden') runPageHideFlushes();
}

// visibilitychange covers mobile app switches, where pagehide may never fire.
function listen(): void {
  if (listening) return;
  listening = true;
  window.addEventListener('pagehide', runPageHideFlushes);
  document.addEventListener('visibilitychange', onVisibilityChange);
}

export function registerPageHideFlush(fn: FlushFn, stage: PageHideStage = 'save'): () => void {
  listen();
  stages[stage].add(fn);
  return () => {
    stages[stage].delete(fn);
  };
}
