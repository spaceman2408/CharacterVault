import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createMessageBilling } from '../../components/ai/utils/messageBilling';
import type { ChatMessage, ResponseStats } from '../../components/ai/types';
import {
  abortResponseStats,
  accumulateResponseStats,
  clipCommitReasoning,
  COMMIT_REASONING_MAX_CHARS,
  generateMessageId,
  lastUserMessageIndex,
  toResponseStats,
  type AccumulatedResponseStats,
} from '../../components/ai/utils';
import type {
  AIConfig,
  ChatOwnerType,
  ChatPanel,
  PromptSettings,
  SamplerSettings,
} from '../../db/characterTypes';
import { AIError, AIService, type PromptUsage } from '../../services/AIService';
import { runUsage } from './runUsage';
import { getProviderSelectionId } from '../../services/providers';
import type { ChatMessage as ServiceChatMessage } from '../../services/AIService';
import { AGENT_MAX_OUTPUT_TOKENS, runLoop } from '../core/runLoop';
import { withTransientRetry } from '../core/retry';
import { stripFences } from '../core/stripFences';
import type { AgentHost, AgentMessage } from '../core/types';
import { ChunkString } from '../../utils/chunkString';
import { registerChatSessionFlush } from '../../utils/chatSessionFlush';
import { LIVE_REASONING_FLUSH_MS, LIVE_REASONING_MAX_CHARS } from './liveReasoning';
import { agentSamplerSettings } from './agentSampler';
import { liveAgentSpeech } from './speechDraft';
import { noteRunFinished } from './finishNotice';
import { keptEditsOptions, toLoopHistory } from './loopHistory';
import { toAgentToolEvent, TURN_LIMIT_NOTICE } from './notices';
import { estimateToolTokens } from '../hosts/toolTokens';
import { estimatePromptTokens } from './promptUsage';
import { AgentTranscript, clipAgentHistoryWindow, emptyTranscript } from '../session/transcript';
import { clearRunMarker, writeRunMarker } from './runMarker';
import type { AgentBusyAction, AgentToolEvent } from './types';

export interface UseAgentSessionOptions {
  aiConfig: AIConfig;
  samplerSettings: SamplerSettings;
  promptSettings: PromptSettings;
  createHost: () => AgentHost;
  flushDraft: () => void | Promise<void>;
  lookupToolNames: ReadonlySet<string>;
  onRunningChange?: (running: boolean) => void;
  chatOwnerType: ChatOwnerType;
  chatOwnerId: string;
  chatPanel?: ChatPanel;
  /** Send earlier runs' write calls in full instead of one-line summaries. */
  keepEditsInContext?: boolean;
}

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

export { clipAgentHistoryWindow, lastUserMessageIndex };

export interface UseAgentSessionReturn {
  chatHistory: ChatMessage[];
  toolEventsByMessageId: Record<string, AgentToolEvent[]>;
  errorByMessageId: Record<string, string>;
  isProcessing: boolean;
  error: string | null;
  busyAction: AgentBusyAction | null;
  isStreaming: boolean;
  streamingContent: string;
  streamingReasoning: string;
  livePromptTokens: number | null;
  handleAsk: (question: string) => Promise<void>;
  handleRegenerate: () => Promise<void>;
  handleNewChat: () => void;
  handleDeleteMessage: (messageId: string) => void;
  handleAbort: () => void;
  clearError: () => void;
  /** Records the review result on the last run so the next run knows what landed. */
  noteReviewOutcome: (note: string) => void;
  /** Call when a run's writes are staged for review. Until `saved` resolves true, leaving is noted on the next load. */
  holdRunForReview: (saved: Promise<boolean>) => void;
  /** After a save that gave the run's added entries new ids, so its rows and history name the saved ids. */
  noteRenumberedEntries: (renumbered: ReadonlyMap<number, number>) => void;
  isAIConfigured: boolean;
  isHydrating: boolean;
  hasOlderMessages: boolean;
  handleLoadOlder: () => Promise<void>;
}

export function useAgentSession(options: UseAgentSessionOptions): UseAgentSessionReturn {
  const {
    aiConfig,
    samplerSettings,
    promptSettings,
    createHost,
    flushDraft,
    lookupToolNames,
    onRunningChange,
    chatOwnerType,
    chatOwnerId,
    chatPanel = 'agent',
    keepEditsInContext = false,
  } = options;

  const [view, setView] = useState(() => emptyTranscript(Boolean(chatOwnerId)));
  const [chat] = useState(() => new AgentTranscript(view, setView));
  const [isProcessing, setIsProcessing] = useState(false);
  const [busyAction, setBusyAction] = useState<AgentBusyAction | null>(null);
  const [isStreaming, setIsStreaming] = useState(false);
  const [streamingReasoning, setStreamingReasoning] = useState('');
  const [streamingContent, setStreamingContent] = useState('');
  const [livePromptTokens, setLivePromptTokens] = useState<number | null>(null);

  const aiServiceRef = useRef<AIService | null>(null);
  const abortedRef = useRef(false);
  const isMountedRef = useRef(true);
  const isProcessingRef = useRef(false);
  const requestIdRef = useRef(0);
  const lastAssistantIdRef = useRef<string | null>(null);
  const streamContentRef = useRef(new ChunkString());
  const streamReasoningRef = useRef(new ChunkString());
  const streamFlushTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const pendingStatsRef = useRef<AccumulatedResponseStats | undefined>(undefined);
  const callTimingRef = useRef<{
    requestStartTime: number;
    firstTokenTime: number | null;
  } | null>(null);
  const runPromiseRef = useRef(Promise.resolve());
  const leavingRef = useRef(false);

  const createHostRef = useRef(createHost);
  const flushDraftRef = useRef(flushDraft);
  const lookupToolNamesRef = useRef(lookupToolNames);
  const onRunningChangeRef = useRef(onRunningChange);
  const aiConfigRef = useRef(aiConfig);
  const samplerSettingsRef = useRef(agentSamplerSettings(samplerSettings));
  const promptSettingsRef = useRef(promptSettings);
  const keepEditsInContextRef = useRef(keepEditsInContext);

  createHostRef.current = createHost;
  flushDraftRef.current = flushDraft;
  lookupToolNamesRef.current = lookupToolNames;
  onRunningChangeRef.current = onRunningChange;
  aiConfigRef.current = aiConfig;
  samplerSettingsRef.current = agentSamplerSettings(samplerSettings);
  promptSettingsRef.current = promptSettings;
  keepEditsInContextRef.current = keepEditsInContext;

  const isAIConfigured = useMemo(() => {
    return typeof aiConfig.modelId === 'string' && aiConfig.modelId.trim().length > 0;
  }, [aiConfig.modelId]);

  const cancelStreamFlush = useCallback(() => {
    if (streamFlushTimerRef.current != null) {
      clearTimeout(streamFlushTimerRef.current);
      streamFlushTimerRef.current = null;
    }
  }, []);

  const clearStreamDraft = useCallback(() => {
    streamContentRef.current.clear();
    streamReasoningRef.current.clear();
    cancelStreamFlush();
    setStreamingReasoning('');
    setStreamingContent('');
  }, [cancelStreamFlush]);

  const scheduleStreamFlush = useCallback(() => {
    if (streamFlushTimerRef.current != null) return;
    streamFlushTimerRef.current = setTimeout(() => {
      streamFlushTimerRef.current = null;
      if (!isMountedRef.current) return;
      if (aiConfigRef.current.showReasoning ?? true) {
        setStreamingReasoning(streamReasoningRef.current.tail(LIVE_REASONING_MAX_CHARS));
      }
      setStreamingContent(liveAgentSpeech(streamContentRef.current.toString()));
    }, LIVE_REASONING_FLUSH_MS);
  }, []);

  const appendStreamChunk = useCallback((chunk: { content?: string; reasoning?: string }) => {
    let dirty = false;
    if (chunk.reasoning) {
      streamReasoningRef.current.append(chunk.reasoning);
      if (streamReasoningRef.current.length > COMMIT_REASONING_MAX_CHARS * 2) {
        streamReasoningRef.current.capToTail(COMMIT_REASONING_MAX_CHARS);
      }
      if (aiConfigRef.current.showReasoning ?? true) dirty = true;
    }
    // Not capped like reasoning: Stop and errors commit the speech, and a tail can start inside a tool call.
    if (chunk.content) {
      streamContentRef.current.append(chunk.content);
      dirty = true;
    }
    if (dirty) scheduleStreamFlush();
  }, [scheduleStreamFlush]);

  const consumeAssistantStats = useCallback((includeTokensPerSecond: boolean): ResponseStats | undefined => {
    const config = aiConfigRef.current;
    const timing = callTimingRef.current;
    const acc = pendingStatsRef.current;
    pendingStatsRef.current = undefined;
    callTimingRef.current = null;

    if (!includeTokensPerSecond) {
      if (timing) {
        return abortResponseStats({
          requestStartTime: timing.requestStartTime,
          firstTokenTime: timing.firstTokenTime,
          modelId: config.modelId,
          providerId: getProviderSelectionId(config),
        });
      }
      if (!acc) return undefined;
      return { ttft: acc.ttft, modelId: acc.modelId, providerId: acc.providerId };
    }

    if (!acc) return undefined;
    return toResponseStats(acc);
  }, []);

  // The stopped run still saves its edits and commits its partial reply; it leaves the busy state
  // itself, so a quick Send cannot start from the unsaved card or wipe the next run's marker.
  const handleAbort = useCallback(() => {
    abortedRef.current = true;
    cancelStreamFlush();
    aiServiceRef.current?.abort();
    if (isMountedRef.current) {
      setIsStreaming(false);
      setBusyAction(null);
    }
  }, [cancelStreamFlush]);

  const abortInFlight = useCallback(() => {
    requestIdRef.current += 1;
    abortedRef.current = true;
    aiServiceRef.current?.abort();
    aiServiceRef.current = null;
    streamContentRef.current.clear();
    streamReasoningRef.current.clear();
    cancelStreamFlush();
    pendingStatsRef.current = undefined;
    callTimingRef.current = null;
    isProcessingRef.current = false;
    onRunningChangeRef.current?.(false);
  }, [cancelStreamFlush]);

  const releaseSession = useCallback(() => {
    abortInFlight();
    lastAssistantIdRef.current = null;
    chat.release();
  }, [abortInFlight, chat]);

  const releaseSessionRef = useRef(releaseSession);
  releaseSessionRef.current = releaseSession;

  useEffect(() => {
    isMountedRef.current = true;
    leavingRef.current = false;
    return () => {
      isMountedRef.current = false;
      leavingRef.current = true;
      releaseSessionRef.current();
    };
  }, []);

  const handleNewChat = useCallback(() => {
    releaseSession();
    setBusyAction(null);
    setIsProcessing(false);
    setIsStreaming(false);
    setLivePromptTokens(null);
    setStreamingReasoning('');
    setStreamingContent('');
    chat.clear();
  }, [chat, releaseSession]);

  const drainSession = useCallback(async () => {
    leavingRef.current = true;
    abortInFlight();
    if (isMountedRef.current) {
      setIsProcessing(false);
      setIsStreaming(false);
      setBusyAction(null);
      setStreamingReasoning('');
      setStreamingContent('');
    }
    try {
      await runPromiseRef.current;
    } finally {
      if (isMountedRef.current) leavingRef.current = false;
    }
  }, [abortInFlight]);

  useEffect(() => registerChatSessionFlush(drainSession), [drainSession]);

  useEffect(() => {
    abortInFlight();
    void chat.load(
      { ownerType: chatOwnerType, ownerId: chatOwnerId, panel: chatPanel },
      lookupToolNamesRef.current,
    );
  }, [abortInFlight, chat, chatOwnerType, chatOwnerId, chatPanel]);

  const handleDeleteMessage = useCallback((messageId: string) => {
    if (isProcessingRef.current) return;
    if (chat.deleteFrom(messageId)) setLivePromptTokens(null);
  }, [chat]);

  const startRun = useCallback(
    async (question: string, priorHistory: ChatMessage[]) => {
      const run = (async () => {
        const runThread = chat.thread;
        if (leavingRef.current || !chat.canSend || !runThread) return;
        if (!isAIConfigured) {
          chat.attachError('Please configure AI settings first', undefined, { save: false });
          return;
        }

        // Built before notices are cleared below; turn-limit stops ride along as app notes.
        const historyForLoop = toLoopHistory(
          priorHistory,
          chat.view.toolEvents,
          lookupToolNamesRef.current,
          chat.view.errors,
          keptEditsOptions(
            keepEditsInContextRef.current,
            samplerSettingsRef.current,
            aiConfigRef.current.modelId,
          ),
        );

        const requestId = ++requestIdRef.current;
        writeRunMarker(runThread, { reviewWaiting: false });
        abortedRef.current = false;
        isProcessingRef.current = true;
        setIsProcessing(true);
        setBusyAction(null);
        chat.clearErrors();
        clearStreamDraft();
        lastAssistantIdRef.current = null;
        pendingStatsRef.current = undefined;
        callTimingRef.current = null;
        onRunningChangeRef.current?.(true);

        const isCurrent = () => isMountedRef.current && requestId === requestIdRef.current;
        let runService: AIService | null = null;
        const config = aiConfigRef.current;
        const billing = createMessageBilling(
          config,
          {
            get current() { return chat.view.history; },
            set current(history) { chat.replaceHistory(history); },
          },
          isMountedRef,
          () => undefined,
          (message) => chat.persist(message),
        );
        let requests = 0;
        const responses: (PromptUsage | undefined)[] = [];
        const responseStats = (complete: boolean): ResponseStats => ({
          ...consumeAssistantStats(complete),
          agentRun: runUsage(requests, responses),
        });
        // Stop and a failed turn keep what the user already watched stream in.
        const commitStreamedPartial = () => {
          const speech = stripFences(streamContentRef.current.toString());
          const reasoning = streamReasoningRef.current.toString();
          if (!speech && !reasoning) return;
          const id = generateMessageId();
          lastAssistantIdRef.current = id;
          chat.commit(billing.attach({
            id,
            role: 'assistant' as const,
            content: speech,
            reasoning: clipCommitReasoning(reasoning),
            timestamp: Date.now(),
            stats: responseStats(false),
            suppressInitialAnimation: true,
          }));
        };

        try {
          await flushDraftRef.current();
          if (!isCurrent() || abortedRef.current) {
            return;
          }

          const streaming = config.enableStreaming ?? true;
          const aiService = new AIService(config, samplerSettingsRef.current, promptSettingsRef.current);
          aiService.onBilling = billing.collect;
          runService = aiService;
          aiServiceRef.current = aiService;

          const host = createHostRef.current();

          const result = await runLoop({
            host,
            userMessage: question,
            history: historyForLoop,
            isAborted: () => abortedRef.current || !isCurrent(),
            maxInputTokens: AIService.inputTokenBudget(samplerSettingsRef.current),
            measurePrompt: estimatePromptTokens,
            toolTokens: estimateToolTokens(host.tools),
            onPrompt: (prompt, toolTokens) => {
              if (!isCurrent() || abortedRef.current) return;
              setLivePromptTokens(estimatePromptTokens(prompt) + toolTokens);
            },
            onChunk: streaming
              ? (chunk) => {
                  if (!isCurrent() || abortedRef.current) return;
                  appendStreamChunk(chunk);
                }
              : undefined,
            complete: withTransientRetry(async (messages, onChunk) => {
              if (!isCurrent() || abortedRef.current) {
                throw new AIError('Request was cancelled', 'unknown');
              }
              if (isMountedRef.current) {
                setIsStreaming(streaming);
                setBusyAction(null);
              }
              clearStreamDraft();
              if (!isCurrent() || abortedRef.current) {
                throw new AIError('Request was cancelled', 'unknown');
              }
              const requestStartTime = Date.now();
              let firstTokenTime: number | null = null;
              callTimingRef.current = { requestStartTime, firstTokenTime: null };
              const wrappedChunk = onChunk
                ? (chunk: { content?: string; reasoning?: string }) => {
                    if (firstTokenTime === null && (chunk.content || chunk.reasoning)) {
                      firstTokenTime = Date.now();
                      callTimingRef.current = { requestStartTime, firstTokenTime };
                    }
                    onChunk(chunk);
                  }
                : undefined;
              const completion = await aiService.chat(
                toServiceMessages(messages),
                undefined,
                wrappedChunk,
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
              pendingStatsRef.current = accumulateResponseStats(pendingStatsRef.current, {
                requestStartTime,
                firstTokenTime: firstTokenTime ?? completion.firstOutputAt ?? null,
                content: completion.content ?? '',
                reasoning: completion.reasoning,
                modelId: config.modelId,
                providerId: getProviderSelectionId(config, completion.provider),
                usage: completion.usage,
              });
              callTimingRef.current = null;
              return completion;
            }, {
              shouldAbort: () => abortedRef.current || !isCurrent(),
            }),
            onEvent: (event) => {
              if (!isCurrent() || abortedRef.current) return;
              if (event.type === 'tool_start') {
                setBusyAction({ toolName: event.toolName, headers: event.headers });
                return;
              }
              if (event.type === 'assistant_text') {
                clearStreamDraft();
                setBusyAction(null);
                if (isMountedRef.current) setIsStreaming(false);
                const id = generateMessageId();
                lastAssistantIdRef.current = id;
                const assistantMessage: ChatMessage = {
                  id,
                  role: 'assistant',
                  content: stripFences(event.text),
                  reasoning: clipCommitReasoning(event.reasoning),
                  timestamp: Date.now(),
                  stats: responseStats(true),
                  suppressInitialAnimation: streaming,
                };
                chat.commit(billing.attach(assistantMessage));
                return;
              }
              if (event.type === 'tool_result') {
                let targetId = lastAssistantIdRef.current;
                if (!targetId) {
                  targetId = generateMessageId();
                  lastAssistantIdRef.current = targetId;
                  const placeholder: ChatMessage = {
                    id: targetId,
                    role: 'assistant',
                    content: '',
                    timestamp: Date.now(),
                    suppressInitialAnimation: true,
                  };
                  chat.commit(placeholder);
                }
                chat.appendToolEvent(
                  targetId,
                  toAgentToolEvent(event.result, event.action, lookupToolNamesRef.current),
                );
                return;
              }
              if (event.type === 'error') {
                commitStreamedPartial();
                chat.attachError(event.message, lastAssistantIdRef.current);
              }
            },
          });

          if (result.reason === 'max_turns' && isCurrent()) {
            chat.attachError(TURN_LIMIT_NOTICE, lastAssistantIdRef.current);
          }

          if (result.reason === 'abort' && isCurrent()) {
            commitStreamedPartial();
          }
        } catch (err) {
          if (!isCurrent()) return;
          if (err instanceof AIError && err.message === 'Request was cancelled') {
            return;
          }
          chat.attachError(
            err instanceof Error ? err.message : 'Agent request failed',
            lastAssistantIdRef.current,
          );
        } finally {
          clearRunMarker(runThread, { keepReview: true });
          if (requestId === requestIdRef.current) {
            if (aiServiceRef.current === runService) {
              aiServiceRef.current = null;
            }
            isProcessingRef.current = false;
            clearStreamDraft();
            if (isMountedRef.current) {
              setIsProcessing(false);
              setIsStreaming(false);
              setBusyAction(null);
            }
            onRunningChangeRef.current?.(false);
            if (!abortedRef.current) noteRunFinished();
          } else {
            runService?.abort();
            if (aiServiceRef.current === runService) {
              aiServiceRef.current = null;
            }
          }
        }
      })();
      runPromiseRef.current = run.then(
        () => undefined,
        () => undefined,
      );
      await run;
    },
    [appendStreamChunk, chat, clearStreamDraft, consumeAssistantStats, isAIConfigured],
  );

  const handleRegenerate = useCallback(async () => {
    if (leavingRef.current || isProcessingRef.current || !chat.canSend) return;
    const cut = chat.cutLastAnswer();
    if (cut) await startRun(cut.question, cut.prior);
  }, [chat, startRun]);

  const handleAsk = useCallback(
    async (question: string) => {
      if (leavingRef.current || isProcessingRef.current || !chat.canSend) return;
      const trimmed = question.trim();
      if (!trimmed) {
        await handleRegenerate();
        return;
      }
      // Edit-and-send deletes first; let the older rows that delete pages back land before the new turn.
      const refill = chat.takeRefill();
      if (refill) {
        await refill;
        if (leavingRef.current || isProcessingRef.current || !chat.canSend) return;
      }

      const userMessage: ChatMessage = {
        id: generateMessageId(),
        role: 'user',
        content: trimmed,
        timestamp: Date.now(),
      };
      const priorHistory = chat.view.history;
      chat.commit(userMessage);
      await startRun(trimmed, priorHistory);
    },
    [chat, handleRegenerate, startRun],
  );

  const [chatActions] = useState(() => ({
    clearError: () => chat.setError(null),
    noteReviewOutcome: (note: string) => chat.noteReviewOutcome(note),
    holdRunForReview: (saved: Promise<boolean>) => chat.holdForReview(saved),
    noteRenumberedEntries: (renumbered: ReadonlyMap<number, number>) => chat.noteRenumberedEntries(renumbered),
    handleLoadOlder: () => chat.loadOlder(),
  }));

  return {
    ...chatActions,
    chatHistory: view.history,
    toolEventsByMessageId: view.toolEvents,
    errorByMessageId: view.errors,
    isProcessing,
    error: view.error,
    busyAction,
    isStreaming,
    streamingContent,
    streamingReasoning,
    livePromptTokens,
    handleAsk,
    handleRegenerate,
    handleNewChat,
    handleDeleteMessage,
    handleAbort,
    isAIConfigured,
    isHydrating: view.hydrating,
    hasOlderMessages: view.hasOlder,
  };
}
