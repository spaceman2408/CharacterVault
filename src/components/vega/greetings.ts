import { AGENT_NAME } from '../../utils/agentName';

const MET_KEY = 'cv.vegaMet';

function hasMet(): boolean {
  try {
    return localStorage.getItem(MET_KEY) === '1';
  } catch {
    return true;
  }
}

export function markVegaMet(): void {
  try {
    localStorage.setItem(MET_KEY, '1');
  } catch { /* Storage may be disabled. */ }
}

/** `name`: the open item. `turn` picks the line, so he does not repeat himself. */
export function vegaGreeting({ name, woken, turn }: { name?: string; woken: boolean; turn: number }): string {
  if (!hasMet()) return `Hi, I'm ${AGENT_NAME}. Need some help?`;
  if (woken) return 'Hm? Oh, hi!';
  const lines = name
    ? [`Want a hand with ${name}?`, `What does ${name} need?`, `Hey! Working on ${name}?`]
    : ['What are we working on?', 'Got an idea?', 'Want to make something new?'];
  return lines[turn % lines.length];
}
