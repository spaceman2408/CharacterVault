import { useOutletContext } from 'react-router-dom';

export interface CharactersToggle {
  open: boolean;
  toggle: () => void;
}

/** The character panel, which ChatLayout keeps beside every chat page. */
export const useCharactersToggle = () => useOutletContext<CharactersToggle>();
