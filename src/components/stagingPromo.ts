export const STAGING_PROMO_KEY = 'characterVaultStagingPromoDismissed';
const STAGING_HOST = 'staging.charactervault.app';

export function shouldShowStagingPromo(): boolean {
  try {
    if (window.location.hostname === STAGING_HOST) return false;
    return localStorage.getItem(STAGING_PROMO_KEY) !== 'true';
  } catch {
    return false;
  }
}
