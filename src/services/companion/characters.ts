import type { Character } from '../../db/characterTypes';
import { characterExportService } from '../CharacterExportService';
import { fastTransfers, getCompanion, type Connection } from './connection';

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

export async function exportToTavern(character: Character, notify: (message: string) => void) {
  const connection = getCompanion();
  if (!connection || connection.reconnecting) throw new Error('Connect SillyTavern first.');
  if (!fastTransfers(connection)) notify('Approve the import in SillyTavern.');
  return sendCharacter(connection, character);
}
