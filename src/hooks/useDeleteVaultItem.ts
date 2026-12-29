import { useCallback } from 'react';
import { discardAgentRun } from '../agent';
import { useCharacterContext, useLorebookContext } from '../context';
import type { ChatOwnerType, PersonaEntry, PersonaLibrary } from '../db/characterTypes';
import { reviewStore } from '../services/agentReviewStore';
import { chatHistoryService } from '../services/ChatHistoryService';
import { fallbackPersona } from '../services/chat/personaLibrary';
import { commitPersonas, deletePersona, readPersonaEntry } from '../services/chat/personaVault';

export async function removePersona(initial: PersonaEntry): Promise<void> {
  const agentRunGone = await discardAgentRun('persona', initial.id);
  await commitPersonas((current) => deletePersona(current, initial));
  agentRunGone();
  await Promise.all([
    reviewStore.clear({ ownerType: 'persona', ownerId: initial.id }),
    chatHistoryService.clear({ ownerType: 'persona', ownerId: initial.id, panel: 'agent' }),
  ]);
}

export function personaDeleteMessage(library: PersonaLibrary, persona: PersonaEntry): string {
  const others = library.items.filter((item) => item.id !== persona.id);
  const notice = library.activeId === persona.id && others.length
    ? `“${fallbackPersona(others).name.trim() || 'User'}” will become active in all chats. `
    : '';
  return `${notice}Past message names and SillyTavern stay unchanged.`;
}

/** Deletes any item the way its library does. */
export function useDeleteVaultItem(): (type: ChatOwnerType, id: string) => Promise<void> {
  const { deleteCharacter } = useCharacterContext();
  const { deleteLorebook } = useLorebookContext();
  return useCallback(async (type, id) => {
    if (type === 'character') return deleteCharacter(id);
    if (type === 'lorebook') return deleteLorebook(id);
    const persona = await readPersonaEntry(id);
    if (persona) await removePersona(persona);
  }, [deleteCharacter, deleteLorebook]);
}
