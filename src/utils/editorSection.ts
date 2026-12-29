import { CHARACTER_SECTIONS, type CharacterSection } from '../db/characterTypes';

const key = (characterId: string) => `cv.editor.section.${characterId}`;
const visitKey = (characterId: string) => `cv.editor.sectionVisit.${characterId}`;

/** Opens the editor on `section` next time without replacing the remembered one; omit it to go back to that. */
export function visitEditorSection(characterId: string, section?: CharacterSection): void {
  try {
    if (section) sessionStorage.setItem(visitKey(characterId), section);
    else sessionStorage.removeItem(visitKey(characterId));
  } catch {
    // Storage may be disabled in this browser.
  }
}

/** The section the character editor reopens on when it is entered from chat. A visit counts once the user leaves its section. */
export function rememberEditorSection(characterId: string, section: CharacterSection): void {
  try {
    if (sessionStorage.getItem(visitKey(characterId)) === section) return;
    sessionStorage.removeItem(visitKey(characterId));
    sessionStorage.setItem(key(characterId), section);
  } catch {
    // Storage may be disabled in this browser.
  }
}

export function recallEditorSection(characterId: string): CharacterSection | undefined {
  try {
    const saved = sessionStorage.getItem(visitKey(characterId)) ?? sessionStorage.getItem(key(characterId));
    return CHARACTER_SECTIONS.find((section) => section.id === saved)?.id;
  } catch {
    return undefined;
  }
}
