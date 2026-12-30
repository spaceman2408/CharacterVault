import { describe, expect, it } from 'vitest';
import type { CharacterListItem } from '../../../src/db/characterTypes';
import { chatCharacters } from '../../../src/pages/chat/characterList';

const item = (id: string, name: string, vaultLabel?: string): CharacterListItem => ({
  id, name, vaultLabel, thumbnailData: '', updatedAt: '', createdAt: '', activeTokens: 0, totalTokens: 0, tags: [],
});
const items = [item('z', 'Zed'), item('f2', 'Faye', 'Shy version'), item('a', 'Ada'), item('f1', 'Faye', 'Main')];
const ids = (rows: { item: CharacterListItem }[]) => rows.map((row) => row.item.id);

describe('chatCharacters', () => {
  it('puts the latest chatted first, by their newest chat, then the rest by name and label', () => {
    const chats = [
      { characterId: 'a', updatedAt: '2026-01-02' },
      { characterId: 'z', updatedAt: '2026-01-03' },
      { characterId: 'a', updatedAt: '2026-01-01' },
    ];
    const rows = chatCharacters(items, chats, '');
    expect(ids(rows)).toEqual(['z', 'a', 'f1', 'f2']);
    expect(rows.map((row) => row.chattedAt)).toEqual(['2026-01-03', '2026-01-02', undefined, undefined]);
  });

  it('finds a character by vault label', () => {
    expect(ids(chatCharacters(items, [], 'shy'))).toEqual(['f2']);
  });
});
