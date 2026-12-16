/**
 * @fileoverview Custom hook for managing AI chat operations.
 * @module components/ai/hooks/useAIChat
 */

import { useState, useCallback, useRef, useMemo, useEffect } from 'react';
import { createMessageBilling } from '../utils/messageBilling';
import { AIService, AIError, type PromptUsage } from '../../../services/AIService';
import { getProviderSelectionId } from '../../../services/providers';
import type {
  AIConfig,
  ChatOwnerType,
  ChatPanel,
  PromptSettings,
  SamplerSettings,
} from '../../../db/characterTypes';
import type { ChatMessage, ConversationMessage } from '../types';
import {
  abortResponseStats,
  clipCommitReasoning,
  COMMIT_REASONING_MAX_CHARS,
  LIVE_CONTENT_MAX_CHARS,
  LIVE_REASONING_MAX_CHARS,
  computeResponseStats,
  generateMessageId,
} from '../utils';
import { ChunkString } from '../../../utils/chunkString';
import { registerChatSessionFlush } from '../../../utils/chatSessionFlush';
import { chatHistoryService, CHAT_UI_HARD_WINDOW } from '../../../services/ChatHistoryService';
import {
  allocateSeq,
  chatMessageToStored,
  clipVisibleHistory,
  ingestStoredPage,
  pruneSeqById,
  storedToChatMessage,
} from '../../../services/chatHistoryMap';

export const ASSISTANT_TURN_START_DELAY_MS = 600;

export interface UseAIChatOptions {
  aiConfig: AIConfig;
  samplerSettings: SamplerSettings;
  promptSettings: PromptSettings;
  enableStreaming: boolean;
  showReasoning: boolean;
  getContextContent?: (entryIds: string[]) => Promise<string[]>;
  contextEntryIds: string[];
  /** When true, still resolve context even if no card sections are pinned */
  customContextIncluded?: boolean;
  chatOwnerType: ChatOwnerType;
  chatOwnerId: string;
  chatPanel?: ChatPanel;
}

export interface UseAIChatReturn {
  chatHistory: ChatMessage[];
  isProcessing: boolean;
  error: string | null;
  isStreaming: boolean;
  streamingContent: string;
  streamingReasoning: string;
  /** Resolves false when nothing was sent. `beforeSend` runs only once the send is accepted. */
  handleAsk: (question: string, beforeSend?: () => void) => Promise<boolean>;
  handleRegenerate: () => Promise<void>;
  handleNewChat: () => void;
  handleDeleteMessage: (messageId: string) => void;
  handleAbort: () => void;
  clearError: () => void;
  isAIConfigured: boolean;
  isHydrating: boolean;
  hasOlderMessages: boolean;
  handleLoadOlder: () => Promise<void>;
}

export async function resolveContextAtCallTime(
  getContextContent: ((entryIds: string[]) => Promise<string[]>) | undefined,
  contextEntryIds: string[],
  customContextIncluded = false,
): Promise<string[]> {
  if (!getContextContent) return [];
  if (contextEntryIds.length === 0 && !customContextIncluded) {
    return [];
  }
  try {
    return await getContextContent(contextEntryIds);
  } catch (error) {
    console.error('Failed to resolve AI context:', error);
    return [];
  }
}

function isRequestCancelled(err: unknown): boolean {
  return err instanceof AIError && err.message === 'Request was cancelled';
}

/** Stop keeps generation current (true); New chat / unmount bump it (false). */
export function shouldCommitCancelledPartial(
  isMounted: boolean,
  requestId: number,
  currentGeneration: number
): boolean {
  return isMounted && requestId === currentGeneration;
}

function buildPartialAssistantMessage(
  content: string,
  reasoning: string,
  options: {
    enableStreaming: boolean;
    modelId: string;
    providerId: string | undefined;
    requestStartTime: number;
    firstTokenTime: number | null;
  }
): ChatMessage | null {
  if (!content && !reasoning) return null;

  return {
    id: generateMessageId(),
    role: 'assistant',
    content,
    reasoning: clipCommitReasoning(reasoning),
    timestamp: Date.now(),
    stats: abortResponseStats({
      requestStartTime: options.requestStartTime,
      firstTokenTime: options.firstTokenTime,
      modelId: options.modelId,
      providerId: options.providerId,
    }),
    suppressInitialAnimation: options.enableStreaming,
  };
}

function buildAssistantMessage(
  content: string,
  reasoning: string | undefined,
  options: {
    enableStreaming: boolean;
    modelId: string;
    providerId: string | undefined;
    requestStartTime: number;
    firstTokenTime: number | null;
    usage?: PromptUsage;
  }
): ChatMessage {
  return {
    id: generateMessageId(),
    role: 'assistant',
    content,
    reasoning: clipCommitReasoning(reasoning),
    timestamp: Date.now(),
    stats: computeResponseStats({
      usage: options.usage,
      requestStartTime: options.requestStartTime,
      firstTokenTime: options.firstTokenTime,
      content,
      reasoning,
      modelId: options.modelId,
      providerId: options.providerId,
    }),
    suppressInitialAnimation: options.enableStreaming,
  };
}

export function useAIChat(options: UseAIChatOptions): UseAIChatReturn {
  const {
    aiConfig,
    samplerSettings,
    promptSettings,
    enableStreaming,
    getContextContent,
    contextEntryIds,
    customContextIncluded = false,
    chatOwnerType,
    chatOwnerId,
    chatPanel = 'orion',
  } = options;

  const [chatHistory, setChatHistory] = useState<ChatMessage[]>([]);
  const [isHydrating, setIsHydrating] = useState(Boolean(chatOwnerId));
  const [hasOlderMessages, setHasOlderMessages] = useState(false);
  const [isProcessing, setIsProcessing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [isStreaming, setIsStreaming] = useState(false);
  const [streamingContent, setStreamingContent] = useState('');
  const [streamingReasoning, setStreamingReasoning] = useState('');

  const aiServiceRef = useRef<AIService | null>(null);
  const streamContentRef = useRef(new ChunkString());
  const streamReasoningRef = useRef(new ChunkString());
  const streamRafRef = useRef<number | null>(null);
  const streamDirtyRef = useRef(false);

  const requestGenerationRef = useRef(0);
  const isMountedRef = useRef(true);
  const leavingRef = useRef(false);
  const runPromiseRef = useRef(Promise.resolve());
  const turnStartTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const turnStartResolveRef = useRef<(() => void) | null>(null);

  const chatHistoryRef = useRef(chatHistory);
  const isProcessingRef = useRef(isProcessing);
  const aiConfigRef = useRef(aiConfig);
  const samplerSettingsRef = useRef(samplerSettings);
  const promptSettingsRef = useRef(promptSettings);
  const enableStreamingRef = useRef(enableStreaming);
  const getContextContentRef = useRef(getContextContent);
  const contextEntryIdsRef = useRef(contextEntryIds);
  const customContextIncludedRef = useRef(customContextIncluded);
  const seqByIdRef = useRef(new Map<string, number>());
  const maxSeqRef = useRef(0);
  const hasOlderRef = useRef(false);
  const hydrateGenerationRef = useRef(0);
  const hydratingRef = useRef(Boolean(chatOwnerId));
  const historyReadyRef = useRef(!chatOwnerId);
  const loadOlderLockRef = useRef(false);
  const refillRef = useRef<Promise<void> | null>(null);
  const chatOwnerTypeRef = useRef(chatOwnerType);
  const chatOwnerIdRef = useRef(chatOwnerId);
  const chatPanelRef = useRef(chatPanel);

  useEffect(() => {
    chatHistoryRef.current = chatHistory;
  }, [chatHistory]);
  useEffect(() => {
    isProcessingRef.current = isProcessing;
  }, [isProcessing]);
  useEffect(() => {
    aiConfigRef.current = aiConfig;
  }, [aiConfig]);
  useEffect(() => {
    samplerSettingsRef.current = samplerSettings;
  }, [samplerSettings]);
  useEffect(() => {
    promptSettingsRef.current = promptSettings;
  }, [promptSettings]);
  useEffect(() => {
    enableStreamingRef.current = enableStreaming;
  }, [enableStreaming]);
  useEffect(() => {
    getContextContentRef.current = getContextContent;
  }, [getContextContent]);
  useEffect(() => {
    contextEntryIdsRef.current = contextEntryIds;
  }, [contextEntryIds]);
  useEffect(() => {
    customContextIncludedRef.current = customContextIncluded;
  }, [customContextIncluded]);
  useEffect(() => {
    chatOwnerTypeRef.current = chatOwnerType;
  }, [chatOwnerType]);
  useEffect(() => {
    chatOwnerIdRef.current = chatOwnerId;
  }, [chatOwnerId]);
  useEffect(() => {
    chatPanelRef.current = chatPanel;
  }, [chatPanel]);

  const threadRef = () => ({
    ownerType: chatOwnerTypeRef.current,
    ownerId: chatOwnerIdRef.current,
    panel: chatPanelRef.current,
  });

  const applyVisible = useCallback((messages: ChatMessage[]): ChatMessage[] => {
    const { history, clipped } = clipVisibleHistory(messages);
    if (clipped) {
      hasOlderRef.current = true;
      setHasOlderMessages(true);
    }
    pruneSeqById(seqByIdRef.current, history.map((message) => message.id));
    chatHistoryRef.current = history;
    return history;
  }, []);

  const persistMessage = useCallback(
    (message: ChatMessage) => {
      const thread = threadRef();
      if (!thread.ownerId || !historyReadyRef.current) return;
      const seq = allocateSeq(seqByIdRef.current, maxSeqRef, message.id);
      void chatHistoryService.put(chatMessageToStored(message, { ...thread, seq }));
    },
    [],
  );

  const isAIConfigured = useMemo(() => {
    return typeof aiConfig.modelId === 'string' && aiConfig.modelId.trim().length > 0;
  }, [aiConfig.modelId]);

  const cancelStreamRaf = useCallback(() => {
    if (streamRafRef.current !== null) {
      cancelAnimationFrame(streamRafRef.current);
      streamRafRef.current = null;
    }
    streamDirtyRef.current = false;
  }, []);

  const settleTurnStartWait = useCallback(() => {
    if (turnStartTimerRef.current != null) {
      clearTimeout(turnStartTimerRef.current);
      turnStartTimerRef.current = null;
    }
    const resolve = turnStartResolveRef.current;
    turnStartResolveRef.current = null;
    resolve?.();
  }, []);

  const flushStreamToState = useCallback(() => {
    streamRafRef.current = null;
    if (!streamDirtyRef.current) return;
    streamDirtyRef.current = false;
    if (!isMountedRef.current) return;
    setStreamingContent(streamContentRef.current.tail(LIVE_CONTENT_MAX_CHARS));
    setStreamingReasoning(streamReasoningRef.current.tail(LIVE_REASONING_MAX_CHARS));
  }, []);

  const clearStreamDraft = useCallback(() => {
    cancelStreamRaf();
    streamContentRef.current.clear();
    streamReasoningRef.current.clear();
    if (isMountedRef.current) {
      setStreamingContent('');
      setStreamingReasoning('');
    }
  }, [cancelStreamRaf]);

  const appendStreamChunk = useCallback(
    (chunk: { content?: string; reasoning?: string }) => {
      let changed = false;
      if (chunk.reasoning) {
        streamReasoningRef.current.append(chunk.reasoning);
        if (streamReasoningRef.current.length > COMMIT_REASONING_MAX_CHARS * 2) {
          streamReasoningRef.current.capToTail(COMMIT_REASONING_MAX_CHARS);
        }
        changed = true;
      }
      if (chunk.content) {
        streamContentRef.current.append(chunk.content);
        if (streamContentRef.current.length > LIVE_CONTENT_MAX_CHARS * 2) {
          streamContentRef.current.capToTail(LIVE_CONTENT_MAX_CHARS);
        }
        changed = true;
      }
      if (!changed) return;

      streamDirtyRef.current = true;
      if (streamRafRef.current === null) {
        streamRafRef.current = requestAnimationFrame(flushStreamToState);
      }
    },
    [flushStreamToState]
  );

  // New chat / unmount only — not Stop (Stop must keep generation so partial can commit).
  const invalidateInFlight = useCallback(
    (reason: 'new-chat' | 'unmount' | 'leave') => {
      requestGenerationRef.current += 1;
      cancelStreamRaf();
      settleTurnStartWait();
      const service = aiServiceRef.current;
      if (service) {
        console.log(`[useAIChat] Aborting in-flight AI request (${reason})`);
        service.abort();
        aiServiceRef.current = null;
      }
    },
    [cancelStreamRaf, settleTurnStartWait]
  );

  useEffect(() => {
    invalidateInFlight('leave');
    const generation = ++hydrateGenerationRef.current;
    hydratingRef.current = true;
    historyReadyRef.current = false;
    const thread = {
      ownerType: chatOwnerType,
      ownerId: chatOwnerId,
      panel: chatPanel,
    };
    seqByIdRef.current = new Map();
    maxSeqRef.current = 0;
    hasOlderRef.current = false;
    setHasOlderMessages(false);
    chatHistoryRef.current = [];
    setChatHistory([]);

    if (!thread.ownerId) {
      hydratingRef.current = false;
      historyReadyRef.current = true;
      setIsHydrating(false);
      return;
    }

    setIsHydrating(true);
    let cancelled = false;
    void chatHistoryService
      .loadTail(thread)
      .then((page) => {
        if (cancelled || hydrateGenerationRef.current !== generation || !isMountedRef.current) {
          return;
        }
        const ingested = ingestStoredPage(page, seqByIdRef.current);
        maxSeqRef.current = ingested.maxSeq;
        hasOlderRef.current = page.hasMore;
        setHasOlderMessages(page.hasMore);
        const loaded = page.messages.map(storedToChatMessage);
        chatHistoryRef.current = loaded;
        setChatHistory(loaded);
        hydratingRef.current = false;
        historyReadyRef.current = true;
        setIsHydrating(false);
      })
      .catch(async () => {
        if (cancelled || hydrateGenerationRef.current !== generation || !isMountedRef.current) {
          return;
        }
        try {
          maxSeqRef.current = await chatHistoryService.maxSeq(thread);
        } catch {
          maxSeqRef.current = 0;
        }
        if (cancelled || hydrateGenerationRef.current !== generation || !isMountedRef.current) {
          return;
        }
        hydratingRef.current = false;
        historyReadyRef.current = false;
        setIsHydrating(false);
        setError('Could not load chat history.');
      });
    return () => {
      cancelled = true;
    };
  }, [chatOwnerType, chatOwnerId, chatPanel, invalidateInFlight]);

  const loadOlderBefore = useCallback(async (beforeSeq: number | undefined) => {
    if (
      loadOlderLockRef.current
      || hydratingRef.current
      || !historyReadyRef.current
    ) {
      return;
    }
    const generation = hydrateGenerationRef.current;
    const thread = threadRef();
    if (!thread.ownerId || beforeSeq == null) return;
    if (chatHistoryRef.current.length >= CHAT_UI_HARD_WINDOW) return;

    loadOlderLockRef.current = true;
    try {
      const page = await chatHistoryService.loadBefore(thread, beforeSeq);
      if (
        !isMountedRef.current
        || generation !== hydrateGenerationRef.current
        || hydratingRef.current
      ) {
        return;
      }
      if (page.messages.length === 0) {
        hasOlderRef.current = page.hasMore;
        setHasOlderMessages(page.hasMore);
        return;
      }
      const seen = new Set(chatHistoryRef.current.map((message) => message.id));
      const prepended = page.messages
        .map(storedToChatMessage)
        .filter((message) => !seen.has(message.id));
      const room = CHAT_UI_HARD_WINDOW - chatHistoryRef.current.length;
      const kept = prepended.slice(Math.max(0, prepended.length - room));
      const next = [...kept, ...chatHistoryRef.current];
      ingestStoredPage({ messages: page.messages, hasMore: page.hasMore }, seqByIdRef.current);
      pruneSeqById(seqByIdRef.current, next.map((message) => message.id));
      chatHistoryRef.current = next;
      hasOlderRef.current = page.hasMore || kept.length < prepended.length;
      setHasOlderMessages(hasOlderRef.current);
      setChatHistory(next);
    } catch (error) {
      console.error('Failed to load earlier chat messages:', error);
      if (isMountedRef.current && generation === hydrateGenerationRef.current) {
        setError('Could not load earlier messages.');
      }
    } finally {
      loadOlderLockRef.current = false;
    }
  }, []);

  const handleLoadOlder = useCallback(async () => {
    const oldest = chatHistoryRef.current[0];
    await loadOlderBefore(oldest ? seqByIdRef.current.get(oldest.id) : undefined);
  }, [loadOlderBefore]);

  const clearError = useCallback(() => {
    setError(null);
  }, []);

  const handleAbort = useCallback(() => {
    isProcessingRef.current = false;
    settleTurnStartWait();
    if (aiServiceRef.current) {
      aiServiceRef.current.abort();
    }
    if (isMountedRef.current) {
      setIsProcessing(false);
      setIsStreaming(false);
    }
  }, [settleTurnStartWait]);

  const releaseSession = useCallback(
    (reason: 'new-chat' | 'unmount') => {
      invalidateInFlight(reason);
      streamContentRef.current.clear();
      streamReasoningRef.current.clear();
      isProcessingRef.current = false;
      chatHistoryRef.current = [];
      seqByIdRef.current = new Map();
      maxSeqRef.current = 0;
      hasOlderRef.current = false;
      hydrateGenerationRef.current += 1;
      hydratingRef.current = false;
      historyReadyRef.current = reason !== 'unmount';
      if (reason !== 'unmount' && isMountedRef.current) {
        setChatHistory([]);
        setHasOlderMessages(false);
        setError(null);
        setIsProcessing(false);
        setIsStreaming(false);
        setStreamingContent('');
        setStreamingReasoning('');
      }
    },
    [invalidateInFlight],
  );

  const releaseSessionRef = useRef(releaseSession);
  releaseSessionRef.current = releaseSession;

  const handleNewChat = useCallback(() => {
    const thread = threadRef();
    releaseSession('new-chat');
    if (thread.ownerId) {
      void chatHistoryService.clear(thread);
    }
  }, [releaseSession]);

  const drainSession = useCallback(async () => {
    leavingRef.current = true;
    invalidateInFlight('leave');
    streamContentRef.current.clear();
    streamReasoningRef.current.clear();
    isProcessingRef.current = false;
    if (isMountedRef.current) {
      setIsProcessing(false);
      setIsStreaming(false);
      setStreamingContent('');
      setStreamingReasoning('');
    }
    try {
      await runPromiseRef.current;
    } finally {
      if (isMountedRef.current) leavingRef.current = false;
    }
  }, [invalidateInFlight]);

  useEffect(() => registerChatSessionFlush(drainSession), [drainSession]);

  const handleDeleteMessage = useCallback((messageId: string) => {
    if (isProcessingRef.current) return;

    const history = chatHistoryRef.current;
    const index = history.findIndex(m => m.id === messageId);
    if (index === -1) return;
    const fromSeq = seqByIdRef.current.get(messageId);
    const nextHistory = history.slice(0, index);
    chatHistoryRef.current = nextHistory;
    pruneSeqById(seqByIdRef.current, nextHistory.map((message) => message.id));
    setChatHistory(nextHistory);
    setError(null);
    if (fromSeq != null) {
      void chatHistoryService.deleteFrom(threadRef(), fromSeq);
      // An empty window hides "Load earlier messages", so bring the older saved rows back now.
      if (nextHistory.length === 0 && hasOlderRef.current) refillRef.current = loadOlderBefore(fromSeq);
    }
  }, [loadOlderBefore]);

  const finishTurn = useCallback(() => {
    clearStreamDraft();
    if (!isMountedRef.current) return;
    setIsProcessing(false);
    isProcessingRef.current = false;
    setIsStreaming(false);
    aiServiceRef.current = null;
  }, [clearStreamDraft]);

  const runAssistantTurn = useCallback(
    async (args: {
      question: string;
      historyForContext: ChatMessage[];
    }) => {
      const run = (async () => {
        if (leavingRef.current) return;
      const { question, historyForContext } = args;
      const config = aiConfigRef.current;
      const streaming = enableStreamingRef.current;

      const requestId = ++requestGenerationRef.current;
      const isCurrent = () =>
        isMountedRef.current && requestId === requestGenerationRef.current;

      setIsProcessing(true);
      isProcessingRef.current = true;
      setError(null);
      clearStreamDraft();

      await new Promise<void>((resolve) => {
        turnStartResolveRef.current = resolve;
        turnStartTimerRef.current = setTimeout(() => {
          turnStartTimerRef.current = null;
          turnStartResolveRef.current = null;
          resolve();
        }, ASSISTANT_TURN_START_DELAY_MS);
      });

      if (!isCurrent() || !isProcessingRef.current || leavingRef.current) {
        return;
      }

      setIsStreaming(streaming);

      const requestStartTime = Date.now();
      let firstTokenTime: number | null = null;
      let contextArray: string[] = [];
      const billing = createMessageBilling(config, chatHistoryRef, isMountedRef, setChatHistory, persistMessage);

      try {
        const aiService = new AIService(
          config,
          samplerSettingsRef.current,
          promptSettingsRef.current
        );
        if (!isCurrent()) {
          aiService.dispose();
          return;
        }
        aiService.onBilling = billing.collect;
        aiServiceRef.current = aiService;

        const conversationContext: ConversationMessage[] = historyForContext.map(msg => ({
          role: msg.role,
          content: msg.content,
        }));

        contextArray = await resolveContextAtCallTime(
          getContextContentRef.current,
          contextEntryIdsRef.current,
          customContextIncludedRef.current,
        );

        if (!isCurrent()) {
          contextArray = [];
          return;
        }

        const onChunk = streaming
          ? (chunk: { content?: string; reasoning?: string }) => {
              if (!isCurrent()) return;
              if (firstTokenTime === null) {
                firstTokenTime = Date.now();
              }
              appendStreamChunk(chunk);
            }
          : undefined;

        let result;
        try {
          result = await aiService.askAIWithConversation(
            question,
            contextArray,
            conversationContext,
            undefined,
            onChunk
          );
        } finally {
          // Drop custom-context body (and other chunks) once the request is in flight/done
          contextArray = [];
        }

        if (!isCurrent()) {
          return;
        }

        const content = result.content || streamContentRef.current.toString();
        const reasoning =
          streaming && streamReasoningRef.current.length > 0
            ? streamReasoningRef.current.toString() || undefined
            : result.reasoning;

        const assistantMessage = billing.attach(buildAssistantMessage(content, reasoning, {
          usage: result.usage,
          enableStreaming: streaming,
          modelId: config.modelId,
          providerId: getProviderSelectionId(config, result.provider),
          requestStartTime,
          firstTokenTime,
        }));

        persistMessage(assistantMessage);
        setChatHistory(applyVisible([...chatHistoryRef.current, assistantMessage]));
      } catch (err) {
        if (
          !shouldCommitCancelledPartial(
            isMountedRef.current,
            requestId,
            requestGenerationRef.current
          )
        ) {
          if (isRequestCancelled(err)) {
            console.log('[useAIChat] AI request cancelled (stale or unmounted)');
          }
          return;
        }

        if (isRequestCancelled(err)) {
          console.log('[useAIChat] AI request cancelled by user');
          const partial = buildPartialAssistantMessage(
            streamContentRef.current.toString(),
            streamReasoningRef.current.toString(),
            {
              enableStreaming: streaming,
              modelId: config.modelId,
              providerId: getProviderSelectionId(config),
              requestStartTime,
              firstTokenTime,
            }
          );
          if (partial) {
            const message = billing.attach(partial);
            persistMessage(message);
            setChatHistory(applyVisible([...chatHistoryRef.current, message]));
          }
        } else {
          console.error('AI request failed:', err);
          if (err instanceof AIError) {
            setError(err.message);
          } else {
            setError('Failed to get AI response. Please try again.');
          }
        }
      } finally {
        contextArray = [];
        if (requestId === requestGenerationRef.current) {
          aiServiceRef.current = null;
        }
        if (
          isMountedRef.current &&
          requestId === requestGenerationRef.current
        ) {
          finishTurn();
        } else {
          cancelStreamRaf();
          streamContentRef.current.clear();
          streamReasoningRef.current.clear();
        }
      }
      })();
      runPromiseRef.current = run.then(
        () => undefined,
        () => undefined,
      );
      await run;
    },
    [appendStreamChunk, applyVisible, cancelStreamRaf, clearStreamDraft, finishTurn, persistMessage]
  );

  const handleRegenerate = useCallback(async () => {
    if (
      leavingRef.current
      || isProcessingRef.current
      || hydratingRef.current
      || !historyReadyRef.current
    ) {
      return;
    }

    const history = chatHistoryRef.current;
    if (history.length === 0) return;

    if (!isAIConfigured) {
      setError('Please configure AI settings first');
      return;
    }

    const lastUserIndex = history
      .map((m, i) => ({ ...m, originalIndex: i }))
      .reverse()
      .find(m => m.role === 'user');
    if (!lastUserIndex) return;

    const historyToKeep = history.slice(0, lastUserIndex.originalIndex + 1);
    const lastUserMessage = lastUserIndex.content;
    const dropped = history[lastUserIndex.originalIndex + 1];
    const fromSeq = dropped ? seqByIdRef.current.get(dropped.id) : undefined;

    chatHistoryRef.current = historyToKeep;
    pruneSeqById(seqByIdRef.current, historyToKeep.map((message) => message.id));
    setChatHistory(historyToKeep);
    if (fromSeq != null) {
      void chatHistoryService.deleteFrom(threadRef(), fromSeq);
    }

    await runAssistantTurn({
      question: lastUserMessage,
      historyForContext: historyToKeep.slice(0, -1),
    });
  }, [isAIConfigured, runAssistantTurn]);

  const handleAsk = useCallback(
    async (question: string, beforeSend?: () => void): Promise<boolean> => {
      if (
        leavingRef.current
        || isProcessingRef.current
        || hydratingRef.current
        || !historyReadyRef.current
      ) {
        return false;
      }

      if (!question.trim()) {
        const lastMessage = chatHistoryRef.current[chatHistoryRef.current.length - 1];
        if (
          lastMessage?.role === 'user' ||
          (lastMessage?.role === 'assistant' && !lastMessage.content.trim())
        ) {
          await handleRegenerate();
          return true;
        }
        return false;
      }

      if (!isAIConfigured) {
        setError('Please configure AI settings first');
        return false;
      }

      beforeSend?.();
      // Edit-and-send deletes first; let the older rows that delete pages back land before the new turn.
      const refill = refillRef.current;
      if (refill) {
        refillRef.current = null;
        await refill;
        if (leavingRef.current || isProcessingRef.current || hydratingRef.current) return false;
      }
      const trimmedQuestion = question.trim();
      const priorHistory = chatHistoryRef.current;
      const userMessage: ChatMessage = {
        id: generateMessageId(),
        role: 'user',
        content: trimmedQuestion,
        timestamp: Date.now(),
      };

      persistMessage(userMessage);
      const historyToKeep = applyVisible([...priorHistory, userMessage]);
      setChatHistory(historyToKeep);

      await runAssistantTurn({
        question: trimmedQuestion,
        historyForContext: priorHistory,
      });
      return true;
    },
    [isAIConfigured, applyVisible, handleRegenerate, persistMessage, runAssistantTurn]
  );

  useEffect(() => {
    isMountedRef.current = true;
    leavingRef.current = false;
    return () => {
      isMountedRef.current = false;
      leavingRef.current = true;
      releaseSessionRef.current('unmount');
    };
  }, []);

  return {
    chatHistory,
    isProcessing,
    error,
    isStreaming,
    streamingContent,
    streamingReasoning,
    handleAsk,
    handleRegenerate,
    handleNewChat,
    handleDeleteMessage,
    handleAbort,
    clearError,
    isAIConfigured,
    isHydrating,
    hasOlderMessages,
    handleLoadOlder,
  };
}

export default useAIChat;
