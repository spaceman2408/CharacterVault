import type { ChatOwnerType } from '../../db/characterTypes';

type Owner = { ownerType: ChatOwnerType; ownerId: string };

/** Long enough for an item to open. Later than that, sending it would come as a surprise. */
const MESSAGE_WAIT_MS = 10_000;

let requested: (Owner & { chatFirst: boolean }) | null = null;
let unsent: (Owner & { message: string; at: number }) | null = null;
const listeners = new Set<() => void>();

/**
 * Asks the editor of an item, now or once it opens, to show the agent chat, and to send `message` there.
 * `chatFirst` false: a persona shows its fields instead when there is no room for both.
 */
export function requestAgentChat(ownerType: ChatOwnerType, ownerId: string, message?: string, chatFirst = true): void {
  requested = { ownerType, ownerId, chatFirst };
  unsent = message ? { ownerType, ownerId, message, at: Date.now() } : null;
  listeners.forEach((listener) => listener());
}

/** The message waiting for this item's chat. It is handed out once. */
export function takeAgentMessage(ownerType: ChatOwnerType, ownerId: string): string | undefined {
  if (unsent?.ownerType !== ownerType || unsent.ownerId !== ownerId) return undefined;
  const { message, at } = unsent;
  unsent = null;
  return Date.now() - at < MESSAGE_WAIT_MS ? message : undefined;
}

export function subscribeAgentRequests(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/** Personas open in a dialog over any page, so `PersonaRequests` answers for all of them. */
export function onPersonaRequest(show: (id: string, chatFirst: boolean) => void): () => void {
  return answer((owner) => owner.ownerType === 'persona', ({ ownerId, chatFirst }) => show(ownerId, chatFirst));
}

export function onAgentChatRequest(ownerType: ChatOwnerType, ownerId: string, show: () => void): () => void {
  return answer((owner) => owner.ownerType === ownerType && owner.ownerId === ownerId, show);
}

function answer(mine: (owner: Owner) => boolean, show: (request: Owner & { chatFirst: boolean }) => void): () => void {
  const check = () => {
    if (!requested || !mine(requested)) return;
    const answered = requested;
    show(answered);
    // Not cleared at once: StrictMode mounts the editor twice, and the second time resets its panel.
    setTimeout(() => {
      if (requested === answered) requested = null;
    });
  };
  check();
  return subscribeAgentRequests(check);
}
