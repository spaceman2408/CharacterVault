import type { PersonaEntry } from '../../db/characterTypes';
import type { PersonaReview } from '../hosts/persona/createHost';
import type { PersonaChange, ReviewDecisions } from './types';

const labels = { name: 'Name', title: 'Title', description: 'Description', avatar: 'Portrait' };

export function personaChanges({ original, proposed }: PersonaReview, latest: PersonaEntry): PersonaChange[] {
  const changes: PersonaChange[] = [];
  for (const id of Object.keys(labels) as PersonaChange['id'][]) {
    const before = latest[id] ?? '';
    const after = proposed[id] ?? '';
    if ((original[id] ?? '') === after) continue;
    changes.push({ id, kind: 'persona', label: labels[id], before, after, conflict: before !== (original[id] ?? '') && before !== after });
  }
  return changes;
}

export function applyPersonaReview(latest: PersonaEntry, changes: PersonaChange[], decisions: ReviewDecisions) {
  const next = { ...latest };
  for (const { id, after, before } of changes) {
    const decision = decisions[id];
    if (decision?.approved && (latest[id] ?? '') === before) {
      next[id] = id === 'avatar' ? after : decision.edited ?? after;
    }
  }
  return next;
}
