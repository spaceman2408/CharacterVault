import { estimateTokens } from '../../services/AIService';
import type { AgentMessage } from '../core/types';

const MESSAGE_OVERHEAD_TOKENS = 6;

export function messageTokenText(message: AgentMessage): string {
  const parts: string[] = [];
  if (message.content) parts.push(message.content);
  if (message.reasoning_content) parts.push(message.reasoning_content);
  if (message.tool_calls?.length) parts.push(JSON.stringify(message.tool_calls));
  if (message.tool_call_id) parts.push(message.tool_call_id);
  return parts.join('\n');
}

export function estimatePromptTokens(messages: readonly AgentMessage[]): number {
  let tokens = 0;
  for (const message of messages) {
    tokens += estimateTokens(messageTokenText(message)) + MESSAGE_OVERHEAD_TOKENS;
  }
  return tokens;
}
