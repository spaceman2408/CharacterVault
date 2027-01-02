import { useCallback, useRef } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { findPersonaDraft, requestAgentChat, takeAgentMessage } from '../agent';
import { useCharacterContext, useLorebookContext } from '../context';
import { characterDb } from '../db';
import type { ChatOwnerType } from '../db/characterTypes';
import { readPersonaEntry } from '../services/chat/personaVault';
import { queueSave, settleEditors } from '../services/itemSaves';
import { rememberEditorEntry } from '../utils/editorEntry';
import { visitEditorSection } from '../utils/editorSection';
import { flushChatSessions } from '../utils/chatSessionFlush';
import { showEphemeralToast } from '../utils/ephemeralToast';

interface OpenOptions {
  /** Also show the agent chat. Personas always do when there is room beside the fields. */
  showAgent?: boolean;
  /** Sent in the agent chat once it shows. */
  message?: string;
  /** Opens the editor on this lorebook entry. */
  entryId?: number;
  /** Set when coming from a chat, so the card's editor leads back to it. */
  fromChat?: string;
  onMissing: () => void;
}

async function saveOpenItem() {
  await flushChatSessions();
  await queueSave(settleEditors);
}

/** Makes a card and has the agent start on it. False when that failed. */
export function useAskForNewCard() {
  const { createCharacter } = useCharacterContext();
  const { pathname } = useLocation();
  const navigate = useNavigate();
  return useCallback(async (message: string): Promise<boolean> => {
    try {
      await saveOpenItem();
      // The personas page closes any open item, so it has to go first.
      if (pathname !== '/') await navigate('/');
      const { id } = await createCharacter({ name: 'New card' });
      requestAgentChat('character', id, message);
      return true;
    } catch (error) {
      console.error('Failed to create a card:', error);
      showEphemeralToast({ type: 'error', title: 'Failed to create character', message: 'Please try again.' });
      return false;
    }
  }, [createCharacter, navigate, pathname]);
}

/** Opens a card, lorebook or persona from anywhere, saving the open one first. False when it could not. */
export function useOpenVaultItem() {
  const { currentCharacter, openCharacter } = useCharacterContext();
  const { currentLorebook, openLorebook } = useLorebookContext();
  const { pathname } = useLocation();
  const navigate = useNavigate();
  const openingRef = useRef(false);

  return useCallback(async (type: ChatOwnerType, id: string, { showAgent = false, message, entryId, fromChat, onMissing }: OpenOptions): Promise<boolean> => {
    if (openingRef.current) return false;
    openingRef.current = true;
    try {
      if (type === 'persona') {
        if (!(await readPersonaEntry(id) ?? await findPersonaDraft(id))) {
          onMissing();
          return false;
        }
        await saveOpenItem();
        requestAgentChat(type, id, message, showAgent);
        return true;
      }
      const isCard = type === 'character';
      if (await (isCard ? characterDb.characters : characterDb.lorebooks).where('id').equals(id).count() === 0) {
        onMissing();
        return false;
      }
      if (showAgent) requestAgentChat(type, id, message);
      if (isCard && entryId !== undefined) {
        visitEditorSection(id, 'lorebook');
        rememberEditorEntry(id, { id: entryId, open: true });
      }
      const alreadyOpen = (isCard ? currentCharacter : currentLorebook)?.id === id;
      if (!alreadyOpen) {
        await saveOpenItem();
        // The personas page closes any open item, so it has to go first.
        if (pathname === '/personas') await navigate('/');
        await (isCard ? openCharacter : openLorebook)(id);
      }
      if (pathname !== '/') await navigate('/', { state: { fromChat, openEntry: !isCard && entryId !== undefined ? { bookId: id, id: entryId } : undefined } });
      return true;
    } catch (error) {
      console.error('Failed to open an item:', error);
      showEphemeralToast({ type: 'error', title: "Couldn't open it", message: 'Please try again.' });
      takeAgentMessage(type, id);
      return false;
    } finally {
      openingRef.current = false;
    }
  }, [currentCharacter, currentLorebook, navigate, openCharacter, openLorebook, pathname]);
}
