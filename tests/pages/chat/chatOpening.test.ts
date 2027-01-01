import { afterEach, expect, it, vi } from 'vitest';
import { characterDb } from '../../../src/db/CharacterDatabase';
import { chatService } from '../../../src/services/chat';
import { openChat } from '../../../src/pages/chat/chatOpening';

afterEach(() => vi.restoreAllMocks());

it('opens a chat without keeping the card image or persona portraits', async () => {
  vi.spyOn(characterDb.characters, 'get').mockResolvedValue({ id: 'c', name: 'Sam', imageData: 'data:full', thumbnailData: 'small' } as never);
  vi.spyOn(characterDb.settings, 'get').mockResolvedValue(undefined);
  vi.spyOn(characterDb.characterLorebookAttachments, 'get').mockResolvedValue(undefined);
  vi.spyOn(characterDb.lorebooks, 'bulkGet').mockResolvedValue([]);
  vi.spyOn(chatService, 'loadChat').mockResolvedValue({ chat: { id: 'x' }, nodes: [{ id: 'n', personaId: 'p' }] } as never);
  vi.spyOn(characterDb.thumbnails, 'bulkGet').mockResolvedValue([{ image: 'sharp' }] as never);
  const full = vi.spyOn(characterDb.personaPortraits, 'bulkGet');

  const opening = await openChat('c', 'x');
  expect(opening.character).toEqual({ id: 'c', name: 'Sam', thumbnailData: 'small' });
  expect([...opening.portraits]).toEqual([['p', 'sharp']]);
  expect(full).not.toHaveBeenCalled();
});
