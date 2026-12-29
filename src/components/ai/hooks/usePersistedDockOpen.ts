import { useCallback, useEffect, useState } from 'react';
import { onBrowserSettingsRestored } from '../../../utils/browserSettings';

function readStoredOpen(storageKey: string): boolean {
  try {
    return localStorage.getItem(storageKey) !== 'false';
  } catch {
    return true;
  }
}

/**
 * Desktop side dock visibility, remembered in localStorage. On mobile the dock is an
 * overlay: it starts closed and its state is not saved.
 */
export function usePersistedDockOpen(
  storageKey: string,
  isMobile: boolean
): [boolean, (open: boolean) => void] {
  const [isOpen, setIsOpen] = useState(() => !isMobile && readStoredOpen(storageKey));
  const [lastIsMobile, setLastIsMobile] = useState(isMobile);

  if (lastIsMobile !== isMobile) {
    setLastIsMobile(isMobile);
    setIsOpen(!isMobile && readStoredOpen(storageKey));
  }

  useEffect(
    () => onBrowserSettingsRestored(() => { if (!isMobile) setIsOpen(readStoredOpen(storageKey)); }),
    [isMobile, storageKey]
  );

  const setOpen = useCallback(
    (open: boolean) => {
      setIsOpen(open);
      if (isMobile) return;
      try {
        localStorage.setItem(storageKey, String(open));
      } catch {
        // Storage can be unavailable (private mode); the dock still toggles.
      }
    },
    [isMobile, storageKey]
  );

  return [isOpen, setOpen];
}
