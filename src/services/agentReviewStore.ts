import Dexie, { liveQuery } from 'dexie';
import { characterDb } from '../db';
import type { ChatOwnerType, StoredAgentReview } from '../db/characterTypes';
import { normalizeChatSettings } from './chat/chatPresets';
import { showEphemeralToast } from '../utils/ephemeralToast';

export interface ReviewOwner {
  ownerType: ChatOwnerType;
  ownerId: string;
}

const keyFor = ({ ownerType, ownerId }: ReviewOwner): [string, string] => [ownerType, ownerId];

/** For a run or review that finds its item deleted, which only another tab can do. */
export function sayItemDeleted(ownerType: ChatOwnerType): void {
  showEphemeralToast({
    type: 'error',
    title: 'Nothing was saved',
    message: `This ${ownerType === 'character' ? 'card' : ownerType} was deleted.`,
  });
}

async function itemExists({ ownerType, ownerId, items }: StoredAgentReview): Promise<boolean> {
  if (ownerType === 'persona') {
    // A new persona has nothing in the vault to look for yet.
    if ((items[0]?.payload as { isNew?: boolean } | undefined)?.isNew) return true;
    const settings = await characterDb.settings.get('app-settings');
    return normalizeChatSettings(settings?.chat).personaLibrary.items.some((item) => item.id === ownerId);
  }
  const table = ownerType === 'character' ? characterDb.characters : characterDb.lorebooks;
  return await table.where('id').equals(ownerId).count() > 0;
}

/** Reviews waiting for a decision, one per agent chat. */
export const reviewStore = {
  /** Calls back with the saved review now and on every change, from any tab. */
  watch(owner: ReviewOwner, next: (row: StoredAgentReview | undefined) => void): () => void {
    const subscription = liveQuery(() => characterDb.agentReviews.get(keyFor(owner))).subscribe({
      next,
      error: (error) => {
        console.error('Failed to load the waiting review:', error);
        next(undefined);
      },
    });
    return () => subscription.unsubscribe();
  },

  /** Calls back with every item that has a saved review, now and on every change. */
  watchOwners(next: (owners: ReviewOwner[]) => void): () => void {
    const subscription = liveQuery(() => characterDb.agentReviews.toCollection().primaryKeys()).subscribe({
      next: (keys) => next(keys.map(([ownerType, ownerId]) => ({ ownerType: ownerType as ChatOwnerType, ownerId }))),
      error: (error) => console.error('Failed to list the waiting reviews:', error),
    });
    return () => subscription.unsubscribe();
  },

  personaReviews(): Promise<StoredAgentReview[]> {
    return characterDb.agentReviews
      .where('[ownerType+ownerId]')
      .between(['persona', Dexie.minKey], ['persona', Dexie.maxKey])
      .toArray();
  },

  async has(owner: ReviewOwner): Promise<boolean> {
    if (!owner.ownerId) return false;
    return (await characterDb.agentReviews.get(keyFor(owner))) !== undefined;
  },

  /** Resolves false when it could not be stored, so the caller can keep warning before a leave. */
  async save(row: StoredAgentReview): Promise<boolean> {
    try {
      let deleted = false;
      await characterDb.transaction('rw', characterDb.characters, characterDb.lorebooks, characterDb.settings, characterDb.agentReviews, async () => {
        // Nothing left to review once the item is deleted.
        if (!await itemExists(row)) {
          deleted = true;
          return;
        }
        await characterDb.agentReviews.put(row);
      });
      if (deleted) sayItemDeleted(row.ownerType);
      return true;
    } catch (error) {
      console.error('Failed to save the waiting review:', error);
      showEphemeralToast({
        type: 'error',
        title: 'Review not saved',
        message: 'Finish it before you leave, or it will be lost.',
        durationMs: 6000,
      });
      return false;
    }
  },

  async clear(owner: ReviewOwner): Promise<void> {
    try {
      await characterDb.agentReviews.delete(keyFor(owner));
    } catch (error) {
      console.error('Failed to clear the finished review:', error);
    }
  },
};
