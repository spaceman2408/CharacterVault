import type { ChatOwnerType } from '../../db/characterTypes';

type Owner = { ownerType: ChatOwnerType; ownerId: string };

let requested: Owner | null = null;
const listeners = new Set<() => void>();

/** Asks the editor of an item, now or once it opens, to show the agent chat. */
export function requestAgentChat(ownerType: ChatOwnerType, ownerId: string): void {
  requested = { ownerType, ownerId };
  listeners.forEach((listener) => listener());
}

export function onAgentChatRequest(ownerType: ChatOwnerType, ownerId: string, show: () => void): () => void {
  const check = () => {
    if (requested?.ownerType !== ownerType || requested.ownerId !== ownerId) return;
    const answered = requested;
    show();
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
