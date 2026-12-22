export type VaultSortMode = 'name' | 'recent' | 'created';
export type CardExportFormat = 'png' | 'json' | 'sillytavern';
export type VaultTab = 'characters' | 'lorebooks';

export const VAULT_TAB_KEY = 'characterVaultActiveTab';
export const VAULT_SORT_STORAGE_KEY = 'characterVaultSort';
export const VAULT_LOREBOOK_SORT_STORAGE_KEY = 'characterVaultLorebookSort';

export interface ConfirmTarget {
  id: string;
  name: string;
}
