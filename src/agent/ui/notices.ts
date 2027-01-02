import { CREATE_ITEM_TOOL, DELETE_ITEM_TOOL, VAULT_LOOKUP_TOOLS } from '../hosts/vault/schemas';
import { DEFAULT_MAX_TURNS } from '../core/runLoop';
import type { ActionResult, ParsedAction } from '../core/types';
import { lastUserMessageIndex } from '../../components/ai/utils';
import { stripFences } from '../core/stripFences';
import { formatToolEvent, isNoChangeWrite } from './formatToolEvent';
import { parseToolTarget } from './toolTarget';
import type { AgentToolEvent } from './types';
import { AGENT_NAME } from '../../utils/agentName';

export const TURN_LIMIT_NOTICE = `Stopped at the ${DEFAULT_MAX_TURNS}-turn limit for one run.`;
export const WORKING_ELSEWHERE_HINT = 'Working in another tab';
export const CHANGED_ELSEWHERE_HINT = `${AGENT_NAME} is changing this from another chat`;

export function agentNewChatWarning(isProcessing: boolean): string | undefined {
  return isProcessing
    ? `${AGENT_NAME} is still working. It will stop, and its changes will not be saved.`
    : undefined;
}

export const CONTINUE_MESSAGE = 'Continue where you left off.';

export const LOREBOOK_LOOKUP_TOOLS = new Set([
  'list_entries',
  'read_entry',
  'search',
  'audit_book',
  'read_recursion',
  'test_keys',
  'suggest_names',
  'suggest_places',
  'read_skill',
  ...VAULT_LOOKUP_TOOLS,
]);
export const LOREBOOK_WRITE_TOOLS = new Set([
  'add_entry',
  'update_entry',
  'replace_in_entry',
  'delete_entry',
  'replace_across',
  'update_book_settings',
]);

/** Stored on a run's last message after review; sent to the model, never shown. */
export const REVIEW_NOTE_TOOL = 'review_outcome';

/** Stored on a run's last message when the page was left or refreshed before its writes were saved. */
export const RUN_INTERRUPTED_TOOL = 'run_interrupted';
export const RUN_INTERRUPTED_NOTE =
  'this run was interrupted by leaving or refreshing the page; none of its edits were saved.';

/** New items are saved as they are made, so a stop, a lost run or a discarded review never undoes them. */
export function isCreatedItem(event: AgentToolEvent): boolean {
  return event.ok && event.toolName === CREATE_ITEM_TOOL;
}

/** A question to the user, not an edit. Only the button on its row deletes anything. */
export function isDeleteRequest(event: AgentToolEvent): boolean {
  return event.ok && event.toolName === DELETE_ITEM_TOOL;
}

/** Rows that stay true when the run's edits are lost or discarded. */
export function outlivesRun(event: AgentToolEvent): boolean {
  return isCreatedItem(event) || isDeleteRequest(event);
}

export function interruptedRunNotice(wrote: boolean, reviewWaiting: boolean, created = false): string {
  if (!wrote && created) return 'Interrupted before it finished.';
  if (!wrote) return 'Interrupted before it finished. Nothing was changed.';
  return reviewWaiting
    ? 'Interrupted by leaving or refreshing the page before review. These edits were not saved.'
    : 'Interrupted before it finished. These edits were not saved.';
}

export const CHARACTER_LOOKUP_TOOLS = new Set([
  'list_fields',
  'read_field',
  'list_greetings',
  'read_greeting',
  'list_entries',
  'read_entry',
  'search',
  'audit_card',
  'read_recursion',
  'test_keys',
  'suggest_names',
  'suggest_places',
  'read_skill',
  ...VAULT_LOOKUP_TOOLS,
]);

/** The first six no longer exist. Saved chats still show them. */
export const PERSONA_LOOKUP_TOOLS = new Set([
  'list_personas',
  'search_personas',
  'read_persona',
  'search_characters',
  'read_character',
  'read_lorebook',
  'suggest_names',
  'read_skill',
  ...VAULT_LOOKUP_TOOLS,
]);

function writeEntryId(
  event: AgentToolEvent,
  writeTools: ReadonlySet<string>,
): string | null {
  if (!event.ok || !writeTools.has(event.toolName)) return null;
  const match = /^ok #(\d+)\s/.exec(event.message);
  return match?.[1] ?? null;
}

/** Successful lookups (reads, searches, checks) as opposed to writes, in either Agent. */
export function isLookupEvent(event: AgentToolEvent): boolean {
  return event.ok && (PERSONA_LOOKUP_TOOLS.has(event.toolName) || CHARACTER_LOOKUP_TOOLS.has(event.toolName) || LOREBOOK_LOOKUP_TOOLS.has(event.toolName));
}

/** Writes and failed calls of a turn, with an entry's later writes folded into its first row. */
export function visibleToolEvents(
  events: AgentToolEvent[],
  lookupTools: ReadonlySet<string> = LOREBOOK_LOOKUP_TOOLS,
  writeTools: ReadonlySet<string> = LOREBOOK_WRITE_TOOLS,
): AgentToolEvent[] {
  return toolRows(events, lookupTools, writeTools, false);
}

/** The rows a turn shows in chat: its writes and failed calls plus the lookups it made, in order. */
export function shownToolEvents(
  events: AgentToolEvent[],
  lookupTools: ReadonlySet<string> = LOREBOOK_LOOKUP_TOOLS,
  writeTools: ReadonlySet<string> = LOREBOOK_WRITE_TOOLS,
): AgentToolEvent[] {
  return toolRows(events, lookupTools, writeTools, true);
}

function toolRows(
  events: AgentToolEvent[],
  lookupTools: ReadonlySet<string>,
  writeTools: ReadonlySet<string>,
  withLookups: boolean,
): AgentToolEvent[] {
  const visible: AgentToolEvent[] = [];
  const addIndexById = new Map<string, number>();

  for (const event of events) {
    if (event.ok && lookupTools.has(event.toolName)) {
      if (withLookups) visible.push(event);
      continue;
    }
    if (event.toolName === REVIEW_NOTE_TOOL || event.toolName === RUN_INTERRUPTED_TOOL) continue;

    const id = writeEntryId(event, writeTools);
    if (id && addIndexById.has(id)) {
      visible[addIndexById.get(id)!] = event;
      continue;
    }
    if (id) addIndexById.set(id, visible.length);
    visible.push(event);
  }

  return visible;
}

export interface ToolRow {
  event: AgentToolEvent;
  count: number;
}

/** Identical rows (same tool, text, outcome, and link) shown once with a count, in order of first appearance. */
export function foldToolRows(events: AgentToolEvent[]): ToolRow[] {
  const rows: ToolRow[] = [];
  const byKey = new Map<string, ToolRow>();
  for (const event of events) {
    const key = JSON.stringify([event.toolName, event.ok, formatToolEvent(event), event.target ?? null, event.denied ?? false]);
    const row = byKey.get(key);
    if (row) {
      row.count += 1;
      continue;
    }
    const next = { event, count: 1 };
    byKey.set(key, next);
    rows.push(next);
  }
  return rows;
}

export interface TurnBlock {
  /** Every turn in the block, in order; the first one renders it. */
  ids: string[];
  /** History index of the block's last turn. */
  lastIndex: number;
}

/**
 * Back-to-back agent turns that only ran tools (no speech, no shown thinking) render as one block on
 * their first turn. A turn with a notice closes its block. Turns folded into an earlier one map to null;
 * turns on their own have no entry.
 */
export function silentTurnBlocks(
  history: { id: string; role: string; content: string; reasoning?: string }[],
  toolEventsByMessageId: Record<string, AgentToolEvent[]>,
  errorByMessageId: Record<string, string>,
  showReasoning: boolean,
): Map<string, TurnBlock | null> {
  const blocks = new Map<string, TurnBlock | null>();
  let start = -1;
  const close = (end: number) => {
    if (start >= 0 && end > start) {
      const ids = history.slice(start, end + 1).map((message) => message.id);
      blocks.set(ids[0], { ids, lastIndex: end });
      for (const id of ids.slice(1)) blocks.set(id, null);
    }
    start = -1;
  };
  history.forEach((message, index) => {
    const silent =
      message.role === 'assistant' &&
      !stripFences(message.content).trim() &&
      !(showReasoning && message.reasoning?.trim());
    if (!silent) {
      close(index - 1);
      return;
    }
    if (start < 0) start = index;
    const events = toolEventsByMessageId[message.id] ?? [];
    if (messageNotices(errorByMessageId[message.id], events).length > 0) close(index);
  });
  close(history.length - 1);
  return blocks;
}

export function messageNotices(runError: string | undefined, events: AgentToolEvent[] = []): string[] {
  const notices = runError ? [runError] : [];
  for (const event of events) {
    if (event.toolName === RUN_INTERRUPTED_TOOL) notices.push(event.message);
  }
  return notices;
}

/** Messages of runs whose writes never landed, so their write rows must not read as applied. */
export function interruptedRunMessageIds(
  history: { id: string; role: string; midRun?: boolean }[],
  toolEventsByMessageId: Record<string, AgentToolEvent[]>,
): Set<string> {
  const ids = new Set<string>();
  let run: string[] = [];
  let interrupted = false;
  const endRun = () => {
    if (interrupted) for (const id of run) ids.add(id);
    run = [];
    interrupted = false;
  };
  for (const message of history) {
    if (message.role === 'user') {
      if (!message.midRun) endRun();
      continue;
    }
    run.push(message.id);
    const events = toolEventsByMessageId[message.id] ?? [];
    if (events.some((event) => event.toolName === RUN_INTERRUPTED_TOOL)) interrupted = true;
  }
  endRun();
  return ids;
}

export function shouldRenderAgentMessage(
  role: string,
  speech: string,
  visible: AgentToolEvent[],
  notices: string[],
  reasoning = '',
): boolean {
  if (role !== 'assistant') return true;
  return (
    speech.trim().length > 0 ||
    reasoning.trim().length > 0 ||
    visible.length > 0 ||
    notices.length > 0
  );
}

export function compactToolResultMessage(
  toolName: string,
  message: string,
  lookupTools: ReadonlySet<string> = LOREBOOK_LOOKUP_TOOLS,
): string {
  if (!lookupTools.has(toolName)) return message;
  const line = message.split('\n', 1)[0]?.trim();
  return line || toolName;
}

/** Transcript row for one tool result. Successful writes keep their arguments; lookups keep a header only. */
export function toAgentToolEvent(
  result: ActionResult,
  action: ParsedAction | undefined,
  lookupTools: ReadonlySet<string>,
): AgentToolEvent {
  const event: AgentToolEvent = {
    toolName: result.toolName,
    ok: result.ok,
    message: compactToolResultMessage(result.toolName, result.message, lookupTools),
    target: parseToolTarget(result.toolName, result.ok, result.message),
  };
  if (result.ok && action && !lookupTools.has(result.toolName)) {
    event.call = { headers: { ...action.headers }, body: action.body };
  }
  return event;
}

/** Edits and new items of the last run that are in the vault, whatever happens to its messages. */
export function lastRunKeptEdits(
  history: { id: string; role: string; midRun?: boolean }[],
  toolEventsByMessageId: Record<string, AgentToolEvent[]>,
): boolean {
  const lost = interruptedRunMessageIds(history, toolEventsByMessageId);
  return history.slice(lastUserMessageIndex(history) + 1).some(({ id }) => (toolEventsByMessageId[id] ?? []).some((event) => (
    isCreatedItem(event)
    || (event.ok && !event.denied && !lost.has(id) && !isLookupEvent(event) && !isNoChangeWrite(event)
      && !isDeleteRequest(event) && event.toolName !== REVIEW_NOTE_TOOL && event.toolName !== RUN_INTERRUPTED_TOOL)
  )));
}

export function writeRecapLine(events: AgentToolEvent[], lost = false): string | null {
  const edits = events.filter((event) => event.ok && !isNoChangeWrite(event) && !outlivesRun(event));
  if (edits.length === 0) return null;
  const n = lost ? 0 : edits.filter((event) => !event.denied).length;
  if (n === 0) return 'Not saved';
  return n === 1 ? '1 edit' : `${n} edits`;
}
