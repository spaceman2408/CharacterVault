import type { ChatOwnerType } from '../../db/characterTypes';

export type AgentToolTarget =
  | { type: 'field'; id: string }
  | { type: 'greeting'; index: number }
  | { type: 'entry'; id: number };

/** Another item of the vault. */
export interface VaultItemTarget {
  type: 'item';
  itemType: ChatOwnerType;
  id: string;
}

export interface AgentBusyAction {
  toolName: string;
  headers: Record<string, string>;
}

export interface AgentToolCallArgs {
  headers: Record<string, string>;
  body: string;
}

export interface AgentToolEvent {
  toolName: string;
  ok: boolean;
  message: string;
  target?: AgentToolTarget | VaultItemTarget;
  /** Arguments of a successful write, kept so later runs can be shown exactly what was sent. */
  call?: AgentToolCallArgs;
  /** The user turned this edit down in the review. */
  denied?: boolean;
}
