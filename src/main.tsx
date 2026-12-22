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
import { receiveTavernPersona } from './services/companion/personas';

receivePushes('card', receiveTavernCard);
receivePushes('persona', receiveTavernPersona);
void restoreCompanion();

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
