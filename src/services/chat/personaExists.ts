import { characterDb } from '../../db';
import { normalizeChatSettings } from './chatPresets';

/** Personas being created in this tab. Any other persona missing from the vault was deleted. */
const uncreated = new Set<string>();

export function setPersonaUncreated(id: string, isUncreated: boolean): void {
  if (isUncreated) uncreated.add(id);
  else uncreated.delete(id);
}

/** Inside a transaction, it must include `characterDb.settings`. */
export async function personaExists(id: string): Promise<boolean> {
  if (uncreated.has(id)) return true;
  const settings = await characterDb.settings.get('app-settings');
  return normalizeChatSettings(settings?.chat).personaLibrary.items.some((item) => item.id === id);
}
