// @vitest-environment jsdom
import { act, cleanup, renderHook } from '@testing-library/react';
import { MemoryRouter, useLocation } from 'react-router-dom';
import { afterEach, expect, it, vi } from 'vitest';

const requestAgentChat = vi.hoisted(() => vi.fn());
vi.mock('../../src/agent', () => ({ findPersonaDraft: vi.fn(), requestAgentChat, takeAgentMessage: vi.fn() }));
vi.mock('../../src/context', () => ({ useCharacterContext: () => ({}), useLorebookContext: () => ({}) }));
vi.mock('../../src/services/chat/personaVault', () => ({ readPersonaEntry: async (id: string) => ({ id }) }));

import { useOpenVaultItem } from '../../src/hooks/useOpenVaultItem';

afterEach(cleanup);

it.each(['/', '/chat/card/1'])('opens a persona without leaving %s', async (path) => {
  const { result } = renderHook(() => ({ open: useOpenVaultItem(), location: useLocation() }), {
    wrapper: ({ children }) => <MemoryRouter initialEntries={[path]}>{children}</MemoryRouter>,
  });
  await act(() => result.current.open('persona', 'p', { onMissing: vi.fn() }));
  expect(requestAgentChat).toHaveBeenLastCalledWith('persona', 'p', undefined, false);
  expect(result.current.location.pathname).toBe(path);
  await act(() => result.current.open('persona', 'p', { showAgent: true, onMissing: vi.fn() }));
  expect(requestAgentChat).toHaveBeenLastCalledWith('persona', 'p', undefined, true);
});
