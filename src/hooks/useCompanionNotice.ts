import { useState } from 'react';
import { shouldShowStagingPromo } from '../components/stagingPromo';
import { setCompanionOutdated, useCompanion, useCompanionOutdated } from '../services/companion/connection';

const DISMISS_KEY = 'cv.companion.cardDismissed';

function canIntroduce() {
  try {
    return localStorage.getItem(DISMISS_KEY) !== 'true' && !shouldShowStagingPromo();
  } catch {
    return false;
  }
}

export function useCompanionNotice(): { notice: 'introduce' | 'update' | null; dismiss: () => void } {
  const paired = useCompanion() !== null;
  const outdated = useCompanionOutdated();
  const [introduce, setIntroduce] = useState(canIntroduce);
  const notice = paired ? null : outdated ? 'update' : introduce ? 'introduce' : null;

  function dismiss() {
    if (notice === 'update') setCompanionOutdated(false);
    try {
      localStorage.setItem(DISMISS_KEY, 'true');
    } catch { /* Storage may be disabled. */ }
    setIntroduce(false);
  }

  return { notice, dismiss };
}
