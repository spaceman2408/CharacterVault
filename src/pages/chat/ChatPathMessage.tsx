import React, { memo } from 'react';
import type { ChatStyle, VaultChatNode } from '../../db/characterTypes';
import { activeText, applyChatMacros, joinContinuation, messageContext, type MacroNames } from '../../services/chat';
import { ChatMessageItem, type RangeSpot } from './ChatMessageItem';
import type { ChatDraft, ChatSession } from './useChatSession';

export interface ChatMessageActions
  extends Pick<
    ChatSession,
    'setSwipe' | 'swipeNext' | 'switchBranch' | 'editMessage' | 'editAndRegenerate' | 'deleteMessage' | 'deleteSwipe' | 'setHidden' | 'branchFrom' | 'regenerate' | 'continueLast'
  > {
  /** Runs an action that writes at the end of the chat, keeping the view there. */
  runAtBottom: (action: () => Promise<void>) => void;
  openBranches: (parentId: string | null) => void;
  openGreetings: () => void;
  inspect: (nodeId: string) => void;
  summarizeFrom: (nodeId: string) => void;
  summarizeTo: (nodeId: string) => void;
}

interface ChatPathMessageProps {
  node: VaultChatNode;
  number: number;
  names: MacroNames;
  /** Set only on the message being swiped or continued. */
  draft: ChatDraft | null;
  isLast: boolean;
  /** Inside an opened summary: it can be read and edited, not rewritten or summarized again. */
  folded?: boolean;
  /** Where it sits in the range being picked for a summary. */
  rangeSpot?: RangeSpot;
  canEndRange?: boolean;
  hasChildren: boolean;
  siblingIndex: number;
  siblingCount: number;
  deleteCount?: number;
  thumbnail?: string;
  senderId?: string;
  style: ChatStyle;
  showReasoning: boolean;
  busy: boolean;
  editRequest?: number;
  quiet?: boolean;
  actions: ChatMessageActions;
}

/** One message of the visible path. Memoized: typing and streaming re-render the page, and a long chat can't redraw every message each time. Keep its props stable. */
export const ChatPathMessage = memo(function ChatPathMessage({
  node,
  number,
  names,
  draft,
  isLast,
  folded = false,
  rangeSpot,
  canEndRange = false,
  hasChildren,
  siblingIndex,
  siblingCount,
  deleteCount,
  thumbnail,
  senderId,
  style,
  showReasoning,
  busy,
  editRequest,
  quiet,
  actions,
}: ChatPathMessageProps): React.ReactElement {
  const isCharacter = node.role === 'character';
  const context = messageContext(node, names);
  const isGreeting = isCharacter && node.parentId === null;
  const isTip = isLast && !hasChildren && !folded;

  let display = activeText(node);
  let reasoning = node.reasoning?.[node.activeSwipe] ?? '';
  if (draft?.mode === 'swipe') {
    display = draft.text;
    reasoning = draft.reasoning;
  }
  if (draft?.mode === 'continue') {
    display = joinContinuation(display, draft.text);
    if (draft.reasoning) reasoning = reasoning ? `${reasoning}\n\n${draft.reasoning}` : draft.reasoning;
  }

  const swipeCount = node.swipes.length + (draft?.mode === 'swipe' ? 1 : 0);
  const showSwipes = isCharacter && isTip && (isGreeting ? node.swipes.length > 1 : true);

  return (
    <ChatMessageItem
      node={node}
      number={number}
      name={isCharacter ? context.char : context.user}
      thumbnail={thumbnail}
      senderId={senderId}
      style={style}
      text={applyChatMacros(display, context)}
      reasoning={showReasoning ? reasoning : undefined}
      stats={draft ? null : node.stats?.[node.activeSwipe]}
      rawText={activeText(node)}
      editRequest={editRequest}
      quiet={quiet}
      streaming={draft !== null}
      busy={busy}
      swipes={
        showSwipes
          ? {
              index: draft?.mode === 'swipe' ? swipeCount - 1 : node.activeSwipe,
              count: swipeCount,
              onPrev: () => void actions.setSwipe(node.id, node.activeSwipe - 1),
              onNext: () => actions.runAtBottom(() => actions.swipeNext(node.id)),
              canGenerateNext: !isGreeting,
              ...(isGreeting ? { onOpen: actions.openGreetings, openText: 'All greetings' } : {}),
            }
          : undefined
      }
      branches={
        siblingCount > 1
          ? {
              index: siblingIndex,
              count: siblingCount,
              onPrev: () => void actions.switchBranch(node.id, -1),
              onNext: () => void actions.switchBranch(node.id, 1),
              onOpen: () => actions.openBranches(node.parentId),
              openLabel: 'Show all branches',
            }
          : undefined
      }
      onEdit={(text, swipe) => void actions.editMessage(node.id, text, swipe)}
      onEditAndRegenerate={
        node.role === 'user' ? (text) => actions.runAtBottom(() => actions.editAndRegenerate(node.id, text)) : undefined
      }
      onDelete={() => void actions.deleteMessage(node.id)}
      deleteCount={deleteCount}
      onDeleteSwipe={
        isTip && isCharacter && !isGreeting && node.swipes.length > 1 ? () => void actions.deleteSwipe(node.id) : undefined
      }
      onToggleHidden={() => void actions.setHidden(node.id, !node.hidden)}
      onBranch={isLast ? undefined : () => void actions.branchFrom(node.id)}
      onRegenerate={isTip && isCharacter && !isGreeting ? () => actions.runAtBottom(actions.regenerate) : undefined}
      onContinue={isTip && isCharacter ? () => actions.runAtBottom(actions.continueLast) : undefined}
      onSummarizeFrom={folded ? undefined : () => actions.summarizeFrom(node.id)}
      onSummarizeTo={canEndRange ? () => actions.summarizeTo(node.id) : undefined}
      rangeSpot={rangeSpot}
      onInspect={isCharacter && !isGreeting ? () => actions.inspect(node.id) : undefined}
    />
  );
});
