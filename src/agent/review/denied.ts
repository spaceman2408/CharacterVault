import { isLookupEvent, outlivesRun } from '../ui/notices';
import type { AgentToolEvent } from '../ui/types';
import type { GroupDecisions, ReviewGroup } from './AgentReviewModal';
import type { AgentReviewChange } from './types';

function madeBy(event: AgentToolEvent, change: AgentReviewChange): boolean {
  const { target, call } = event;
  const headers = call?.headers ?? {};
  const part = target?.type === 'item' ? (headers.part ?? '').trim().toLowerCase() : '';
  switch (change.kind) {
    case 'persona':
      if (part) return part === change.id;
      if (change.id === 'avatar') return 'portrait_character_id' in headers;
      return change.id in headers;
    case 'field':
      return target?.type === 'field' ? target.id === change.fieldId : part === change.fieldId || part === change.label.toLowerCase();
    case 'greeting':
      return target?.type === 'greeting'
        ? target.index === change.index + 1
        : part === `greeting ${change.index + 1}` || (part === 'new greeting' && change.added);
    case 'greetings':
      return target?.type === 'greeting' || /^(new )?greeting\b/.test(part);
    case 'entry-added':
      if (part) return part === 'new entry' && (headers.name ?? '').trim() === change.title;
      return target?.type === 'entry' && target.id === change.entryId;
    case 'entry-updated':
    case 'entry-deleted':
      if (part) return part.replace(/^entry\s+/, '').replace(/^#/, '') === String(change.entryId) || part.replace(/^entry\s+/, '') === change.title.toLowerCase();
      return target?.type === 'entry' && target.id === change.entryId;
    case 'book-settings':
      return event.toolName === 'update_book_settings' || (part === 'description' || part === 'name');
  }
}

/** An edit of the reviewed run the user kept none of. An edit with no change of its own counts only when everything was denied. */
export function isDeniedEdit(
  event: AgentToolEvent,
  { key, changes }: ReviewGroup,
  decisions: GroupDecisions | null,
): boolean {
  if (!event.ok || isLookupEvent(event) || outlivesRun(event)) return false;
  if ((event.target?.type === 'item' ? event.target.id : 'own') !== key) return false;
  const own = changes.filter((change) => madeBy(event, change));
  const reviewed = own.length > 0 ? own : changes;
  return reviewed.length > 0 && reviewed.every((change) => !decisions?.[key]?.[change.id]?.approved);
}
