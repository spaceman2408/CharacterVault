import { characterDb } from '../../../db/CharacterDatabase';
import type { CharacterBook, CharacterSpec } from '../../../db/characterTypes';
import { createEmptyCharacterBook } from '../../../db/characterTypes';
import { estimateTokens } from '../../../services/AIService';
import { v4 as uuid } from 'uuid';
import { commitPersonas, readPersonaVault, savePersona } from '../../../services/chat/personaVault';
import { CHARACTERS_CHANGED } from '../../../services/companion/characters';
import { LOREBOOKS_CHANGED } from '../../../services/companion/lorebooks';

export const VAULT_ITEM_TYPES = ['character', 'lorebook', 'persona'] as const;
export type VaultItemType = (typeof VAULT_ITEM_TYPES)[number];

export interface VaultRow {
  type: VaultItemType;
  id: string;
  name: string;
  vaultLabel?: string;
  tokens: number;
  tags: string[];
  description: string;
  entryCount?: number;
  usedAt: string;
}

export type VaultDraft = { name: string } & (
  | { type: 'character'; spec: CharacterSpec; book: CharacterBook }
  | { type: 'lorebook'; description: string; book: CharacterBook }
  | { type: 'persona'; title: string; description: string }
);

export type VaultItem = VaultDraft & { id: string; vaultLabel?: string };

/** The vault as the agent sees it. Nothing here changes or deletes an item that already exists. */
export interface VaultSource {
  list(): Promise<VaultRow[]>;
  read(id: string): Promise<VaultItem | undefined>;
  /** Resolves to the new item's id. */
  create(draft: VaultDraft): Promise<string>;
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
        type: 'character', id: item.id, name: item.name, vaultLabel: item.vaultLabel, tokens: item.totalTokens, tags: item.tags ?? [],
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
        type: 'character', id, name: character.name, vaultLabel: character.vaultLabel, spec: character.data.spec,
        book: character.data.characterBook ?? createEmptyCharacterBook(),
      };
    }
    const persona = (await readPersonaVault(false)).items.find((item) => item.id === id);
    return persona && { type: 'persona', id, name: persona.name, title: persona.title ?? '', description: persona.description };
  },

  async create(draft) {
    if (draft.type === 'persona') {
      const { name, title, description } = draft;
      const id = uuid();
      await commitPersonas((current) => savePersona(current, { id, name, description, ...(title && { title }) }, false));
      return id;
    }
    if (draft.type === 'lorebook') {
      const { id } = await characterDb.createLorebook({ name: draft.name, description: draft.description, book: draft.book });
      window.dispatchEvent(new Event(LOREBOOKS_CHANGED));
      return id;
    }
    const { id } = await characterDb.createCharacter({
      name: draft.name,
      data: { spec: draft.spec, ...(draft.book.entries.length > 0 && { characterBook: draft.book }) },
    });
    window.dispatchEvent(new Event(CHARACTERS_CHANGED));
    return id;
  },
};

export async function vaultItemExists(type: VaultItemType, id: string): Promise<boolean> {
  if (type === 'persona') return (await readPersonaVault(false)).items.some((item) => item.id === id);
  return await (type === 'character' ? characterDb.characters : characterDb.lorebooks).where('id').equals(id).count() > 0;
}
