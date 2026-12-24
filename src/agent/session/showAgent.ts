import type { ChatOwnerType } from '../../db/characterTypes';

type Owner = { ownerType: ChatOwnerType; ownerId: string };

let requested: Owner | null = null;
let unsent: (Owner & { message: string }) | null = null;
const listeners = new Set<() => void>();

/** Asks the editor of an item, now or once it opens, to show the agent chat, and to send `message` there. */
export function requestAgentChat(ownerType: ChatOwnerType, ownerId: string, message?: string): void {
  requested = { ownerType, ownerId };
  unsent = message ? { ownerType, ownerId, message } : null;
  listeners.forEach((listener) => listener());
}

/** The message waiting for this item's chat. It is handed out once. */
export function takeAgentMessage(ownerType: ChatOwnerType, ownerId: string): string | undefined {
  if (unsent?.ownerType !== ownerType || unsent.ownerId !== ownerId) return undefined;
  const { message } = unsent;
  unsent = null;
  return message;
}

export function subscribeAgentRequests(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/** Personas open in a dialog of the persona vault, so the vault answers for all of them. */
export function onPersonaRequest(show: (id: string) => void): () => void {
  return answer((owner) => owner.ownerType === 'persona', ({ ownerId }) => show(ownerId));
}

export function onAgentChatRequest(ownerType: ChatOwnerType, ownerId: string, show: () => void): () => void {
  return answer((owner) => owner.ownerType === ownerType && owner.ownerId === ownerId, show);
}

function answer(mine: (owner: Owner) => boolean, show: (owner: Owner) => void): () => void {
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
  listeners.add(check);
  return () => {
    listeners.delete(check);
  };
}
