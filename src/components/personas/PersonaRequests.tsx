import { usePersonaVault } from '../../hooks/usePersonaVault';

/** Opens a requested persona in a dialog over the current page, so closing it returns you there. */
export function PersonaRequests(): React.ReactNode {
  return usePersonaVault(false, true).dialogs;
}
