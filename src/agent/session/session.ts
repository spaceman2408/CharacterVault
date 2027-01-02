import { composerKey, returnToComposer } from '../../components/ai/composerDrafts';
import type { ChatMessage, QueuedMessage, ResponseStats } from '../../components/ai/types';
import {
  abortResponseStats,
  accumulateResponseStats,
  clipCommitReasoning,
  COMMIT_REASONING_MAX_CHARS,
  generateMessageId,
  toResponseStats,
  type AccumulatedResponseStats,
} from '../../components/ai/utils';
import { createMessageBilling } from '../../components/ai/utils/messageBilling';
import type { AIConfig, PromptSettings, SamplerSettings } from '../../db/characterTypes';
import {
  AIError,
  AIService,
  type ChatMessage as ServiceChatMessage,
  type PromptUsage,
} from '../../services/AIService';
import type { ChatThreadRef } from '../../services/ChatHistoryService';
import { getProviderSelectionId } from '../../services/providers';
import { ChunkString } from '../../utils/chunkString';
import { withTransientRetry } from '../core/retry';
import { AGENT_MAX_OUTPUT_TOKENS, runLoop } from '../core/runLoop';
import { stripFences } from '../core/stripFences';
import type { AgentEvent, AgentHost, AgentMessage } from '../core/types';
import { estimateToolTokens } from '../hosts/toolTokens';
import { agentSamplerSettings } from '../ui/agentSampler';
import { noteRunFinished } from '../ui/finishNotice';
import { LIVE_REASONING_FLUSH_MS, LIVE_REASONING_MAX_CHARS } from '../ui/liveReasoning';
import { keptEditsOptions, toLoopHistory } from '../ui/loopHistory';
import { toAgentToolEvent, TURN_LIMIT_NOTICE } from '../ui/notices';
import { estimatePromptTokens } from '../ui/promptUsage';
import { clearRunMarker, writeRunMarker } from '../ui/runMarker';
import { runUsage } from '../ui/runUsage';
import { liveAgentSpeech } from '../ui/speechDraft';
import type { AgentBusyAction } from '../ui/types';
import { claimRun, isBorrowed } from './runLock';
import { AgentTranscript, emptyTranscript, type TranscriptView } from './transcript';
import { AGENT_NAME } from '../../utils/agentName';

export interface AgentSessionOptions {
  aiConfig: AIConfig;
  samplerSettings: SamplerSettings;
  promptSettings: PromptSettings;
  createHost: () => AgentHost;
  flushDraft: () => void | Promise<void>;
  lookupToolNames: ReadonlySet<string>;
  /** Send earlier runs' write calls in full instead of one-line summaries. */
  keepEditsInContext?: boolean;
}

export interface AgentRunView {
  isProcessing: boolean;
  isStreaming: boolean;
  busyAction: AgentBusyAction | null;
  streamingContent: string;
  streamingReasoning: string;
  livePromptTokens: number | null;
  /** Waits for the run to get to it. */
  queued: QueuedMessage | null;
}

export interface AgentSessionView {
  chat: TranscriptView;
  run: AgentRunView;
}

/** How a run ended by itself. Stop, New chat and a delete leave none. */
export type RunOutcome = 'finished' | 'failed';

const WORKING_ELSEWHERE = 'Working in another tab. Wait for it to finish.';

const CHANGED_ELSEWHERE = `${AGENT_NAME} is changing this from another chat. Wait for it to finish.`;

const IDLE: AgentRunView = {
  isProcessing: false,
  isStreaming: false,
  busyAction: null,
  streamingContent: '',
  streamingReasoning: '',
  livePromptTokens: null,
  queued: null,
};

function toServiceMessages(messages: AgentMessage[]): ServiceChatMessage[] {
  return messages.map((message) => ({
    role: message.role,
    content: message.content,
    tool_call_id: message.tool_call_id,
    reasoning_content: message.reasoning_content,
    tool_calls: message.tool_calls?.map((call) => ({
      id: call.id,
      type: 'function' as const,
      function: { name: call.name, arguments: call.arguments },
      ...(call.extraContent ? { extra_content: call.extraContent } : {}),
    })),
  }));
}

/** One agent chat and the run working in it. Knows nothing about React. */
export class AgentSession {
  readonly chat: AgentTranscript;
  readonly thread: ChatThreadRef;
  /** Set by `configure` before the session opens, and kept current by whoever shows it. */
  private options!: AgentSessionOptions;
  private view: AgentSessionView;
  private readonly listeners = new Set<() => void>();
  private closed = true;
  private claiming = false;
  private work: { dropped: boolean; saving: boolean } | null = null;
  private draining = false;
  private aborted = false;
  private runId = 0;
  private lastOutcome: RunOutcome | null = null;
  private runEnd: Promise<void> = Promise.resolve();
  private service: AIService | null = null;
  private lastAssistantId: string | null = null;
  private readonly speech = new ChunkString();
  private readonly thinking = new ChunkString();
  private flushTimer: ReturnType<typeof setTimeout> | null = null;
  private pendingStats: AccumulatedResponseStats | undefined;
  private callTiming: { requestStartTime: number; firstTokenTime: number | null } | null = null;

  constructor(thread: ChatThreadRef) {
    this.thread = thread;
    this.view = { chat: emptyTranscript(Boolean(thread.ownerId)), run: IDLE };
    this.chat = new AgentTranscript(this.view.chat, (chat) => this.show({ chat }));
  }

  readonly subscribe = (listener: () => void) => {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  };

  readonly getView = () => this.view;

  private show(patch: Partial<AgentSessionView>) {
    this.view = { ...this.view, ...patch };
    this.listeners.forEach((listener) => listener());
  }

  private setRun(patch: Partial<AgentRunView>) {
    this.show({ run: { ...this.view.run, ...patch } });
  }

  private get ready(): boolean {
    return !this.closed && !this.claiming && !this.draining && !this.view.run.isProcessing && this.chat.canSend;
  }

  configure(options: AgentSessionOptions) {
    this.options = options;
  }

  get isOpen(): boolean {
    return !this.closed;
  }

  get isWorking(): boolean {
    return this.view.run.isProcessing;
  }

  /** Also true while a sent message waits for its lock. */
  get isBusy(): boolean {
    return this.claiming || this.isWorking;
  }

  get outcome(): RunOutcome | null {
    return this.lastOutcome;
  }

  /** Resolves once the latest run has saved. */
  get finished(): Promise<void> {
    return this.runEnd;
  }

  open() {
    this.closed = false;
    this.cutRun();
    void this.chat.load(this.thread, this.options.lookupToolNames);
  }

  /** Shows what another tab added to this chat. */
  readonly reload = () => {
    if (this.ready) void this.chat.load(this.thread, this.options.lookupToolNames);
  };

  close() {
    this.closed = true;
    this.cutRun();
    this.chat.release();
  }

  readonly newChat = () => {
    this.dropRun();
    this.cutRun();
    this.setRun({ livePromptTokens: null });
    this.chat.clear();
  };

  readonly deleteMessage = (messageId: string) => {
    if (this.view.run.isProcessing) return;
    if (this.chat.deleteFrom(messageId)) this.setRun({ livePromptTokens: null });
  };

  // The stopped run still saves its edits and commits its partial reply; it leaves the busy state
  // itself, so a quick Send cannot start from the unsaved card or wipe the next run's marker.
  readonly stop = () => {
    this.aborted = true;
    this.returnQueued();
    this.cancelStreamFlush();
    this.service?.abort();
    this.setRun({ isStreaming: false, busyAction: null });
  };

  /** Cuts the run off and resolves once it has saved what it finished. */
  private readonly drain = async () => {
    this.draining = true;
    this.cutRun();
    try {
      await this.runEnd;
    } finally {
      this.draining = false;
    }
  };

  /** The run going now saves nothing from here on. */
  private dropRun() {
    if (this.work) this.work.dropped = true;
  }

  /** Stops the run for good, saving none of it. Its marker stays, so a chat that lives on says so. */
  readonly discard = async () => {
    const work = this.isWorking ? this.work : null;
    this.dropRun();
    await this.drain();
    if (work && !work.saving) writeRunMarker(this.thread, { reviewWaiting: false });
  };

  /** Unlike `stop`, the run may not touch the chat again; it still saves its finished edits. */
  private cutRun() {
    this.returnQueued();
    this.runId += 1;
    this.aborted = true;
    this.service?.abort();
    this.service = null;
    this.speech.clear();
    this.thinking.clear();
    this.cancelStreamFlush();
    this.pendingStats = undefined;
    this.callTiming = null;
    this.lastAssistantId = null;
    this.setRun({ ...IDLE, livePromptTokens: this.view.run.livePromptTokens });
  }

  /** Adds to a message that already waits. False when the run is ending and can't take it. */
  private queue(text: string): boolean {
    if (this.aborted) return false;
    const { queued } = this.view.run;
    this.setRun({ queued: { now: false, ...queued, text: queued ? `${queued.text}\n\n${text}` : text } });
    return true;
  }

  readonly sendQueuedNow = () => {
    const { queued } = this.view.run;
    if (queued) this.setRun({ queued: { ...queued, now: true } });
  };

  /** Takes the waiting message back before the run gets to it. */
  readonly unqueue = (): string => {
    const text = this.view.run.queued?.text ?? '';
    if (text) this.setRun({ queued: null });
    return text;
  };

  /** A run that was stopped or failed must not start up again by itself. */
  private returnQueued() {
    const text = this.unqueue();
    const { panel, ownerType, ownerId } = this.thread;
    if (text) returnToComposer(composerKey(panel, ownerType, ownerId), text);
  }

  readonly regenerate = async () => {
    await this.claimed(async () => {
      const cut = this.chat.cutLastAnswer();
      if (cut) await this.start(cut.question, cut.prior);
    });
  };

  /** Resolves false when the run was refused. */
  private async claimed(begin: () => Promise<void>): Promise<boolean> {
    if (!this.ready) return false;
    const work = this.runClaimed(begin);
    this.runEnd = work.then(() => undefined, () => undefined);
    return work;
  }

  /** One run per item, whichever tab it was started from. */
  private async runClaimed(begin: () => Promise<void>): Promise<boolean> {
    const claim = claimRun(this.thread);
    let release: (() => void) | null;
    if (claim instanceof Promise) {
      this.claiming = true;
      // A broken lock must not block the agent; two tabs at once is the lesser problem.
      release = await claim.catch(() => () => undefined);
      this.claiming = false;
    } else {
      release = claim;
    }
    if (!release) {
      this.chat.attachError(isBorrowed(this.thread) ? CHANGED_ELSEWHERE : WORKING_ELSEWHERE, undefined, { save: false });
      return false;
    }
    try {
      if (!this.ready) return false;
      await begin();
      return true;
    } finally {
      release();
    }
  }

  /** While a run is going, the message waits for it. Resolves false when nothing was sent, so the text can go back in the box. */
  readonly ask = async (question: string): Promise<boolean> => {
    const trimmed = question.trim();
    if (!trimmed) {
      await this.regenerate();
      return true;
    }
    if (this.isWorking) return this.queue(trimmed);
    let sent = false;
    const ran = await this.claimed(async () => {
      // Edit-and-send deletes first; let the older rows that delete pages back land before the new turn.
      const refill = this.chat.takeRefill();
      if (refill) {
        await refill;
        if (!this.ready) return;
      }
      const prior = this.chat.view.history;
      this.chat.commit({ id: generateMessageId(), role: 'user', content: trimmed, timestamp: Date.now() });
      sent = true;
      await this.start(trimmed, prior);
    });
    return ran && sent;
  };

  private async start(question: string, prior: ChatMessage[]) {
    if (!this.options.aiConfig.modelId?.trim()) {
      this.chat.attachError('Please configure AI settings first', undefined, { save: false });
      return;
    }
    await this.run(question, prior);
  }

  private async run(question: string, prior: ChatMessage[]) {
    const { chat, thread } = this;
    const config = this.options.aiConfig;
    const { promptSettings, lookupToolNames, keepEditsInContext = false } = this.options;
    const sampler = agentSamplerSettings(this.options.samplerSettings);

    // Built before notices are cleared below; turn-limit stops ride along as app notes.
    const historyForLoop = toLoopHistory(
      prior,
      chat.view.toolEvents,
      lookupToolNames,
      chat.view.errors,
      keptEditsOptions(keepEditsInContext, sampler, config.modelId),
    );

    const runId = ++this.runId;
    const isCurrent = () => runId === this.runId;
    const isLive = () => isCurrent() && !this.aborted;
    writeRunMarker(thread, { reviewWaiting: false });
    const work = { dropped: false, saving: false };
    this.work = work;
    this.aborted = false;
    this.lastOutcome = null;
    let failed = false;
    this.lastAssistantId = null;
    this.pendingStats = undefined;
    this.callTiming = null;
    this.clearStreamDraft();
    this.setRun({ isProcessing: true, busyAction: null });
    chat.clearErrors();

    const streaming = config.enableStreaming ?? true;
    let service: AIService | null = null;
    let itemHost: AgentHost | null = null;
    const billing = createMessageBilling(
      config,
      {
        get current() { return chat.view.history; },
        set current(history) { chat.replaceHistory(history); },
      },
      { current: true },
      () => undefined,
      (message) => chat.persist(message),
    );
    let requests = 0;
    const responses: (PromptUsage | undefined)[] = [];
    const responseStats = (complete: boolean): ResponseStats => ({
      ...this.takeStats(config, complete),
      agentRun: runUsage(requests, responses),
    });
    const commitReply = (reply: Partial<ChatMessage>) => {
      const id = generateMessageId();
      this.lastAssistantId = id;
      chat.commit(billing.attach({
        id,
        role: 'assistant',
        content: '',
        timestamp: Date.now(),
        ...reply,
      }));
    };
    // Stop and a failed turn keep what the user already watched stream in.
    const commitStreamedPartial = () => {
      const content = stripFences(this.speech.toString());
      const reasoning = this.thinking.toString();
      if (!content && !reasoning) return;
      commitReply({
        content,
        reasoning: clipCommitReasoning(reasoning),
        stats: responseStats(false),
        suppressInitialAnimation: true,
      });
    };

    const onEvent = (event: AgentEvent) => {
      if (!isLive()) return;
      if (event.type === 'tool_start') {
        this.setRun({ busyAction: { toolName: event.toolName, headers: event.headers } });
      } else if (event.type === 'assistant_text') {
        this.clearStreamDraft();
        this.setRun({ busyAction: null, isStreaming: false });
        commitReply({
          content: stripFences(event.text),
          reasoning: clipCommitReasoning(event.reasoning),
          stats: responseStats(true),
          suppressInitialAnimation: streaming,
        });
      } else if (event.type === 'tool_result') {
        if (!this.lastAssistantId) {
          this.lastAssistantId = generateMessageId();
          chat.commit({
            id: this.lastAssistantId,
            role: 'assistant',
            content: '',
            timestamp: Date.now(),
            suppressInitialAnimation: true,
          });
        }
        chat.appendToolEvent(
          this.lastAssistantId,
          toAgentToolEvent(event.result, event.action, lookupToolNames),
        );
      } else if (event.type === 'error') {
        failed = true;
        commitStreamedPartial();
        chat.attachError(event.message, this.lastAssistantId);
      }
    };

    try {
      await this.options.flushDraft();
      if (!isLive()) return;

      const aiService = new AIService(config, sampler, promptSettings);
      aiService.onBilling = billing.collect;
      service = aiService;
      this.service = aiService;
      const edits = this.options.createHost();
      itemHost = edits;
      const host: AgentHost = {
        ...edits,
        flush: async () => {
          if (work.dropped) return;
          work.saving = true;
          await edits.flush?.();
        },
      };

      const result = await runLoop({
        host,
        userMessage: question,
        history: historyForLoop,
        isAborted: () => !isLive(),
        maxInputTokens: AIService.inputTokenBudget(sampler),
        measurePrompt: estimatePromptTokens,
        toolTokens: estimateToolTokens(host.tools),
        takeMessage: (finishing) => {
          const { queued } = this.view.run;
          if (!isLive() || !queued || !(finishing || queued.now)) return null;
          this.setRun({ queued: null, busyAction: null });
          chat.commit({ id: generateMessageId(), role: 'user', content: queued.text, timestamp: Date.now(), midRun: true });
          this.lastAssistantId = null;
          return queued.text;
        },
        onPrompt: (prompt, toolTokens) => {
          if (isLive()) this.setRun({ livePromptTokens: estimatePromptTokens(prompt) + toolTokens });
        },
        onChunk: streaming ? (chunk) => { if (isLive()) this.appendStreamChunk(chunk); } : undefined,
        complete: withTransientRetry(async (messages, onChunk) => {
          if (!isLive()) throw new AIError('Request was cancelled', 'unknown');
          this.clearStreamDraft();
          this.setRun({ isStreaming: streaming, busyAction: null });
          const timing = { requestStartTime: Date.now(), firstTokenTime: null as number | null };
          this.callTiming = timing;
          const completion = await aiService.chat(
            toServiceMessages(messages),
            undefined,
            onChunk && ((chunk) => {
              if (chunk.content || chunk.reasoning) timing.firstTokenTime ??= Date.now();
              onChunk(chunk);
            }),
            {
              maxTokens: AGENT_MAX_OUTPUT_TOKENS,
              cachePrompt: true,
              onRequest: () => { requests += 1; },
              tools: host.tools.map((tool) => ({
                name: tool.name,
                description: tool.description,
                parameters: tool.parameters,
              })),
            },
          );
          responses.push(completion.usage);
          if (isCurrent()) {
            this.pendingStats = accumulateResponseStats(this.pendingStats, {
              requestStartTime: timing.requestStartTime,
              firstTokenTime: timing.firstTokenTime ?? completion.firstOutputAt ?? null,
              content: completion.content ?? '',
              reasoning: completion.reasoning,
              modelId: config.modelId,
              providerId: getProviderSelectionId(config, completion.provider),
              usage: completion.usage,
            });
            this.callTiming = null;
          }
          return completion;
        }, { shouldAbort: () => !isLive(), isAway: () => document.visibilityState === 'hidden' }),
        onEvent,
      });

      if (result.reason === 'max_turns' && isCurrent()) {
        failed = true;
        chat.attachError(TURN_LIMIT_NOTICE, this.lastAssistantId);
      }
      if (result.reason === 'abort' && isCurrent()) commitStreamedPartial();
    } catch (err) {
      if (!isCurrent()) return;
      if (err instanceof AIError && err.message === 'Request was cancelled') return;
      failed = true;
      chat.attachError(err instanceof Error ? err.message : `${AGENT_NAME} request failed`, this.lastAssistantId);
    } finally {
      itemHost?.dispose?.();
      if (isCurrent() || !this.view.run.isProcessing) clearRunMarker(thread, { keepReview: true });
      if (isCurrent()) {
        this.service = null;
        this.clearStreamDraft();
        this.returnQueued();
        if (!this.aborted) this.lastOutcome = failed ? 'failed' : 'finished';
        this.setRun({ isProcessing: false, isStreaming: false, busyAction: null });
        if (!this.aborted) noteRunFinished();
      } else {
        service?.abort();
      }
    }
  }

  private takeStats(config: AIConfig, complete: boolean): ResponseStats | undefined {
    const timing = this.callTiming;
    const stats = this.pendingStats;
    this.pendingStats = undefined;
    this.callTiming = null;
    if (!complete && timing) {
      return abortResponseStats({
        ...timing,
        modelId: config.modelId,
        providerId: getProviderSelectionId(config),
      });
    }
    if (!stats) return undefined;
    return complete
      ? toResponseStats(stats)
      : { ttft: stats.ttft, modelId: stats.modelId, providerId: stats.providerId };
  }

  private get showsThinking(): boolean {
    return this.options.aiConfig.showReasoning ?? true;
  }

  private appendStreamChunk(chunk: { content?: string; reasoning?: string }) {
    if (chunk.reasoning) {
      this.thinking.append(chunk.reasoning);
      if (this.thinking.length > COMMIT_REASONING_MAX_CHARS * 2) {
        this.thinking.capToTail(COMMIT_REASONING_MAX_CHARS);
      }
    }
    // Not capped like reasoning: Stop and errors commit the speech, and a tail can start inside a tool call.
    if (chunk.content) this.speech.append(chunk.content);
    if (chunk.content || (chunk.reasoning && this.showsThinking)) this.scheduleStreamFlush();
  }

  private scheduleStreamFlush() {
    if (this.flushTimer != null) return;
    this.flushTimer = setTimeout(() => {
      this.flushTimer = null;
      this.setRun({
        streamingContent: liveAgentSpeech(this.speech.toString()),
        ...(this.showsThinking
          ? { streamingReasoning: this.thinking.tail(LIVE_REASONING_MAX_CHARS) }
          : {}),
      });
    }, LIVE_REASONING_FLUSH_MS);
  }

  private cancelStreamFlush() {
    if (this.flushTimer == null) return;
    clearTimeout(this.flushTimer);
    this.flushTimer = null;
  }

  private clearStreamDraft() {
    this.speech.clear();
    this.thinking.clear();
    this.cancelStreamFlush();
    this.setRun({ streamingContent: '', streamingReasoning: '' });
  }
}
