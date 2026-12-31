import React, { useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import { Outlet, useLocation, useNavigate, useParams } from 'react-router-dom';
import { characterDb } from '../../db/CharacterDatabase';
import { chatService } from '../../services/chat';
import { onBrowserSettingsRestored } from '../../utils/browserSettings';
import { showEphemeralToast } from '../../utils/ephemeralToast';
import { ChatCharactersPanel } from './ChatCharactersPanel';
import { loadCharactersOpen, saveCharactersOpen } from './charactersPanelPreference';
import type { CharactersToggle } from './useCharactersToggle';

/** Wide enough for this panel, the chat and one of the chat's own side panels. */
const DOCKED_QUERY = '(min-width: 1280px)';

function subscribe(onChange: () => void) {
  const query = window.matchMedia(DOCKED_QUERY);
  query.addEventListener('change', onChange);
  return () => query.removeEventListener('change', onChange);
}

/** Keeps the character panel in place while the chat beside it changes. */
export function ChatLayout(): React.ReactElement {
  const { characterId } = useParams<{ characterId: string }>();
  const { pathname } = useLocation();
  const navigate = useNavigate();
  const docked = useSyncExternalStore(subscribe, () => window.matchMedia(DOCKED_QUERY).matches);
  const [dockOpen, setDockOpen] = useState(loadCharactersOpen);
  const [drawerOpen, setDrawerOpen] = useState(false);
  useEffect(() => onBrowserSettingsRestored(() => setDockOpen(loadCharactersOpen())), []);
  const openingRef = useRef(false);

  const open = docked ? dockOpen : drawerOpen;
  const outlet = useMemo<CharactersToggle>(() => ({
    open,
    toggle: () => {
      if (!docked) {
        setDrawerOpen(!open);
        return;
      }
      setDockOpen(!open);
      saveCharactersOpen(!open);
    },
  }), [open, docked]);

  const closeDock = docked && dockOpen ? outlet.toggle : undefined;
  useEffect(() => {
    if (!closeDock) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== 'Escape' || event.isComposing) return;
      // Looked up first, since a dialog closing on this press would be gone by the time it is over.
      if (document.querySelector('dialog[open], [aria-modal="true"]')) return;
      // Anything else that uses Esc marks it as used, so the panel closes only when nothing did.
      setTimeout(() => {
        if (!event.defaultPrevented) closeDock();
      });
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [closeDock]);

  const pick = async (id: string) => {
    if (openingRef.current) return;
    openingRef.current = true;
    try {
      let chatId = await chatService.lastChatId(id);
      if (!chatId) {
        const character = await characterDb.getCharacter(id);
        if (!character) throw new Error('This character no longer exists.');
        chatId = (await chatService.createChat(character)).id;
      }
      setDrawerOpen(false);
      const path = `/chat/${id}/${chatId}`;
      if (path !== pathname) navigate(path);
    } catch (error) {
      console.error('[ChatLayout] Failed to open chat', error);
      showEphemeralToast({ type: 'error', title: "Couldn't open the chat." });
    } finally {
      openingRef.current = false;
    }
  };

  return (
    <div className="flex h-dvh overflow-hidden bg-bg">
      {open && (
        <ChatCharactersPanel
          key={docked ? 'docked' : 'drawer'}
          currentId={characterId}
          docked={docked}
          onPick={(id) => void pick(id)}
          onClose={outlet.toggle}
        />
      )}
      <div className="min-w-0 flex-1">
        <Outlet context={outlet} />
      </div>
    </div>
  );
}
