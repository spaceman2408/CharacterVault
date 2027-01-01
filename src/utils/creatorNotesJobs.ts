import { hasRemoteReference } from './creatorNotesRemote';
import { notesToHtml, scopeStyles } from './creatorNotesText';

/** The text steps of the preview. A crafted card can make any of them take minutes. */
export const NOTES_JOBS = {
  toHtml: notesToHtml,
  scopeStyles,
  hasRemoteReference,
};

type Jobs = typeof NOTES_JOBS;
export type NotesJob = keyof Jobs;
export type RunNotesJob = <J extends NotesJob>(job: J, ...args: Parameters<Jobs[J]>) => Promise<ReturnType<Jobs[J]>>;

export const runNotesJobHere: RunNotesJob = async (job, ...args) =>
  (NOTES_JOBS[job] as unknown as (...input: typeof args) => ReturnType<Jobs[typeof job]>)(...args);

export class NotesTooComplexError extends Error {}
