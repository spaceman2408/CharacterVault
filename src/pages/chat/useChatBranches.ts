import { useMemo } from 'react';
import type { VaultChat, VaultChatNode } from '../../db/characterTypes';
import { chatBranches, type ChatBranch, type ChatTree } from '../../services/chat';

/** What both views of a chat's branches show. */
export function useChatBranches(tree: ChatTree, path: readonly VaultChatNode[], chat: VaultChat | null): {
  list: ChatBranch[];
  current: ChatBranch | undefined;
  canGoBack: boolean;
} {
  const { list, byMessage } = useMemo(() => chatBranches(tree, chat?.leafVisits), [tree, chat?.leafVisits]);
  const currentId = path.at(-1)?.id;
  const previous = chat?.previousLeafId;
  return {
    list,
    current: currentId === undefined ? undefined : byMessage.get(currentId),
    canGoBack: !!previous && previous !== currentId && tree.byId.has(previous),
  };
}
