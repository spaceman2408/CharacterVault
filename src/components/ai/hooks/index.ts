/**
 * @fileoverview Barrel file for AI chat custom hooks.
 * @module components/ai/hooks
 */

export { useAutoScroll, type UseAutoScrollOptions, type UseAutoScrollReturn } from './useAutoScroll';
export {
  useAIChat,
  resolveContextAtCallTime,
  type UseAIChatOptions,
  type UseAIChatReturn,
} from './useAIChat';
export { useEditLastMessage } from './useEditLastMessage';
export { usePersistedDockOpen } from './usePersistedDockOpen';
export {
  usePersistedPanelWidth,
  type UsePersistedPanelWidthOptions,
  type UsePersistedPanelWidthReturn,
} from './usePersistedPanelWidth';
