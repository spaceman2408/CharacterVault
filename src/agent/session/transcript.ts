import type { ChatMessage } from '../../components/ai/types';
import { generateMessageId, lastRunStartIndex, lastUserMessageIndex } from '../../components/ai/utils';
import { reviewStore } from '../../services/agentReviewStore';
import {
  allocateSeq,
  chatMessageToStored,
  ingestStoredPage,
  pruneSeqById,
  storedToAgentThread,
} from '../../services/chatHistoryMap';
import {
  CHAT_UI_HARD_WINDOW,
  CHAT_UI_MAX_WINDOW,
  chatHistoryService,
  type ChatThreadRef,
} from '../../services/ChatHistoryService';
import {
  interruptedRunNotice,
  outlivesRun,
  REVIEW_NOTE_TOOL,
  RUN_INTERRUPTED_TOOL,
  visibleToolEvents,
} from '../ui/notices';
import { workingInAnotherTab } from './runLock';
import { clearRunMarker, readRunMarker, writeRunMarker } from '../ui/runMarker';
import { renumberEntryEvents } from '../ui/toolTarget';
import type { AgentToolEvent } from '../ui/types';

type ToolEvents = Record<string, AgentToolEvent[]>;
type MessageErrors = Record<string, string>;

export interface TranscriptView {
  history: ChatMessage[];
  toolEvents: ToolEvents;
  errors: MessageErrors;
  error: string | null;
  hydrating: boolean;
  hasOlder: boolean;
}

export function emptyTranscript(hydrating = false): TranscriptView {
  return { history: [], toolEvents: {}, errors: {}, error: null, hydrating, hasOlder: false };
}

function pickIds<T>(record: Record<string, T>, keep: ReadonlySet<string>): Record<string, T> {
  return Object.fromEntries(Object.entries(record).filter(([id]) => keep.has(id)));
}

/** RAM window only; older rows stay in IndexedDB. */
export function clipAgentHistoryWindow(
  history: ChatMessage[],
  toolEventsByMessageId: ToolEvents,
  errorByMessageId: MessageErrors,
  max = CHAT_UI_MAX_WINDOW,
): {
  history: ChatMessage[];
  toolEventsByMessageId: ToolEvents;
  errorByMessageId: MessageErrors;
  clipped: boolean;
} {
  if (history.length <= max) {
    return { history, toolEventsByMessageId, errorByMessageId, clipped: false };
  }
  const nextHistory = history.slice(history.length - max);
  const keepIds = new Set(nextHistory.map((message) => message.id));
  return {
    history: nextHistory,
    toolEventsByMessageId: pickIds(toolEventsByMessageId, keepIds),
    errorByMessageId: pickIds(errorByMessageId, keepIds),
    clipped: true,
  };
}

/** One agent chat: what is on screen, and the saved rows behind it. */
export class AgentTranscript {
  view: TranscriptView;
  thread: ChatThreadRef | null = null;
  private ready = false;
  private generation = 0;
  private seqById = new Map<string, number>();
  private readonly maxSeq = { current: 0 };
  private loadingOlder = false;
  private refill: Promise<void> | null = null;
  private readonly onChange: (view: TranscriptView) => void;

  constructor(initial: TranscriptView, onChange: (view: TranscriptView) => void) {
    this.view = initial;
    this.onChange = onChange;
  }

  private set(patch: Partial<TranscriptView>) {
    this.view = { ...this.view, ...patch };
    this.onChange(this.view);
  }

  get canSend(): boolean {
    return this.ready && !this.view.hydrating;
  }

  setError(error: string | null) {
    this.set({ error });
  }

  replaceHistory(history: ChatMessage[]) {
    this.set({ history });
  }

  /** Empties the chat and closes it for saving until `load` or `clear`. */
  release() {
    this.seqById = new Map();
    this.maxSeq.current = 0;
    this.generation += 1;
    this.ready = false;
    this.set(emptyTranscript());
  }

  clear() {
    this.release();
    this.ready = true;
    if (!this.thread) return;
    clearRunMarker(this.thread);
    if (this.thread.ownerId) void chatHistoryService.clear(this.thread);
  }

  async load(thread: ChatThreadRef, lookupToolNames: ReadonlySet<string>): Promise<void> {
    const { error } = this.view;
    this.release();
    this.thread = thread;
    this.set({ error, hydrating: Boolean(thread.ownerId) });
    if (!thread.ownerId) {
      this.ready = true;
      return;
    }
    const generation = this.generation;
    const stale = () => generation !== this.generation;
    try {
      const page = await chatHistoryService.loadTail(thread);
      if (stale()) return;
      const mapped = storedToAgentThread(page.messages);
      this.maxSeq.current = ingestStoredPage(page, this.seqById).maxSeq;
      this.seqById = mapped.seqById;
      this.ready = true;
      this.set({
        history: mapped.history,
        toolEvents: mapped.toolEventsByMessageId,
        errors: mapped.errorByMessageId,
        hasOlder: page.hasMore,
        hydrating: false,
      });
    } catch {
      const maxSeq = await chatHistoryService.maxSeq(thread).catch(() => 0);
      if (stale()) return;
      this.maxSeq.current = maxSeq;
      this.set({ hydrating: false, error: 'Could not load chat history.' });
      return;
    }
    if (!readRunMarker(thread)) return;
    // Another tab's run is not cut off, only not finished.
    if (await workingInAnotherTab(thread).catch(() => false) || stale()) return;
    const marker = readRunMarker(thread);
    if (!marker) return;
    clearRunMarker(thread);
    // Closed between saving the review and clearing its marker: the review is still there.
    const kept = marker.reviewWaiting && await reviewStore.has(thread).catch(() => false);
    if (!kept && !stale()) this.noteInterruptedRun(marker.reviewWaiting, lookupToolNames);
  }

  persist(message: ChatMessage) {
    if (!this.thread?.ownerId || !this.ready) return;
    const seq = allocateSeq(this.seqById, this.maxSeq, message.id);
    void chatHistoryService.put(
      chatMessageToStored(message, { ...this.thread, seq }, {
        toolEvents: this.view.toolEvents[message.id],
        error: this.view.errors[message.id],
      }),
    );
  }

  commit(message: ChatMessage) {
    this.persist(message);
    const trimmed = clipAgentHistoryWindow(
      [...this.view.history, message],
      this.view.toolEvents,
      this.view.errors,
    );
    pruneSeqById(this.seqById, trimmed.history.map((row) => row.id));
    this.set({
      history: trimmed.history,
      toolEvents: trimmed.toolEventsByMessageId,
      errors: trimmed.errorByMessageId,
      hasOlder: this.view.hasOlder || trimmed.clipped,
    });
  }

  appendToolEvent(messageId: string, event: AgentToolEvent) {
    const { toolEvents, history } = this.view;
    this.set({
      toolEvents: { ...toolEvents, [messageId]: [...(toolEvents[messageId] ?? []), event] },
    });
    const target = history.find((message) => message.id === messageId);
    if (target) this.persist(target);
  }

  attachError(message: string, messageId?: string | null, { save = true }: { save?: boolean } = {}) {
    const targetId = messageId ?? this.view.history.at(-1)?.id;
    if (!targetId) {
      this.set({ error: message });
      return;
    }
    this.set({ error: message, errors: { ...this.view.errors, [targetId]: message } });
    const target = this.view.history.find((row) => row.id === targetId);
    if (target && save) this.persist(target);
  }

  clearErrors() {
    const noticed = this.view.errors;
    this.set({ error: null, errors: {} });
    for (const message of this.view.history) {
      if (message.id in noticed) this.persist(message);
    }
  }

  /** Drops the message at `index` and everything after it. Returns the first dropped seq. */
  private cutAt(index: number): number | undefined {
    const { history, toolEvents, errors } = this.view;
    const dropped = history[index];
    const fromSeq = dropped ? this.seqById.get(dropped.id) : undefined;
    const kept = history.slice(0, index);
    const keepIds = new Set(kept.map((message) => message.id));
    const keptEvents = pickIds(toolEvents, keepIds);
    // How the run ended is noted on its last message, and still holds for the part that stays.
    const runEnd = history.findIndex((message, i) => i >= index && message.role === 'user' && !message.midRun);
    const fate = history.slice(index, runEnd < 0 ? undefined : runEnd).flatMap(({ id }) => toolEvents[id] ?? [])
      .filter(({ toolName }) => toolName === REVIEW_NOTE_TOOL || toolName === RUN_INTERRUPTED_TOOL);
    const heir = fate.length > 0 && kept.slice(lastRunStartIndex(kept) + 1).filter(({ role }) => role === 'assistant').at(-1);
    if (heir) keptEvents[heir.id] = [...(keptEvents[heir.id] ?? []), ...fate];
    pruneSeqById(this.seqById, keepIds);
    this.set({
      history: kept,
      toolEvents: keptEvents,
      errors: pickIds(errors, keepIds),
    });
    if (heir) this.persist(heir);
    if (fromSeq != null && this.thread) void chatHistoryService.deleteFrom(this.thread, fromSeq);
    return fromSeq;
  }

  deleteFrom(messageId: string): boolean {
    const index = this.view.history.findIndex((message) => message.id === messageId);
    if (index === -1) return false;
    const fromSeq = this.cutAt(index);
    this.set({ error: null });
    // An empty window hides "Load earlier messages", so bring the older saved rows back now.
    if (fromSeq != null && this.view.history.length === 0 && this.view.hasOlder) {
      this.refill = this.loadBefore(fromSeq);
    }
    return true;
  }

  /** Drops the answer to the last user message and returns that message and what came before it. */
  cutLastAnswer(): { question: string; prior: ChatMessage[] } | null {
    const lastUser = lastUserMessageIndex(this.view.history);
    if (lastUser < 0) return null;
    this.cutAt(lastUser + 1);
    const { history } = this.view;
    const { midRun, ...question } = history[lastUser];
    const prior = history.slice(0, lastUser);
    if (midRun) {
      this.replaceHistory([...prior, question]);
      this.persist(question);
    }
    return { question: question.content, prior };
  }

  /** Rows a delete is still paging back in; null when there are none to wait for. */
  takeRefill(): Promise<void> | null {
    const { refill } = this;
    this.refill = null;
    return refill;
  }

  async loadOlder(): Promise<void> {
    const oldest = this.view.history[0];
    await this.loadBefore(oldest ? this.seqById.get(oldest.id) : undefined);
  }

  private async loadBefore(beforeSeq: number | undefined): Promise<void> {
    if (this.loadingOlder || !this.canSend || !this.thread?.ownerId || beforeSeq == null) return;
    if (this.view.history.length >= CHAT_UI_HARD_WINDOW) return;
    const generation = this.generation;
    this.loadingOlder = true;
    try {
      const page = await chatHistoryService.loadBefore(this.thread, beforeSeq);
      if (generation !== this.generation) return;
      if (page.messages.length === 0) {
        this.set({ hasOlder: page.hasMore });
        return;
      }
      const { history, toolEvents, errors } = this.view;
      const mapped = storedToAgentThread(page.messages);
      const seen = new Set(history.map((message) => message.id));
      const older = mapped.history.filter((message) => !seen.has(message.id));
      const kept = older.slice(Math.max(0, older.length - (CHAT_UI_HARD_WINDOW - history.length)));
      const keptIds = new Set(kept.map((message) => message.id));
      for (const [id, seq] of mapped.seqById) {
        if (keptIds.has(id)) this.seqById.set(id, seq);
      }
      const nextHistory = [...kept, ...history];
      pruneSeqById(this.seqById, nextHistory.map((message) => message.id));
      this.set({
        history: nextHistory,
        toolEvents: { ...toolEvents, ...pickIds(mapped.toolEventsByMessageId, keptIds) },
        errors: { ...errors, ...pickIds(mapped.errorByMessageId, keptIds) },
        hasOlder: page.hasMore || kept.length < older.length,
      });
    } catch (error) {
      console.error('Failed to load earlier chat messages:', error);
      if (generation === this.generation) this.set({ error: 'Could not load earlier messages.' });
    } finally {
      this.loadingOlder = false;
    }
  }

  noteReviewOutcome(note: string) {
    if (this.thread) clearRunMarker(this.thread);
    const target = this.view.history.filter((message) => message.role === 'assistant').at(-1);
    if (target) this.appendToolEvent(target.id, { toolName: REVIEW_NOTE_TOOL, ok: true, message: note });
  }

  noteDeniedEdits(isDenied: (event: AgentToolEvent) => boolean) {
    this.updateRunEvents((events) => (
      events.some(isDenied) ? events.map((event) => (isDenied(event) ? { ...event, denied: true } : event)) : events
    ));
  }

  holdForReview(saved: Promise<boolean>) {
    const { thread } = this;
    if (!thread) return;
    writeRunMarker(thread, { reviewWaiting: true });
    void saved.then((ok) => {
      if (ok && readRunMarker(thread)?.reviewWaiting) clearRunMarker(thread);
    });
  }

  noteRenumberedEntries(renumbered: ReadonlyMap<number, number>) {
    if (renumbered.size > 0) this.updateRunEvents((events) => renumberEntryEvents(events, renumbered));
  }

  private updateRunEvents(update: (events: AgentToolEvent[]) => AgentToolEvent[]) {
    const { history } = this.view;
    for (const message of history.slice(lastRunStartIndex(history) + 1)) {
      const events = this.view.toolEvents[message.id];
      if (!events) continue;
      const next = update(events);
      if (next === events) continue;
      this.set({ toolEvents: { ...this.view.toolEvents, [message.id]: next } });
      this.persist(message);
    }
  }

  private noteInterruptedRun(reviewWaiting: boolean, lookupToolNames: ReadonlySet<string>) {
    const { history, toolEvents } = this.view;
    const start = lastRunStartIndex(history);
    if (start < 0) return;
    const run = history.slice(start + 1);
    const writes = run.flatMap((message) =>
      visibleToolEvents(toolEvents[message.id] ?? [], lookupToolNames).filter((event) => event.ok));
    const created = writes.some(outlivesRun);
    const wrote = writes.some((event) => !outlivesRun(event));
    const last = run.at(-1);
    let targetId = last?.role === 'assistant' ? last.id : undefined;
    if (!targetId) {
      targetId = generateMessageId();
      this.commit({
        id: targetId,
        role: 'assistant',
        content: '',
        timestamp: Date.now(),
        suppressInitialAnimation: true,
      });
    }
    this.appendToolEvent(targetId, {
      toolName: RUN_INTERRUPTED_TOOL,
      ok: false,
      message: interruptedRunNotice(wrote, reviewWaiting, created),
    });
  }
}
