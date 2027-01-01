import { NOTES_JOBS } from './creatorNotesJobs';

const scope = self as unknown as {
  postMessage(message: unknown): void;
  onmessage: ((event: MessageEvent<{ job: keyof typeof NOTES_JOBS; args: unknown[] }>) => void) | null;
};

scope.onmessage = ({ data: { job, args } }) => {
  scope.postMessage((NOTES_JOBS[job] as (...args: unknown[]) => unknown)(...args));
};
scope.postMessage('ready');
