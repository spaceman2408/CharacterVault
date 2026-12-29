const INTRO_KEY = 'cv.companion.introHidden';

export function isCompanionIntroHidden() {
  try {
    return localStorage.getItem(INTRO_KEY) === 'true';
  } catch {
    return false;
  }
}

export function hideCompanionIntro(hide: boolean) {
  try {
    if (hide) localStorage.setItem(INTRO_KEY, 'true');
    else localStorage.removeItem(INTRO_KEY);
  } catch { /* Storage may be disabled. */ }
}
