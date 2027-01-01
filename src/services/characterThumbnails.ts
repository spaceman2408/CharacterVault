import { characterDb, thumbnailKey } from '../db/CharacterDatabase';
import { generatePortraitThumbnail } from '../utils/thumbnail';

const waiting = new Set<string>();
let working = false;

async function makeThumbnail(id: string): Promise<void> {
  const character = await characterDb.characters.get(id);
  if (!character?.imageData) return;
  const small = await generatePortraitThumbnail(character.imageData);
  const image = small.length < character.imageData.length ? small : character.imageData;
  await characterDb.transaction('rw', characterDb.characterListIndex, characterDb.thumbnails, async () => {
    // Deleted meanwhile: nothing would ever remove this again.
    if (!(await characterDb.characterListIndex.get(id))) return;
    await characterDb.thumbnails.put({ image, source: character.thumbnailData }, thumbnailKey('character', id));
  });
}

async function work(): Promise<void> {
  if (working) return;
  working = true;
  // One at a time: each needs its whole card in memory.
  for (const id of waiting) {
    waiting.delete(id);
    try {
      await makeThumbnail(id);
    } catch { /* The card keeps its small picture. */ }
  }
  working = false;
}

/** Makes the sharp picture for a card on screen. Returns a cancel for when it leaves first. */
export function requestCharacterThumbnail(id: string): () => void {
  waiting.add(id);
  void work();
  return () => waiting.delete(id);
}
