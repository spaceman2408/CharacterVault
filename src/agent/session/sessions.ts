import { chatThreadKey, type ChatThreadRef } from '../../services/ChatHistoryService';
import { AgentSession } from './session';

const sessions = new Map<string, AgentSession>();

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
  session.open();
}

export function closeSession(session: AgentSession): void {
  const key = chatThreadKey(session.thread);
  if (sessions.get(key) === session) sessions.delete(key);
  session.close();
}
