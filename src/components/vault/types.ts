export type VaultSortMode = 'name' | 'recent' | 'created';
export type CardExportFormat = 'png' | 'json' | 'sillytavern';
export type VaultTab = 'characters' | 'lorebooks';

export const VAULT_TAB_KEY = 'characterVaultActiveTab';
export const VAULT_SORT_STORAGE_KEY = 'characterVaultSort';
export const VAULT_LOREBOOK_SORT_STORAGE_KEY = 'characterVaultLorebookSort';
export const VAULT_PERSONA_SORT_STORAGE_KEY = 'characterVaultPersonaSort';
export const VAULT_PERSONA_VIEW_STORAGE_KEY = 'characterVaultPersonaView';

export interface ConfirmTarget {
  id: string;
  name: string;
}
