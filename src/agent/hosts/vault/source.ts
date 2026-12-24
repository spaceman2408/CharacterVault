import { characterDb } from '../../../db/CharacterDatabase';
import type { CharacterBook, CharacterSpec } from '../../../db/characterTypes';
import { createEmptyCharacterBook } from '../../../db/characterTypes';
import { estimateTokens } from '../../../services/AIService';
import { readPersonaVault } from '../../../services/chat/personaVault';

export const VAULT_ITEM_TYPES = ['character', 'lorebook', 'persona'] as const;
export type VaultItemType = (typeof VAULT_ITEM_TYPES)[number];

export interface VaultRow {
  type: VaultItemType;
  id: string;
  name: string;
  tokens: number;
  tags: string[];
  description: string;
  entryCount?: number;
  usedAt: string;
}

export type VaultItem = { id: string; name: string } & (
  | { type: 'character'; spec: CharacterSpec; book: CharacterBook }
  | { type: 'lorebook'; description: string; book: CharacterBook }
  | { type: 'persona'; title: string; description: string }
);

/** Read-only view of everything saved in the vault. */
export interface VaultSource {
  list(): Promise<VaultRow[]>;
  read(id: string): Promise<VaultItem | undefined>;
}

export const vaultSource: VaultSource = {
  async list() {
    const [characters, lorebooks, personas] = await Promise.all([
      characterDb.getAllCharacterListItems(),
      characterDb.getAllLorebookListItems(),
      readPersonaVault(false),
    ]);
    return [
      ...characters.map((item): VaultRow => ({
        type: 'character', id: item.id, name: item.name, tokens: item.totalTokens, tags: item.tags ?? [],
        description: '', usedAt: String(item.lastOpenedAt ?? item.updatedAt),
      })),
      ...lorebooks.map((item): VaultRow => ({
        type: 'lorebook', id: item.id, name: item.name, tokens: item.totalTokens, tags: item.tags ?? [],
        description: item.description ?? '', entryCount: item.entryCount, usedAt: String(item.lastOpenedAt ?? item.updatedAt),
      })),
      ...personas.items.map((item): VaultRow => ({
        type: 'persona', id: item.id, name: item.name, tokens: estimateTokens(item.description), tags: [],
        description: [item.title, item.description].filter(Boolean).join(' — '), usedAt: String(item.lastOpenedAt ?? ''),
      })),
    ];
  },

  async read(id) {
    const lorebook = await characterDb.getLorebook(id);
    if (lorebook) {
      return { type: 'lorebook', id, name: lorebook.name, description: lorebook.description ?? '', book: lorebook.book };
    }
    const character = await characterDb.getCharacter(id);
    if (character) {
      return {
        type: 'character', id, name: character.name, spec: character.data.spec,
        book: character.data.characterBook ?? createEmptyCharacterBook(),
      };
    }
    const persona = (await readPersonaVault(false)).items.find((item) => item.id === id);
    return persona && { type: 'persona', id, name: persona.name, title: persona.title ?? '', description: persona.description };
  },
};
