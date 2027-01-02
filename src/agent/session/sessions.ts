import { composerKey, setComposerDraft } from '../../components/ai/composerDrafts';
import type { ChatOwnerType } from '../../db/characterTypes';
import { chatThreadKey, type ChatThreadRef } from '../../services/ChatHistoryService';
import { clearRunMarker } from '../ui/runMarker';
import { dropHeldReview, hasUnsavedReviews, subscribeHeldReviews } from './heldReviews';
import { AgentSession, type RunOutcome } from './session';

export interface AgentActivity {
  ownerType: ChatOwnerType;
  ownerId: string;
  state: 'working' | RunOutcome;
}

const sessions = new Map<string, AgentSession>();
const viewers = new Map<AgentSession, number>();
const listeners = new Set<() => void>();
/** Runs that ended while their chat was not on screen, until it is opened. */
const ended = new Map<string, { thread: ChatThreadRef; outcome: RunOutcome }>();
let activity: readonly AgentActivity[] | null = null;

const agentThread = (ownerType: ChatOwnerType, ownerId: string): ChatThreadRef => ({ ownerType, ownerId, panel: 'agent' });

/** The one session for an item's agent chat. An item without an id yet gets its own, unshared. */
export function sessionFor(thread: ChatThreadRef): AgentSession {
  if (!thread.ownerId) return new AgentSession(thread);
  const key = chatThreadKey(thread);
  const existing = sessions.get(key);
  if (existing) return existing;
  const session = new AgentSession(thread);
  sessions.set(key, session);
  return session;
}

export function openSession(session: AgentSession): void {
  if (session.thread.ownerId) sessions.set(chatThreadKey(session.thread), session);
  const count = viewers.get(session) ?? 0;
  viewers.set(session, count + 1);
  if (count === 0 && !session.isOpen) session.open();
  watch(session);
  ended.delete(chatThreadKey(session.thread));
  changed();
}

const watched = new WeakSet<AgentSession>();

function watch(session: AgentSession): void {
  if (watched.has(session)) return;
  watched.add(session);
  let working = session.isWorking;
  session.subscribe(() => {
    if (working === session.isWorking) return;
    working = session.isWorking;
    noteEnd(session);
    changed();
  });
}

function noteEnd(session: AgentSession): void {
  const key = chatThreadKey(session.thread);
  const { outcome, thread } = session;
  if (session.isWorking || viewers.has(session) || !outcome) ended.delete(key);
  else ended.set(key, { thread, outcome });
}

function dispose(session: AgentSession): void {
  const key = chatThreadKey(session.thread);
  if (sessions.get(key) === session) sessions.delete(key);
  viewers.delete(session);
  session.close();
}

/** Leaving. A run that is still going keeps its session until it has saved. */
export function closeSession(session: AgentSession): void {
  const count = (viewers.get(session) ?? 1) - 1;
  if (count > 0) {
    viewers.set(session, count);
    return;
  }
  viewers.delete(session);
  if (session.thread.ownerId && session.isBusy) {
    void session.finished.then(() => {
      if (!viewers.has(session) && !session.isBusy) dispose(session);
    });
  } else {
    dispose(session);
  }
  changed();
}

export function isAgentWorking(ownerType: ChatOwnerType, ownerId: string): boolean {
  return sessions.get(chatThreadKey(agentThread(ownerType, ownerId)))?.isWorking ?? false;
}

/** Like `isAgentWorking`, and also just after a send, before the run starts. */
export function isAgentBusy(ownerType: ChatOwnerType, ownerId: string): boolean {
  return sessions.get(chatThreadKey(agentThread(ownerType, ownerId)))?.isBusy ?? false;
}

/** Runs going in this tab, and those that ended unseen. The same array until something changes. */
export function agentActivity(): readonly AgentActivity[] {
  activity ??= [
    ...[...sessions.values()]
      .filter((session) => session.isWorking)
      .map((session) => ({ ...owner(session.thread), state: 'working' as const })),
    ...[...ended.values()].map(({ thread, outcome }) => ({ ...owner(thread), state: outcome })),
  ];
  return activity;
}

const owner = ({ ownerType, ownerId }: ChatThreadRef) => ({ ownerType, ownerId });

export function isAgentChatOpen(ownerType: ChatOwnerType, ownerId: string): boolean {
  const session = sessions.get(chatThreadKey(agentThread(ownerType, ownerId)));
  return session !== undefined && viewers.has(session);
}

/** Like Stop in the chat: what the run finished is saved. */
export function stopAgentRun(ownerType: ChatOwnerType, ownerId: string): void {
  sessions.get(chatThreadKey(agentThread(ownerType, ownerId)))?.stop();
}

export function dismissEndedRun(ownerType: ChatOwnerType, ownerId: string): void {
  if (ended.delete(chatThreadKey(agentThread(ownerType, ownerId)))) changed();
}

export function subscribeSessions(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/**
 * Before an item is deleted: stops its run without saving anything and waits for it.
 * If the delete then fails, the chat says the run was cut off. Call the result once it worked.
 */
export async function discardAgentRun(ownerType: ChatOwnerType, ownerId: string): Promise<() => void> {
  const thread = agentThread(ownerType, ownerId);
  await sessions.get(chatThreadKey(thread))?.discard();
  return () => {
    clearRunMarker(thread);
    dropHeldReview(thread);
    dismissEndedRun(ownerType, ownerId);
    setComposerDraft(composerKey('agent', ownerType, ownerId), '');
  };
}

const warn = (event: BeforeUnloadEvent) => event.preventDefault();

function changed(): void {
  activity = null;
  const active = hasUnsavedReviews() || [...sessions.values()].some((session) => session.isWorking);
  if (active) window.addEventListener('beforeunload', warn);
  else window.removeEventListener('beforeunload', warn);
  listeners.forEach((listener) => listener());
}

subscribeHeldReviews(changed);
