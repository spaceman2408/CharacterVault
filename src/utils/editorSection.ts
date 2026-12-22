import { CHARACTER_SECTIONS, type CharacterSection } from '../db/characterTypes';

const key = (characterId: string) => `cv.editor.section.${characterId}`;

/** The section the character editor reopens on when it is entered from chat. */
export function rememberEditorSection(characterId: string, section: CharacterSection): void {
  try {
    sessionStorage.setItem(key(characterId), section);
  } catch {
    // Storage may be disabled in this browser.
  }
}

export function recallEditorSection(characterId: string): CharacterSection | undefined {
  try {
    const saved = sessionStorage.getItem(key(characterId));
    return CHARACTER_SECTIONS.find((section) => section.id === saved)?.id;
  } catch {
    return undefined;
  }
}
