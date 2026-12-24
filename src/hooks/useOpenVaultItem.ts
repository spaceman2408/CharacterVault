import { useCallback, useRef } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { findPersonaDraft, requestAgentChat } from '../agent';
import { useCharacterContext, useLorebookContext } from '../context';
import { characterDb } from '../db';
import type { ChatOwnerType } from '../db/characterTypes';
import { readPersonaEntry } from '../services/chat/personaVault';
import { queueSave, settleEditors } from '../services/itemSaves';
import { flushChatSessions } from '../utils/chatSessionFlush';
import { showEphemeralToast } from '../utils/ephemeralToast';

interface OpenOptions {
  /** Cards and lorebooks: also show the agent chat. Personas always open with it. */
  showAgent?: boolean;
  onMissing: () => void;
}

/** Opens a card, lorebook or persona from anywhere, saving the open one first. */
export function useOpenVaultItem() {
  const { currentCharacter, openCharacter } = useCharacterContext();
  const { currentLorebook, openLorebook } = useLorebookContext();
  const { pathname } = useLocation();
  const navigate = useNavigate();
  const openingRef = useRef(false);

  return useCallback(async (type: ChatOwnerType, id: string, { showAgent = false, onMissing }: OpenOptions) => {
    if (openingRef.current) return;
    openingRef.current = true;
    try {
      if (type === 'persona') {
        if (!(await readPersonaEntry(id) ?? await findPersonaDraft(id))) {
          onMissing();
          return;
        }
        await flushChatSessions();
        await queueSave(settleEditors);
        requestAgentChat(type, id);
        if (pathname !== '/personas') await navigate('/personas');
        return;
      }
      const isCard = type === 'character';
      if (await (isCard ? characterDb.characters : characterDb.lorebooks).where('id').equals(id).count() === 0) {
        onMissing();
        return;
      }
      if (showAgent) requestAgentChat(type, id);
      const alreadyOpen = (isCard ? currentCharacter : currentLorebook)?.id === id;
      if (!alreadyOpen) {
        await flushChatSessions();
        await queueSave(settleEditors);
        // The personas page closes any open item, so it has to go first.
        if (pathname === '/personas') await navigate('/');
        await (isCard ? openCharacter : openLorebook)(id);
      }
      if (pathname !== '/') await navigate('/');
    } catch (error) {
      console.error('Failed to open an item:', error);
      showEphemeralToast({ type: 'error', title: "Couldn't open it", message: 'Please try again.' });
    } finally {
      openingRef.current = false;
    }
  }, [currentCharacter, currentLorebook, navigate, openCharacter, openLorebook, pathname]);
}
