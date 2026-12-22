import React, { useRef } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useCharacterContext } from '../../context';
import type { CharacterSection } from '../../db/characterTypes';
import { rememberEditorSection } from '../../utils/editorSection';

interface EditCharacterLinkProps {
  characterId: string;
  /** Opens the editor here instead of where it was left. */
  section?: CharacterSection;
  className: string;
  title?: string;
  'aria-label'?: string;
  children: React.ReactNode;
}

/** Loads the character before leaving, because the main page shows the library until one is open. */
export function EditCharacterLink({ characterId, section, children, ...rest }: EditCharacterLinkProps): React.ReactElement {
  const { openCharacter } = useCharacterContext();
  const navigate = useNavigate();
  const openingRef = useRef(false);
  const state = { fromChat: characterId };

  const open = async (event: React.MouseEvent) => {
    if (section) rememberEditorSection(characterId, section);
    if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    if (openingRef.current) return;
    openingRef.current = true;
    try {
      await openCharacter(characterId);
      navigate('/', { state });
    } finally {
      openingRef.current = false;
    }
  };

  return (
    <Link to={`/?char=${encodeURIComponent(characterId)}`} state={state} onClick={(event) => void open(event)} {...rest}>
      {children}
    </Link>
  );
}
