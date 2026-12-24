import type { ChatOwnerType } from '../../db/characterTypes';
import { chatThreadKey, type ChatThreadRef } from '../../services/ChatHistoryService';
import { clearRunMarker } from '../ui/runMarker';
import { dropHeldReview, hasUnsavedReviews, subscribeHeldReviews } from './heldReviews';
import { AgentSession } from './session';

const sessions = new Map<string, AgentSession>();
const viewers = new Map<AgentSession, number>();
const listeners = new Set<() => void>();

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

/** A persona is edited as a draft that goes away with its editor, so its run stops there too. */
export function keepsRunning(thread: ChatThreadRef): boolean {
  return Boolean(thread.ownerId) && thread.ownerType !== 'persona';
}

export function openSession(session: AgentSession): void {
  if (session.thread.ownerId) sessions.set(chatThreadKey(session.thread), session);
  const count = viewers.get(session) ?? 0;
  viewers.set(session, count + 1);
  if (count === 0 && !session.isOpen) session.open();
  watch(session);
}

const watched = new WeakSet<AgentSession>();

function watch(session: AgentSession): void {
  if (watched.has(session)) return;
  watched.add(session);
  let working = session.isWorking;
  session.subscribe(() => {
    if (working === session.isWorking) return;
    working = session.isWorking;
    changed();
  });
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
  if (keepsRunning(session.thread) && session.isBusy) {
    void session.finished.then(() => {
      if (!viewers.has(session) && !session.isBusy) dispose(session);
    });
    return;
  }
  dispose(session);
}

export function isAgentWorking(ownerType: ChatOwnerType, ownerId: string): boolean {
  return sessions.get(chatThreadKey(agentThread(ownerType, ownerId)))?.isWorking ?? false;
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
  };
}

const warn = (event: BeforeUnloadEvent) => event.preventDefault();

function changed(): void {
  const active = hasUnsavedReviews() || [...sessions.values()].some((session) => session.isWorking);
  if (active) window.addEventListener('beforeunload', warn);
  else window.removeEventListener('beforeunload', warn);
  listeners.forEach((listener) => listener());
}

subscribeHeldReviews(changed);
