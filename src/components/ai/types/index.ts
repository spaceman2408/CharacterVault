/**
 * @fileoverview Type definitions for AI chat components.
 * @module components/ai/types
 */

import type { ReactNode } from 'react';
import type {
  AgentRunUsage,
  StoredChatResponseStats,
  SamplerSettings,
  AIConfig,
  PromptSettings,
  ChatOwnerType,
  ChatPanel,
} from '../../../db/characterTypes';

export interface ResponseStats {
  costs?: StoredChatResponseStats['costs'];
  agentRun?: AgentRunUsage;
  ttft?: number;
  tokensPerSecond?: number;
  modelId?: string;
  providerId?: string;
  /** Input tokens the host reported for the request(s) behind this message. */
  promptTokens?: number;
  /** How many of those the host read from its prompt cache. Unset when the host does not say. */
  cachedTokens?: number;
  outputTokens?: number;
  reasoningTokens?: number;
}

export interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  reasoning?: string;
  timestamp: number;
  stats?: ResponseStats;
  suppressInitialAnimation?: boolean;
  /** Sent while the agent worked, so it is part of the run before it. */
  midRun?: boolean;
}

export interface QueuedMessage {
  text: string;
  /** Goes in after the current step instead of when the agent is done. */
  now: boolean;
}

export interface SelectionInfo {
  from: number;
  to: number;
  text: string;
}

export interface AIChatPanelProps {
  selectedText: string;
  contextEntryIds: string[];
  /** When true, vault-local custom context is enabled for this character */
  customContextIncluded?: boolean;
  aiConfig: AIConfig;
  samplerSettings: SamplerSettings;
  promptSettings: PromptSettings;
  onComplete: (result: string, operation: 'ask', originalSelectedText: string) => void;
  getContextContent?: (entryIds: string[]) => Promise<string[]>;
  onReplaceSelectedText?: (text: string, selection: SelectionInfo | null) => void;
  getEditorSelection?: () => SelectionInfo | null;
  activeSection?: string | null;
  onClose?: () => void;
  isMobile?: boolean;
  headerLeading?: ReactNode;
  headerActions?: ReactNode;
  chatOwnerType: ChatOwnerType;
  chatOwnerId: string;
  chatPanel?: ChatPanel;
}

export interface StreamingChunk {
  content?: string;
  reasoning?: string;
}

export interface ConversationMessage {
  role: 'user' | 'assistant';
  content: string;
}

/** Fills the composer and returns the text it replaced. */
export type SetComposerText = (text: string) => string;
