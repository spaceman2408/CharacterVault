import type { Character } from '../../db/characterTypes';
import { characterExportService } from '../CharacterExportService';
import { characterImportService } from '../CharacterImportService';
import { showEphemeralToast } from '../../utils/ephemeralToast';
import { fastTransfers, getCompanion, type Connection } from './connection';

export const CHARACTERS_CHANGED = 'cv:characters-changed';

export async function importTavernCard(payload: unknown) {
  if (!payload || typeof payload !== 'object' || (payload as { source?: unknown }).source !== 'st') {
    throw new Error('Expected a SillyTavern character.');
  }
  const result = await characterImportService.importFromClipboardData(payload);
  if (!result.success || !result.character) throw new Error(result.error || 'Import failed.');
  window.dispatchEvent(new Event(CHARACTERS_CHANGED));
  return result.character;
}

export async function receiveTavernCard(payload: unknown) {
  const character = await importTavernCard(payload);
  showEphemeralToast({ type: 'success', title: `Added ${character.name} from SillyTavern` });
  return { name: character.name };
}

export async function sendCharacter(connection: Connection, character: Character): Promise<string> {
  const result = await (character.imageData
    ? characterExportService.exportAsPNG(character)
    : characterExportService.exportAsJSON(character));
  if (!result.success || !result.blob || !result.filename) throw new Error(result.error || 'Export failed.');
  const file = new File([result.blob], result.filename, { type: result.blob.type });
  const filename = await connection.request('character.add', file);
  if (typeof filename !== 'string' || !filename) throw new Error('Check SillyTavern to verify the import.');
  return filename;
}

/** SillyTavern asks about new tags in a second prompt, even when fast transfers skip the first one. */
export function sendingNotice(connection: Connection, character: Character): string | undefined {
  const tags = character.data.spec.tags?.some(tag => tag.trim());
  if (fastTransfers(connection)) return tags ? 'SillyTavern may ask about tags.' : undefined;
  return tags ? 'Approve the import in SillyTavern. It may also ask about tags.' : 'Approve the import in SillyTavern.';
}

export async function exportToTavern(character: Character, notify: (message: string) => void) {
  const connection = getCompanion();
  if (!connection || connection.reconnecting) throw new Error('Connect SillyTavern first.');
  const notice = sendingNotice(connection, character);
  if (notice) notify(notice);
  return sendCharacter(connection, character);
}
