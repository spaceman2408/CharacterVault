import { describe, expect, it } from 'vitest';
import { IMPORTED_CHARACTER_FLAG, type Character } from '../../src/db/characterTypes';
import { CharacterExportService } from '../../src/services/CharacterExportService';

const PHYSICAL_DESCRIPTION = 'Tall, silver hair, amber eyes.';

function makeCharacter(overrides: Partial<Character> = {}): Character {
  return {
    id: 'char-1',
    name: 'Kisuki',
    imageData: '',
    thumbnailData: '',
    version: 1,
    createdAt: '2020-01-01T00:00:00.000Z',
    updatedAt: '2020-01-01T00:00:00.000Z',
    data: {
      spec: {
        name: 'Kisuki',
        description: 'A paralegal',
        personality: '',
        scenario: '',
        first_mes: '',
        mes_example: '',
        system_prompt: '',
        post_history_instructions: '',
        alternate_greetings: [],
        physical_description: PHYSICAL_DESCRIPTION,
        creator_notes: '',
        creator: '',
        character_version: '',
        tags: ['office'],
      },
      extensions: {},
    },
    ...overrides,
  };
}

describe('CharacterExportService card field coverage', () => {
  const service = new CharacterExportService();

  it('exports physical_description in V3 JSON', async () => {
    const result = await service.exportAsJSON(makeCharacter());
    expect(result.success).toBe(true);
    const card = JSON.parse(await result.blob!.text());
    expect(card.spec).toBe('chara_card_v3');
    expect(card.data.physical_description).toBe(PHYSICAL_DESCRIPTION);
  });

  it('exports physical_description in V2 JSON', async () => {
    const result = await service.exportAsV2(makeCharacter());
    expect(result.success).toBe(true);
    const card = JSON.parse(await result.blob!.text());
    expect(card.spec).toBe('chara_card_v2');
    expect(card.data.physical_description).toBe(PHYSICAL_DESCRIPTION);
  });

  it('exports a blank character_version as blank', async () => {
    for (const result of [await service.exportAsJSON(makeCharacter()), await service.exportAsV2(makeCharacter())]) {
      const card = JSON.parse(await result.blob!.text());
      expect(card.data.character_version).toBe('');
    }
  });

  it('keeps letters from any script in export filenames', async () => {
    const result = await service.exportAsJSON(makeCharacter({ name: '日本 Élodie-2' }));
    expect(result.filename).toBe('日本_élodie_2.json');
  });

  it('leaves the internal import flag out of exported extensions', async () => {
    const character = makeCharacter();
    character.data.extensions = { talkativeness: '0.5', [IMPORTED_CHARACTER_FLAG]: true };

    for (const result of [await service.exportAsJSON(character), await service.exportAsV2(character)]) {
      const card = JSON.parse(await result.blob!.text());
      expect(card.data.extensions).toEqual({ talkativeness: '0.5' });
    }
    expect(character.data.extensions[IMPORTED_CHARACTER_FLAG]).toBe(true);
  });

  it('writes lorebook entry options where SillyTavern reads them', async () => {
    const character = makeCharacter();
    character.data.characterBook = {
      entries: [
        {
          id: 0,
          keys: ['office'],
          content: 'The office.',
          enabled: true,
          insertion_order: 120,
          position: 'at_depth',
          depth: 2,
          excludeRecursion: true,
          extensions: {},
        },
      ],
      extensions: {},
    };

    const result = await service.exportAsJSON(character);
    const card = JSON.parse(await result.blob!.text());
    const entry = card.data.character_book.entries[0];
    expect(entry.insertion_order).toBe(120);
    expect(entry.position).toBe('after_char');
    expect(entry.extensions).toMatchObject({ position: 4, depth: 2, exclude_recursion: true });
    expect(entry.excludeRecursion).toBeUndefined();
  });
});
