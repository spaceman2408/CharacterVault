import type { WorldInfoEntry } from './entries';

export interface TimedStatus {
  sticky: boolean;
  cooldown: boolean;
}

export interface ActivationEvent {
  /** Messages in the chat when the entries activated (the index of the message they were written for). */
  chatLength: number;
  keys: readonly string[];
}

/**
 * Replays recorded activations along the branch being generated, so each branch keeps its own timers.
 * Like SillyTavern, an effect lasts while the chat is no longer than its start plus its length, and
 * cooldown begins where sticky ends.
 */
export function replayTimedEffects(
  events: readonly ActivationEvent[],
  entries: ReadonlyMap<string, WorldInfoEntry>,
  chatLength: number,
): Map<string, TimedStatus> {
  const sticky = new Map<string, { start: number; end: number }>();
  const cooldown = new Map<string, { start: number; end: number }>();

  for (const event of [...events].sort((a, b) => a.chatLength - b.chatLength)) {
    if (event.chatLength >= chatLength) continue;
    for (const key of event.keys) {
      const entry = entries.get(key);
      if (!entry) continue;
      const current = sticky.get(key);
      if (current && event.chatLength > current.start && event.chatLength <= current.end) continue;
      if (entry.sticky > 0) {
        const end = event.chatLength + entry.sticky;
        sticky.set(key, { start: event.chatLength, end });
        if (entry.cooldown > 0) cooldown.set(key, { start: end, end: end + entry.cooldown });
        else cooldown.delete(key);
      } else if (entry.cooldown > 0) {
        cooldown.set(key, { start: event.chatLength, end: event.chatLength + entry.cooldown });
      }
    }
  }

  const status = new Map<string, TimedStatus>();
  const within = (window: { start: number; end: number } | undefined) =>
    window !== undefined && chatLength > window.start && chatLength <= window.end;
  for (const key of new Set([...sticky.keys(), ...cooldown.keys()])) {
    const isSticky = within(sticky.get(key));
    const isCooldown = !isSticky && within(cooldown.get(key));
    if (isSticky || isCooldown) status.set(key, { sticky: isSticky, cooldown: isCooldown });
  }
  return status;
}
