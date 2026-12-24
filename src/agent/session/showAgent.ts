import type { ChatOwnerType } from '../../db/characterTypes';

type Owner = { ownerType: ChatOwnerType; ownerId: string };

let requested: Owner | null = null;
const listeners = new Set<() => void>();

/** Asks the editor of an item, now or once it opens, to show the agent chat. */
export function requestAgentChat(ownerType: ChatOwnerType, ownerId: string): void {
  requested = { ownerType, ownerId };
  listeners.forEach((listener) => listener());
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
