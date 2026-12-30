/**
 * @fileoverview Root component with routing.
 * @module App
 */

import { Suspense, useEffect } from 'react';
import { Routes, Route, useLocation } from 'react-router-dom';
import { CharacterProvider, useCharacterContext, LorebookProvider, useLorebookContext } from './context';
import { CharacterWorkspace, LorebookWorkspace } from './components/workspace';
import { CharacterSelectionView } from './components/vault';
import { AgentDock } from './components/AgentDock';
import { PersonaRequests } from './components/personas/PersonaRequests';
import { StagingTesterNotes } from './components/StagingTesterNotes';
import { ImportPage } from './pages/ImportPage';
import { CompanionPage } from './pages/CompanionPage';
import { AICreationStudio } from './pages/ai-creation-studio/AICreationStudio';
import { ChatLayout } from './pages/chat/ChatLayout';
import { ChatListPage } from './pages/chat/ChatListPage';
import { ChatPage } from './pages/chat/ChatPage';
import { blockStrayFileDrop } from './utils/strayFileDrop';
import { lorebookAttachmentService } from './services/LorebookAttachmentService';

function AppContent({ personas = false }: { personas?: boolean }): React.ReactNode {
  const { isCharacterOpen, openCharacter, closeCharacter } = useCharacterContext();
  const { isLorebookOpen, openLorebook, closeLorebook } = useLorebookContext();

  useEffect(() => {
    void lorebookAttachmentService.resumeInterruptedSyncs();
  }, []);

  useEffect(() => {
    if (personas) {
      if (isCharacterOpen) closeCharacter();
      if (isLorebookOpen) closeLorebook();
      return;
    }
    const hash = window.location.hash;
    const queryIndex = hash.indexOf('?');
    if (queryIndex === -1) return;

    const queryString = hash.slice(queryIndex + 1);
    const params = new URLSearchParams(queryString);
    const charId = params.get('char');
    const lorebookId = params.get('lorebook');
    if (charId) {
      closeLorebook();
      void openCharacter(charId);
      const newHash = hash.slice(0, queryIndex);
      window.history.replaceState({}, document.title, window.location.pathname + newHash);
    } else if (lorebookId) {
      closeCharacter();
      void openLorebook(lorebookId);
      const newHash = hash.slice(0, queryIndex);
      window.history.replaceState({}, document.title, window.location.pathname + newHash);
    }
  }, [personas, isCharacterOpen, isLorebookOpen, openCharacter, openLorebook, closeCharacter, closeLorebook]);

  if (isLorebookOpen) return <LorebookWorkspace />;
  if (isCharacterOpen) return <CharacterWorkspace />;
  return <CharacterSelectionView />;
}

function App(): React.ReactElement {
  const { pathname } = useLocation();

  useEffect(() => {
    window.addEventListener('dragover', blockStrayFileDrop);
    window.addEventListener('drop', blockStrayFileDrop);
    return () => {
      window.removeEventListener('dragover', blockStrayFileDrop);
      window.removeEventListener('drop', blockStrayFileDrop);
    };
  }, []);

  return (
    <CharacterProvider>
      <LorebookProvider>
        {/* Out here, not in ChatPage, so the page you leave stays up until a chat has loaded. */}
        <Suspense fallback={null}>
          <Routes>
            <Route path="/" element={<AppContent />} />
            <Route path="/personas" element={<AppContent personas />} />
            <Route path="/import" element={<ImportPage />} />
            <Route path="/companion" element={<CompanionPage />} />
            <Route path="/ai-create" element={<AICreationStudio />} />
            <Route path="/chat/:characterId" element={<ChatLayout />}>
              <Route index element={<ChatListPage />} />
              <Route path=":chatId" element={<ChatPage />} />
            </Route>
          </Routes>
        </Suspense>
        <AgentDock />
        {/* Keyed so the browser's Back button closes the dialog too. */}
        <PersonaRequests key={pathname} />
        <StagingTesterNotes />
      </LorebookProvider>
    </CharacterProvider>
  );
}

export default App;
