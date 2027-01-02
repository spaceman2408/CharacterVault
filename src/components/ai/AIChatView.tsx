import React, { useId, useState, useRef, useCallback, useEffect, useLayoutEffect, type ReactNode } from 'react';
import {
  MessageSquare,
  MessageSquarePlus,
  X,
  Sparkles,
  Loader2,
  AlertCircle,
  Square,
  Send,
  Layers,
  RotateCcw,
} from 'lucide-react';
import { StreamingText } from './StreamingText';
import type { ChatMessage, QueuedMessage, SetComposerText } from './types';
import { QueuedBubble } from './QueuedBubble';
import { composerDraft, useComposerDraft } from './composerDrafts';
import { ChatMessage as ChatMessageComponent, FoldedText } from './components';
import { useAutoScroll } from './hooks';
import { canRetryEmptySend, lastUserMessageIndex } from './utils';
import { findMentionRanges, useComposerMentions, type ComposerMention } from './composerMentions';
import { MentionHighlights } from './MentionHighlights';
import { CHAT_UI_HARD_WINDOW } from '../../services/ChatHistoryService';
import { ConfirmDialog } from '../ui/ConfirmDialog';
import { isImeComposing } from '../../utils/imeComposing';

export interface AIChatViewProps {
  /** Keeps unsent text under this key while the chat is closed (`composerKey`). */
  draftKey?: string;
  title: string;
  emptyTitle: string;
  emptyBody: ReactNode;
  placeholder: string;
  contextLabels: string[];
  contextEmptyHint: string;
  composerHint?: string;
  composerDisabled?: boolean;
  composerDisabledPlaceholder?: string;
  composerDisabledHint?: string;
  newChatWarning?: string;
  /** Replaces the chat icon at the left of the header, e.g. the Orion / Agent switch. */
  headerLeading?: ReactNode;
  headerActions?: ReactNode;
  showReasoning?: boolean;
  showRegenerate?: boolean;
  chatHistory: ChatMessage[];
  isProcessing: boolean;
  error: string | null;
  isStreaming: boolean;
  streamingContent: string;
  streamingReasoning: string;
  /** Resolve false when nothing was sent; the composer then gets its text back. */
  handleAsk: (question: string) => Promise<boolean | void>;
  handleRegenerate: () => Promise<void>;
  handleNewChat: () => void;
  handleDeleteMessage: (messageId: string) => void;
  handleAbort: () => void;
  /** Pass when `handleAsk` also takes messages while processing. They wait here until they are sent. */
  queue?: {
    message: QueuedMessage | null;
    sendNow: () => void;
    /** Removes the message and returns its text. */
    takeBack: () => string;
  };
  clearError: () => void;
  onClose?: () => void;
  isHydrating?: boolean;
  hasOlderMessages?: boolean;
  onLoadOlder?: () => void | Promise<void>;
  /** One-shot starter prompts in the empty state; clicking one sends it. */
  onSuggestion?: (text: string) => void;
  emptySuggestions?: readonly string[];
  renderMessage?: (
    message: ChatMessage,
    index: number,
    setComposerText: SetComposerText,
  ) => ReactNode;
  renderAfterMessage?: (message: ChatMessage) => ReactNode;
  /** Typing `@` in the composer lists these; picking one inserts `@label` as plain text. */
  mentionOptions?: () => ComposerMention[];
  showStreamDraft?: boolean;
  processingIndicator?: ReactNode;
  contextUsage?: {
    tokens: number;
    limit: number;
    percentage: number;
    status: 'good' | 'warning' | 'danger';
  };
}

const composerButtonClass =
  'shrink-0 h-10 w-10 flex items-center justify-center rounded-xl transition-all disabled:opacity-40 disabled:pointer-events-none';

function fitComposerHeight(input: HTMLTextAreaElement): void {
  input.style.height = 'auto';
  input.style.height = `${Math.min(input.scrollHeight, 160)}px`;
}

export function AIChatView({
  draftKey,
  title,
  emptyTitle,
  emptyBody,
  placeholder,
  contextLabels,
  contextEmptyHint,
  composerHint = 'Enter to send · Shift+Enter for a new line',
  composerDisabled = false,
  composerDisabledPlaceholder,
  composerDisabledHint,
  newChatWarning,
  headerLeading,
  headerActions,
  showReasoning = true,
  showRegenerate = true,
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
  queue,
  clearError,
  onClose,
  isHydrating = false,
  hasOlderMessages = false,
  onLoadOlder,
  onSuggestion,
  emptySuggestions,
  renderMessage,
  renderAfterMessage,
  mentionOptions,
  showStreamDraft = true,
  processingIndicator,
  contextUsage,
}: AIChatViewProps): React.ReactElement {
  const ownKey = useId();
  const textKey = draftKey ?? ownKey;
  const [askQuestion, setAskQuestion] = useComposerDraft(textKey);
  const [composerTextRequest, setComposerTextRequest] = useState(0);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const [contextExpanded, setContextExpanded] = useState(true);
  const [isConfirmingNewChat, setIsConfirmingNewChat] = useState(false);

  const { containerRef: chatContainerRef } = useAutoScroll({
    isStreaming,
    followKey: chatHistory[lastUserMessageIndex(chatHistory)]?.id,
    dependencies: [chatHistory, streamingContent, streamingReasoning, isProcessing],
  });

  const hasContext = contextLabels.length > 0;
  const contextSourceCount = contextLabels.length;
  const hasStreamDraft = Boolean(streamingContent || streamingReasoning);
  const effectivePlaceholder = composerDisabled
    ? (composerDisabledPlaceholder ?? placeholder)
    : placeholder;

  useLayoutEffect(() => {
    if (inputRef.current) fitComposerHeight(inputRef.current);
  }, [askQuestion]);
  // The panel opens from no width at all, where any text takes many lines.
  useEffect(() => {
    const input = inputRef.current;
    if (!input || typeof ResizeObserver === 'undefined') return;
    let width = input.clientWidth;
    const observer = new ResizeObserver(() => {
      if (input.clientWidth === width) return;
      width = input.clientWidth;
      fitComposerHeight(input);
    });
    observer.observe(input);
    return () => observer.disconnect();
  }, []);

  const focusComposer = useCallback(() => {
    inputRef.current?.focus();
  }, []);

  const setComposerText = useCallback<SetComposerText>((text) => {
    const replaced = composerDraft(textKey);
    setAskQuestion(text);
    setComposerTextRequest((count) => count + 1);
    return replaced;
  }, [setAskQuestion, textKey]);

  const mentions = useComposerMentions(
    askQuestion,
    setComposerText,
    inputRef,
    composerDisabled ? undefined : mentionOptions,
  );
  const mentionRanges =
    mentionOptions && !composerDisabled && askQuestion.includes('@')
      ? findMentionRanges(askQuestion, mentionOptions())
      : [];

  useLayoutEffect(() => {
    const input = inputRef.current;
    if (composerTextRequest === 0 || !input) return;
    input.focus();
  }, [composerTextRequest]);

  const canRetry = !composerDisabled && canRetryEmptySend(chatHistory, showRegenerate);
  const retriesOnSend = canRetry && !askQuestion.trim();
  const effectiveHint = composerDisabled
    ? (composerDisabledHint ?? composerHint)
    : isProcessing && queue ? 'Enter to queue · Esc to stop'
    : retriesOnSend && !isProcessing ? 'Send to try again' : composerHint;

  const handleRetry = async () => {
    const retry = handleRegenerate();
    focusComposer();
    await retry;
  };

  const handleSubmit = async () => {
    if (composerDisabled) return;
    if (!askQuestion.trim()) {
      if (canRetry && !isProcessing) await handleRetry();
      return;
    }

    const draft = askQuestion;
    setAskQuestion('');
    const ask = handleAsk(draft.trim());
    focusComposer();
    if ((await ask) === false) setComposerText(draft);
  };

  const canSend = !composerDisabled && (isProcessing ? !!queue && !!askQuestion.trim() : !!askQuestion.trim() || canRetry);

  return (
    <div className="h-full flex flex-col bg-bg border-l border-border animate-fade-in-slow">
      <div className="@container flex items-center justify-between gap-2 px-3 py-2.5 border-b border-border bg-muted/50 shrink-0">
        <div className="flex items-center gap-2 min-w-0">
          {headerLeading ?? <MessageSquare className="w-4 h-4 text-fg-muted shrink-0" />}
          <h2 className="font-semibold text-fg truncate text-sm">{title}</h2>
        </div>
        <div className="flex items-center gap-0.5 shrink-0">
          {headerActions}
          {!composerDisabled && (chatHistory.length > 0 || hasOlderMessages) && (
            <button
              type="button"
              onClick={() => setIsConfirmingNewChat(true)}
              className="p-1.5 text-fg-muted hover:text-accent hover:bg-accent-soft rounded-lg transition-colors"
              title="Start a new chat"
              aria-label="New chat"
            >
              <MessageSquarePlus className="w-4 h-4" />
            </button>
          )}
          {onClose && (
            <button
              type="button"
              onClick={onClose}
              className="p-1.5 text-fg-muted hover:text-accent hover:bg-accent-soft rounded-lg transition-colors"
              title="Close"
              aria-label="Close AI chat"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>
      </div>

      <div className="px-3 py-2 border-b border-border shrink-0">
        <button
          type="button"
          onClick={() => setContextExpanded((v) => !v)}
          className="w-full flex items-start gap-2 text-left rounded-lg hover:bg-hover/40 -mx-1 px-1 py-0.5 transition-colors"
          title={contextExpanded ? 'Collapse context details' : 'Expand context details'}
        >
          <Layers
            className={`w-3.5 h-3.5 mt-0.5 shrink-0 ${hasContext ? 'text-accent' : 'text-fg-subtle'}`}
          />
          <div className="min-w-0 flex-1">
            {hasContext ? (
              <>
                <p className="text-xs text-fg-muted">
                  <span className="font-medium text-fg">
                    {contextSourceCount} source{contextSourceCount === 1 ? '' : 's'}
                  </span>{' '}
                  in AI context
                </p>
                {contextExpanded && (
                  <div className="flex flex-wrap gap-1 mt-1.5">
                    {contextLabels.map((label) => (
                      <span
                        key={label}
                        className="inline-flex items-center px-1.5 py-0.5 rounded-md text-[11px] font-medium bg-accent-soft text-accent border border-accent/25"
                      >
                        {label}
                      </span>
                    ))}
                  </div>
                )}
              </>
            ) : (
              <p className="text-xs text-fg-subtle">{contextEmptyHint}</p>
            )}
            {contextUsage && (
              <div className="mt-2 space-y-1">
                <div className="flex items-center justify-between gap-2 text-[11px]">
                  <span className="text-fg-subtle">Context</span>
                  <span
                    className={`font-medium tabular-nums ${
                      contextUsage.status === 'good'
                        ? 'text-success'
                        : contextUsage.status === 'warning'
                          ? 'text-warning'
                          : 'text-danger'
                    }`}
                  >
                    {Math.round(contextUsage.percentage)}% · {contextUsage.tokens.toLocaleString()} /{' '}
                    {contextUsage.limit.toLocaleString()}
                  </span>
                </div>
                <div className="h-1.5 overflow-hidden rounded-full bg-hover">
                  <div
                    className={`h-full transition-all duration-300 ${
                      contextUsage.status === 'good'
                        ? 'bg-success'
                        : contextUsage.status === 'warning'
                          ? 'bg-warning'
                          : 'bg-danger'
                    }`}
                    style={{ width: `${contextUsage.percentage}%` }}
                  />
                </div>
              </div>
            )}
          </div>
        </button>
      </div>

      {error && (
        <div className="mx-3 mt-3 p-3 bg-danger-soft border border-danger/30 rounded-xl flex items-start gap-2 text-danger text-sm shrink-0">
          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
          <span className="flex-1 min-w-0">{error}</span>
          {canRetry && !isProcessing && (
            <button
              type="button"
              onClick={() => void handleRetry()}
              className="inline-flex items-center gap-1 px-1.5 py-0.5 -my-0.5 text-xs font-medium text-danger hover:bg-danger/10 rounded-md transition-colors"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              Retry
            </button>
          )}
          <button
            type="button"
            onClick={clearError}
            className="p-0.5 text-danger/70 hover:text-danger rounded transition-colors"
            title="Dismiss"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      <div
        ref={chatContainerRef}
        data-chat-scroll
        className="flex flex-1 min-h-0 flex-col gap-3 overflow-x-hidden overflow-y-auto px-3 py-3"
      >
        {isHydrating && chatHistory.length === 0 && (
          <div className="flex justify-center py-10">
            <Loader2 className="w-5 h-5 animate-spin text-fg-muted" />
          </div>
        )}

        {hasOlderMessages && onLoadOlder && chatHistory.length > 0
          && chatHistory.length < CHAT_UI_HARD_WINDOW && (
          <div className="flex justify-center">
            <button
              type="button"
              onClick={() => void onLoadOlder()}
              disabled={isProcessing}
              className="text-[11px] text-fg-subtle hover:text-accent px-2 py-1 rounded-lg hover:bg-accent-soft disabled:opacity-40 disabled:pointer-events-none transition-colors"
            >
              Load earlier messages
            </button>
          </div>
        )}

        {!isHydrating && chatHistory.length === 0 && (
          <div className="flex flex-col items-center text-center px-4 py-10 text-fg-subtle">
            <div className="w-12 h-12 rounded-full bg-muted flex items-center justify-center mb-3">
              <Sparkles className="w-6 h-6 opacity-60" />
            </div>
            <p className="text-sm font-medium text-fg">{emptyTitle}</p>
            <p className="text-xs mt-1.5 max-w-[16rem] leading-relaxed">{emptyBody}</p>
            {emptySuggestions && emptySuggestions.length > 0 && (
              <div className="flex flex-wrap justify-center gap-1.5 mt-4 max-w-[20rem]">
                {emptySuggestions.map((suggestion) => (
                  <button
                    key={suggestion}
                    type="button"
                    disabled={isProcessing || composerDisabled}
                    onClick={() => void (onSuggestion ?? handleAsk)(suggestion)}
                    className="inline-flex items-center px-2 py-1 rounded-lg text-[11px] font-medium border border-border-strong text-fg-muted hover:border-accent hover:text-accent hover:bg-accent-soft disabled:opacity-40 disabled:pointer-events-none transition-colors"
                  >
                    {suggestion}
                  </button>
                ))}
              </div>
            )}
          </div>
        )}

        {chatHistory.map((message, index) => {
          const rendered = renderMessage ? (
            renderMessage(message, index, setComposerText)
          ) : (
            <ChatMessageComponent
              message={message}
              messageIndex={index}
              chatHistoryLength={chatHistory.length}
              showReasoning={showReasoning}
              showRegenerate={showRegenerate}
              isProcessing={isProcessing}
              onRegenerate={handleRegenerate}
              onDelete={handleDeleteMessage}
            />
          );
          const after = renderAfterMessage?.(message);
          if (!rendered && !after) return null;
          return (
            <div key={message.id} className="space-y-1.5">
              {rendered}
              {after}
            </div>
          );
        })}

        {showStreamDraft && isStreaming && hasStreamDraft && (
          <div className="flex justify-start">
            <div className="max-w-[90%] bg-surface border border-border rounded-xl rounded-bl-md px-3 py-2 message-animate shadow-sm">
              {streamingReasoning && showReasoning && (
                <FoldedText label="Thinking" defaultOpen>
                  {streamingReasoning}
                </FoldedText>
              )}
              {streamingContent && (
                <div className="text-sm text-fg">
                  <StreamingText
                    content={streamingContent}
                    isStreaming={isStreaming}
                    showCursor={true}
                  />
                </div>
              )}
            </div>
          </div>
        )}

        {isProcessing && !(showStreamDraft && isStreaming && hasStreamDraft) &&
          (processingIndicator ?? (
            <div className="flex justify-start">
              <div className="bg-surface border border-border rounded-xl rounded-bl-md px-3 py-2 flex items-center gap-2 message-animate shadow-sm">
                <Loader2 className="w-4 h-4 animate-spin text-fg-muted" />
                <span className="text-sm text-fg-muted">Thinking…</span>
              </div>
            </div>
          ))}
      </div>

      <div className="p-3 border-t border-border bg-muted/50 shrink-0">
        {queue?.message && (
          <QueuedBubble
            message={queue.message}
            onSendNow={() => { queue.sendNow(); focusComposer(); }}
            onEdit={() => setComposerText([queue.takeBack(), askQuestion].filter((text) => text.trim()).join('\n\n'))}
            onRemove={() => { queue.takeBack(); focusComposer(); }}
          />
        )}
        <div className="relative flex items-end gap-2">
          {mentions.matches.length > 0 && (
            <ul
              role="listbox"
              aria-label="Mentions"
              className="absolute bottom-full left-0 right-12 z-10 mb-2 rounded-xl border border-border bg-surface py-1 shadow-lg"
            >
              {mentions.matches.map((option, index) => (
                <li
                  key={option.label}
                  role="option"
                  aria-selected={index === mentions.activeIndex}
                  onMouseDown={(e) => e.preventDefault()}
                  onMouseEnter={() => mentions.setActiveIndex(index)}
                  onClick={() => mentions.pick(option)}
                  className={`flex cursor-pointer items-baseline gap-2 px-3 py-1.5 text-sm ${
                    index === mentions.activeIndex ? 'bg-accent-soft text-accent' : 'text-fg'
                  }`}
                >
                  <span className="truncate">{option.label}</span>
                  {option.detail && (
                    <span className="ml-auto max-w-[50%] shrink-0 truncate text-[11px] text-fg-subtle">
                      {option.detail}
                    </span>
                  )}
                </li>
              ))}
            </ul>
          )}
          <div className="relative flex min-w-0 flex-1">
            <textarea
              ref={inputRef}
              value={askQuestion}
              onChange={(e) => {
                setAskQuestion(e.target.value);
                mentions.onInputChange(e.target);
              }}
              onSelect={(e) => mentions.trackCaret(e.currentTarget)}
              placeholder={effectivePlaceholder}
              rows={1}
              disabled={composerDisabled}
              aria-disabled={composerDisabled}
              title={composerDisabled ? effectiveHint : undefined}
              className="w-full px-3 py-2 text-sm border border-border-strong rounded-xl bg-surface text-fg placeholder:text-fg-subtle focus:outline-none focus:ring-2 focus:ring-accent/50 resize-none overflow-y-auto min-h-10 max-h-40 transition-all disabled:cursor-not-allowed disabled:opacity-60"
              onKeyDown={(e) => {
                if (isImeComposing(e)) return;
                if (mentions.handleKeyDown(e)) return;
                if (e.key === 'Escape' && isProcessing) {
                  e.preventDefault();
                  handleAbort();
                  return;
                }
                if (
                  e.key === 'Enter'
                  && !e.shiftKey
                  && canSend
                ) {
                  e.preventDefault();
                  void handleSubmit();
                }
              }}
            />
            <MentionHighlights inputRef={inputRef} text={askQuestion} ranges={mentionRanges} />
          </div>
          {isProcessing && (
            <button
              type="button"
              onClick={() => {
                handleAbort();
                focusComposer();
              }}
              className={`${composerButtonClass} bg-danger text-danger-fg hover:opacity-90`}
              title="Stop"
            >
              <Square className="w-4 h-4" />
            </button>
          )}
          {(!isProcessing || queue) && (
            <button
              type="button"
              onClick={() => void handleSubmit()}
              disabled={!canSend}
              className={`${composerButtonClass} bg-accent text-accent-fg hover:opacity-90 active:scale-[0.98]`}
              title={composerDisabled ? effectiveHint : isProcessing ? 'Queue message' : retriesOnSend ? 'Retry' : 'Send'}
            >
              <Send className="w-4 h-4" />
            </button>
          )}
        </div>
        <p className="mt-1.5 text-[11px] text-fg-subtle px-0.5">{effectiveHint}</p>
      </div>
      <ConfirmDialog
        open={isConfirmingNewChat}
        title="Start a new chat?"
        message="This clears the saved conversation for this panel."
        warning={newChatWarning}
        confirmLabel="New chat"
        onConfirm={() => {
          setIsConfirmingNewChat(false);
          handleNewChat();
        }}
        onCancel={() => setIsConfirmingNewChat(false)}
      />
    </div>
  );
}
