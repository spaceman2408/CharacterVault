/**
 * @fileoverview Application entry point.
 * @module main
 */

import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { HashRouter } from 'react-router-dom';
import './index.css';
import App from './App';
import { receivePushes, restoreCompanion } from './services/companion/connection';
import { receiveTavernCard } from './services/companion/characters';
import { receiveTavernLorebook } from './services/companion/lorebooks';
import { receiveTavernPersona } from './services/companion/personas';
import { watchKeyboardGap } from './utils/keyboardGap';

receivePushes('card', receiveTavernCard);
receivePushes('persona', receiveTavernPersona);
receivePushes('lorebook', receiveTavernLorebook);
void restoreCompanion();
watchKeyboardGap();

const rootElement = document.getElementById('root');

if (!rootElement) {
  throw new Error('Root element not found');
}

createRoot(rootElement).render(
  <StrictMode>
    <HashRouter>
      <App />
    </HashRouter>
  </StrictMode>,
);
