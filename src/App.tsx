/**
 * @fileoverview Root component with routing and tutorial gate.
 * @module App
 */

import { useState, useCallback, useEffect } from 'react';
import { Routes, Route } from 'react-router-dom';
import { CharacterProvider, useCharacterContext, LorebookProvider, useLorebookContext } from './context';
import { CharacterWorkspace, LorebookWorkspace } from './components/workspace';
import { WelcomeTutorial } from './components/WelcomeTutorial';
import { CharacterSelectionView } from './components/vault';
import { StagingTesterNotes } from './components/StagingTesterNotes';
import { ImportPage } from './pages/ImportPage';
import { CompanionPage } from './pages/CompanionPage';
import { AICreationStudio } from './pages/ai-creation-studio/AICreationStudio';
import { ChatListPage } from './pages/chat/ChatListPage';
import { ChatPage } from './pages/chat/ChatPage';
import { blockStrayFileDrop } from './utils/strayFileDrop';
import { lorebookAttachmentService } from './services/LorebookAttachmentService';

function AppContent({ personas = false }: { personas?: boolean }): React.ReactNode {
  const { isCharacterOpen, openCharacter, closeCharacter } = useCharacterContext();
  const { isLorebookOpen, openLorebook, closeLorebook } = useLorebookContext();
  const [isReady, setIsReady] = useState(false);
  const [showTutorial, setShowTutorial] = useState(false);
  const [isInitialTutorial, setIsInitialTutorial] = useState(false);

  useEffect(() => {
    void lorebookAttachmentService.resumeInterruptedSyncs();
  }, []);

  useEffect(() => {
    const completed = WelcomeTutorial.isCompleted?.() ?? false;
    const shouldShow = !completed && !personas;
    requestAnimationFrame(() => {
      setShowTutorial(shouldShow);
      setIsInitialTutorial(shouldShow);
      setIsReady(true);
    });
  }, [personas]);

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

  const handleTutorialComplete = useCallback(() => {
    setShowTutorial(false);
  }, []);

  const handleReplayTutorial = useCallback(() => {
    WelcomeTutorial.reset?.();
    setIsInitialTutorial(false);
    setShowTutorial(true);
  }, []);

  if (!isReady) {
    return null;
  }

  return (
    <>
      {showTutorial && (
        <WelcomeTutorial
          onComplete={handleTutorialComplete}
          skipEntranceAnimation={isInitialTutorial}
        />
      )}
      {isLorebookOpen ? (
        <LorebookWorkspace />
      ) : isCharacterOpen ? (
        <CharacterWorkspace />
      ) : (
        <CharacterSelectionView onReplayTutorial={handleReplayTutorial} />
      )}
    </>
  );
}

function App(): React.ReactElement {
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
        <Routes>
          <Route path="/" element={<AppContent />} />
          <Route path="/personas" element={<AppContent personas />} />
          <Route path="/import" element={<ImportPage />} />
          <Route path="/companion" element={<CompanionPage />} />
          <Route path="/ai-create" element={<AICreationStudio />} />
          <Route path="/chat/:characterId" element={<ChatListPage />} />
          <Route path="/chat/:characterId/:chatId" element={<ChatPage />} />
        </Routes>
        <StagingTesterNotes />
      </LorebookProvider>
    </CharacterProvider>
  );
}

export default App;
