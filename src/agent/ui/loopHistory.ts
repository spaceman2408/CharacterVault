import type { ChatMessage } from '../../components/ai/types';
import type { SamplerSettings } from '../../db/characterTypes';
import { AIService } from '../../services/AIService';
import { stripFences } from '../core/stripFences';
import type { AgentMessage, NativeToolCall } from '../core/types';
import { formatToolEvent } from './formatToolEvent';
import {
  isCreatedItem,
  isDeleteRequest,
  REVIEW_NOTE_TOOL,
  RUN_INTERRUPTED_NOTE,
  RUN_INTERRUPTED_TOOL,
  TURN_LIMIT_NOTICE,
  visibleToolEvents,
} from './notices';
import { estimatePromptTokens, messageTokenText } from './promptUsage';
import type { AgentToolEvent } from './types';

export interface LoopHistoryOptions {
  /** Replay each earlier write as the tool call the model made, not a one-line summary. */
  keepEdits?: boolean;
  /** A run whose replay would take more than this many tokens is sent as summary notes instead. */
  maxKeptRunTokens?: number;
  /** Replayed calls carry a run's thinking only when this model wrote it; strict hosts reject the field. */
  modelId?: string;
}

/** Final reply for a replayed run that ended without speech, so a user turn never follows a tool result. */
export const KEPT_RUN_EMPTY_REPLY = 'Done.';

/** Share of the input budget one replayed run may take. Call arguments cannot be trimmed at send time. */
export const KEPT_RUN_BUDGET_SHARE = 0.25;

/** Tail of a run's thinking sent with its replayed calls. DeepSeek and Kimi need the field, not the whole text. */
export const KEPT_RUN_REASONING_CHARS = 2000;

export function keptEditsOptions(
  keepEdits: boolean,
  sampler: Pick<SamplerSettings, 'contextLength' | 'maxTokens'>,
  modelId?: string,
): LoopHistoryOptions {
  return {
    keepEdits,
    maxKeptRunTokens: Math.floor(AIService.inputTokenBudget(sampler) * KEPT_RUN_BUDGET_SHARE),
    modelId,
  };
}

/** Successful writes in the order they ran, without the add-then-revise merge the transcript shows. */
export function keptWriteEvents(
  events: AgentToolEvent[],
  lookupToolNames: ReadonlySet<string>,
): AgentToolEvent[] {
  return events.filter(
    (event) =>
      event.ok
      && !lookupToolNames.has(event.toolName)
      && event.toolName !== REVIEW_NOTE_TOOL
      && event.toolName !== RUN_INTERRUPTED_TOOL,
  );
}

/** 9 alphanumerics: the strictest tool call id format among OpenAI-compatible providers. */
function keptCallId(n: number): string {
  return `k${String(n).padStart(8, '0')}`;
}

function callArguments(call: NonNullable<AgentToolEvent['call']>): string {
  const args: Record<string, string> = { ...call.headers };
  if (call.body) args.content = call.body;
  return JSON.stringify(args);
}

function replayRun(
  writes: AgentToolEvent[],
  notes: string[],
  speech: string,
  reasoning: string,
  nextId: () => string,
): AgentMessage[] {
  const results = writes.map((event) => ({ toolName: event.toolName, message: event.message }));
  const last = results[results.length - 1];
  if (notes.length > 0) last.message = `${last.message}\n${notes.join('\n')}`;
  const reply: AgentMessage = { role: 'assistant', content: speech || KEPT_RUN_EMPTY_REPLY };

  const calls: NativeToolCall[] = writes.map((event) => ({
    id: nextId(),
    name: event.toolName,
    arguments: callArguments(event.call!),
  }));
  return [
    {
      role: 'assistant',
      content: '',
      tool_calls: calls,
      ...(reasoning ? { reasoning_content: reasoning.slice(-KEPT_RUN_REASONING_CHARS) } : {}),
    },
    ...calls.map((call, index): AgentMessage => ({
      role: 'tool',
      tool_call_id: call.id,
      content: results[index].message,
    })),
    reply,
  ];
}

/** How the run around `from` ended. It is noted on the run's last message, after any the user sent meanwhile. */
function runFate(history: ChatMessage[], from: number, toolEventsByMessageId: Record<string, AgentToolEvent[]>) {
  const end = history.findIndex((message, index) => index >= from && message.role === 'user' && !message.midRun);
  const events = history.slice(from, end < 0 ? undefined : end).flatMap(({ id }) => toolEventsByMessageId[id] ?? []);
  return {
    review: events.filter((event) => event.toolName === REVIEW_NOTE_TOOL).map((event) => event.message),
    interrupted: events.some((event) => event.toolName === RUN_INTERRUPTED_TOOL),
  };
}

/**
 * Prior chat as the model sees it. Each run becomes one assistant message
 * with `[App note: …]` lines naming what it changed, how review went, and
 * whether it hit the turn limit. With `keepEdits`, a run's writes are instead
 * replayed as the tool calls and results they were, with the notes on the
 * last result. Lookup bodies are never resent.
 */
export function toLoopHistory(
  history: ChatMessage[],
  toolEventsByMessageId: Record<string, AgentToolEvent[]>,
  lookupToolNames: ReadonlySet<string>,
  errorByMessageId: Record<string, string> = {},
  options: LoopHistoryOptions = {},
): AgentMessage[] {
  const messages: AgentMessage[] = [];
  let speech: string[] = [];
  let edits: string[] = [];
  let created: string[] = [];
  let deletes: string[] = [];
  let writes: AgentToolEvent[] = [];
  let reasoning: string[] = [];
  let { review, interrupted } = runFate(history, 0, toolEventsByMessageId);
  let hitTurnLimit = false;
  let callCount = 0;
  const nextId = () => keptCallId(++callCount);

  const reset = () => {
    speech = [];
    edits = [];
    created = [];
    deletes = [];
    writes = [];
    reasoning = [];
    hitTurnLimit = false;
  };

  /** With `goesOn`, the run continued after a message from the user. */
  const flushRun = (goesOn = false) => {
    const notes: string[] = [];
    const tellsFate = !goesOn || writes.length > 0;
    if (tellsFate && review.length > 0) notes.push(`[App note: review: ${review.join(' ')}]`);
    if (hitTurnLimit) notes.push(`[App note: ${TURN_LIMIT_NOTICE}]`);

    const canReplay =
      options.keepEdits && !interrupted && writes.length > 0 && writes.every((event) => event.call);
    if (canReplay) {
      const replay = replayRun(
        writes,
        notes,
        speech.join('\n\n'),
        reasoning.join('\n\n'),
        nextId,
      );
      if (options.maxKeptRunTokens == null || estimatePromptTokens(replay) <= options.maxKeptRunTokens) {
        messages.push(...replay);
        reset();
        return;
      }
    }

    const parts = [...speech];
    if (interrupted && tellsFate) parts.push(`[App note: ${RUN_INTERRUPTED_NOTE}]`);
    else if (edits.length > 0) parts.push(`[App note: edits this run: ${edits.join('; ')}]`);
    if (created.length > 0) parts.push(`[App note: already saved in the vault, whatever happened to the edits: ${created.join('; ')}]`);
    if (deletes.length > 0) parts.push(`[App note: the user may have confirmed or ignored these, check with find_items: ${deletes.join('; ')}]`);
    parts.push(...notes);
    if (parts.length > 0) messages.push({ role: 'assistant', content: parts.join('\n\n') });
    reset();
  };

  for (const [index, message] of history.entries()) {
    if (message.role === 'user') {
      flushRun(message.midRun);
      if (!message.midRun) ({ review, interrupted } = runFate(history, index + 1, toolEventsByMessageId));
      messages.push({ role: 'user', content: message.content });
      continue;
    }
    const text = stripFences(message.content).trim();
    if (text) speech.push(text);
    if (errorByMessageId[message.id] === TURN_LIMIT_NOTICE) hitTurnLimit = true;
    const events = toolEventsByMessageId[message.id] ?? [];
    for (const event of visibleToolEvents(events, lookupToolNames)) {
      if (event.ok) (isCreatedItem(event) ? created : isDeleteRequest(event) ? deletes : edits).push(formatToolEvent(event));
    }
    const turnWrites = keptWriteEvents(events, lookupToolNames);
    writes.push(...turnWrites);
    const thought = message.reasoning?.trim();
    if (turnWrites.length > 0 && thought && options.modelId && message.stats?.modelId === options.modelId) {
      reasoning.push(thought);
    }
  }
  flushRun();
  return messages;
}

/** Transcript rows the idle context meter counts. Replayed calls are counted as they will be sent. */
export function contextMeterHistory(
  history: ChatMessage[],
  toolEventsByMessageId: Record<string, AgentToolEvent[]>,
  lookupToolNames: ReadonlySet<string>,
  errorByMessageId: Record<string, string>,
  options: LoopHistoryOptions,
): Array<{ content: string }> {
  if (!options.keepEdits) return history;
  return toLoopHistory(history, toolEventsByMessageId, lookupToolNames, errorByMessageId, options).map(
    (message) => ({ content: messageTokenText(message) }),
  );
}
