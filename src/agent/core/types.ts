export interface ParsedAction {
  name: string;
  headers: Record<string, string>;
  body: string;
}

export interface ActionResult {
  ok: boolean;
  toolName: string;
  message: string;
}

export interface NativeToolCall {
  id: string;
  name: string;
  arguments: string;
  /** Echoed back as-is; Gemini puts the thought signature it requires on the next request here. */
  extraContent?: Record<string, unknown>;
}

export interface AgentToolSpec {
  name: string;
  description: string;
  parameters: Record<string, unknown>;
}

export interface AgentMessage {
  role: 'system' | 'user' | 'assistant' | 'tool';
  content: string | null;
  tool_calls?: NativeToolCall[];
  tool_call_id?: string;
  /** Thinking echoed on an in-run tool-call turn; DeepSeek and Kimi reject the next request without it. */
  reasoning_content?: string;
}

export type AgentDoneReason = 'complete' | 'max_turns' | 'abort' | 'error';

export type AgentEvent =
  | { type: 'assistant_text'; text: string; reasoning?: string }
  | { type: 'tool_start'; toolName: string; headers: Record<string, string> }
  | { type: 'tool_result'; result: ActionResult; action?: ParsedAction }
  | { type: 'error'; message: string }
  | { type: 'done'; reason: AgentDoneReason };

export type CompleterChunk = { content?: string; reasoning?: string };

export interface CompleterResult {
  content: string;
  reasoning?: string;
  finishReason?: string | null;
  toolCalls?: NativeToolCall[];
}

export type Completer = (
  messages: AgentMessage[],
  onChunk?: (chunk: CompleterChunk) => void,
) => Promise<CompleterResult>;

export interface AgentHost {
  readonly toolNames: readonly string[];
  readonly tools: readonly AgentToolSpec[];
  buildSystemPrompt(input: { extraChunks: string[] }): string;
  extraContextChunks(): Promise<string[]>;
  execute(action: ParsedAction): Promise<ActionResult>;
  /** Persist side effects once per run. No-op when nothing changed. */
  flush?(): Promise<void>;
  /** Called when the run is over, saved or not. */
  dispose?(): void;
}

export interface RunLoopOptions {
  host: AgentHost;
  complete: Completer;
  userMessage: string;
  history?: AgentMessage[];
  onEvent?: (event: AgentEvent) => void;
  onChunk?: (chunk: CompleterChunk) => void;
  /**
   * Live prompt for the next (or just-updated) completion. Do not retain the array.
   * `toolTokens` is the `toolTokens` option while the host has tools, else 0.
   */
  onPrompt?: (messages: readonly AgentMessage[], toolTokens: number) => void;
  isAborted?: () => boolean;
  maxTurns?: number;
  maxActionsPerTurn?: number;
  /** Input token budget for the live prompt. Unset disables pruning. */
  maxInputTokens?: number;
  /** Token estimator for budget pruning (e.g. estimatePromptTokens). */
  measurePrompt?: (messages: readonly AgentMessage[]) => number;
  /**
   * A message the user sent during the run, asked for after each step and, with `finishing`, when the
   * model is done. The run then goes on with it.
   */
  takeMessage?: (finishing: boolean) => string | null;
  /** Estimated size of the `tools` payload. Taken off `maxInputTokens`. */
  toolTokens?: number;
}

export interface RunLoopResult {
  reason: AgentDoneReason;
}
