// @vitest-environment jsdom
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';

const library = { version: 1, activeId: 'p', items: [{ id: 'p', name: 'Sam', description: '' }] };
vi.mock('dexie-react-hooks', () => ({ useLiveQuery: () => ({ library, visible: false }) }));
vi.mock('../../../src/hooks/usePersonaThumbnails', () => ({ usePersonaThumbnails: () => new Map() }));
vi.mock('../../../src/services/companion/connection', () => ({ useCompanion: () => null }));
vi.mock('../../../src/services/chat/personaVault', () => ({ readPersonaEntry: async () => library.items[0], readPersonaVault: vi.fn() }));
vi.mock('../../../src/components/companion/PersonaTransfers', () => ({ PersonaTransfers: () => null }));
vi.mock('../../../src/components/personas/PersonaEditor', () => ({
  PersonaEditor: ({ showAgent }: { showAgent?: boolean }) => <p>{showAgent ? 'chat' : 'fields'}</p>,
}));

import { requestAgentChat } from '../../../src/agent';
import { PersonaRequests } from '../../../src/components/personas/PersonaRequests';

const width = window.innerWidth;
afterEach(() => {
  cleanup();
  window.innerWidth = width;
});

it.each([
  { innerWidth: 375, chatFirst: false, shows: 'fields' },
  { innerWidth: 375, chatFirst: true, shows: 'chat' },
  { innerWidth: 1280, chatFirst: false, shows: 'chat' },
])('shows the $shows at $innerWidth wide when chatFirst is $chatFirst', async ({ innerWidth, chatFirst, shows }) => {
  window.innerWidth = innerWidth;
  requestAgentChat('persona', 'p', undefined, chatFirst);
  render(<PersonaRequests />);
  expect(await screen.findByText(shows)).toBeTruthy();
});
