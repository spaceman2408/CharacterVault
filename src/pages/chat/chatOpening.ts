import { characterDb } from '../../db/CharacterDatabase';
import type { Character, CharacterVaultSettings, PersonaEntry, VaultChatNode } from '../../db/characterTypes';
import { chatService, normalizeChatSettings, type LoadedChat } from '../../services/chat';
import { chatPersona } from '../../services/chat/personaLibrary';

export type Portraits = ReadonlyMap<string, string | undefined>;

/** Everything a chat's first paint shows. */
export interface ChatOpening {
  character: Character | null;
  loaded: LoadedChat | null;
  settingsRow: CharacterVaultSettings | undefined;
  attached: Awaited<ReturnType<typeof loadAttachedBooks>>;
  portraits: Portraits;
}

export async function loadAttachedBooks(characterId: string) {
  const links = await characterDb.characterLorebookAttachments.get(characterId);
  const books = await characterDb.lorebooks.bulkGet(links?.lorebookIds ?? []);
  return books.filter((book) => book !== undefined);
}

export function portraitIdsFor(persona: PersonaEntry | undefined, nodes: VaultChatNode[]): string[] {
  const ids = new Set<string>();
  if (persona) ids.add(persona.id);
  for (const node of nodes) if (node.personaId) ids.add(node.personaId);
  return [...ids];
}

export async function loadPortraits(ids: string[]): Promise<Portraits> {
  const images = await characterDb.personaPortraits.bulkGet(ids);
  return new Map(ids.map((id, i) => [id, images[i]]));
}

async function load(characterId: string, chatId: string): Promise<ChatOpening> {
  const [character, loaded, settingsRow, attached] = await Promise.all([
    characterDb.characters.get(characterId),
    chatService.loadChat(chatId),
    characterDb.settings.get('app-settings'),
    loadAttachedBooks(characterId),
  ]);
  const persona = settingsRow && chatPersona(normalizeChatSettings(settingsRow.chat).personaLibrary, loaded?.chat.personaId);
  const portraits = await loadPortraits(portraitIdsFor(persona, loaded?.nodes ?? []));
  return { character: character ?? null, loaded, settingsRow, attached, portraits };
}

const ABANDONED_MS = 5000;
let pending: { key: string; opening: Promise<ChatOpening> } | null = null;

/**
 * Loads a chat for `use()`. A suspended render keeps no state, so each retry has to get the same promise back
 * until the page mounts and calls `releaseOpening`.
 */
export function openChat(characterId: string, chatId: string): Promise<ChatOpening> {
  const key = `${characterId}/${chatId}`;
  if (pending?.key === key) return pending.opening;
  const opening = load(characterId, chatId);
  pending = { key, opening };
  const expire = () => setTimeout(() => releaseOpening(opening), ABANDONED_MS);
  opening.then(expire, expire);
  return opening;
}

/** Forgets a loaded chat, so opening it again reads it fresh. */
export function releaseOpening(opening: Promise<ChatOpening>): void {
  if (pending?.opening === opening) pending = null;
}
