import { v4 as uuidv4 } from 'uuid';
import { characterDb } from '../../db';
import type {
  CharacterWithoutImage,
  ChatAuthorsNote,
  StoredChatResponseStats,
  VaultChat,
  VaultChatNode,
  VaultChatRole,
} from '../../db/characterTypes';
import { clearUnsentText } from '../../utils/chatUnsentText';
import { startsBranch, unmarkedBranches } from './chatBranches';
import { buildChatTree, greetingsFromSpec, moveLeaf, restoredLeafState, type ChatLeafState } from './chatTree';
import { normalizeChatSettings } from './chatPresets';
import { DEFAULT_USER_NAME, messageSnippet, personaName, type MacroNames } from './macros';

export interface ChatPreview extends VaultChat {
  /** Messages on every branch. */
  messageCount: number;
  /** The chat's own persona, else the one its latest message was written with. */
  persona?: string;
  preview?: { speaker: string; text: string };
}

export interface LoadedChat {
  chat: VaultChat;
  nodes: VaultChatNode[];
}

/** The chat opened last, or the first one when none has been opened. */
export function lastOpenedChat<T extends VaultChat>(chats: readonly T[]): T | undefined {
  let latest = chats[0];
  for (const chat of chats) {
    if ((chat.lastOpenedAt ?? '') > (latest.lastOpenedAt ?? '')) latest = chat;
  }
  return latest;
}

/** One past the highest "Chat N" in use, so a deleted chat's number can't repeat a later one. */
export function nextChatTitle(chats: readonly Pick<VaultChat, 'title'>[]): string {
  const numbers = chats.map((chat) => Number(/^Chat (\d+)$/.exec(chat.title)?.[1] ?? 0));
  return `Chat ${Math.max(0, ...numbers) + 1}`;
}

/** A name from the first message you send, or undefined when the chat should keep the one it has. */
export function firstMessageTitle(
  chat: Pick<VaultChat, 'title'>,
  before: readonly VaultChatNode[],
  message: VaultChatNode,
  names: MacroNames,
): string | undefined {
  if (!/^Chat \d+$/.test(chat.title) || before.some((node) => node.role === 'user')) return undefined;
  const text = [...messageSnippet(message, names)];
  const title = text.length > 50 ? `${text.slice(0, 50).join('').replace(/\s+\S*$/, '')}…` : text.join('');
  return title || undefined;
}

async function currentIdentity() {
  const settings = await characterDb.settings.get('app-settings');
  const { persona, personaLibrary } = normalizeChatSettings(settings?.chat);
  return { userName: personaName(persona), personaId: personaLibrary.activeId };
}

export class ChatService {
  async listChats(characterId: string): Promise<VaultChat[]> {
    const chats = await characterDb.chats.where('characterId').equals(characterId).toArray();
    return chats.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  }

  async listChatPreviews(characterId: string, characterName: string): Promise<ChatPreview[]> {
    const chats = await this.listChats(characterId);
    const ids = chats.flatMap(chat => chat.activeLeafId ? [chat.activeLeafId] : []);
    const [leaves, counts, settings] = await Promise.all([
      characterDb.chatNodes.bulkGet(ids),
      Promise.all(chats.map(chat => characterDb.chatNodes.where('chatId').equals(chat.id).count())),
      chats.some(chat => chat.personaId) ? characterDb.settings.get('app-settings') : undefined,
    ]);
    const personas = new Map(
      settings ? normalizeChatSettings(settings.chat).personaLibrary.items.map(item => [item.id, personaName(item)]) : [],
    );
    const previews = new Map<string, ChatPreview['preview']>();
    const writtenAs = new Map<string, string | undefined>();
    for (const node of leaves) {
      if (!node) continue;
      writtenAs.set(node.id, node.userName);
      const user = node.userName || DEFAULT_USER_NAME;
      const text = messageSnippet(node, { char: characterName, user });
      if (!text) continue;
      previews.set(node.id, {
        speaker: node.role === 'user' ? user : characterName,
        text: text.length > 320 ? text.slice(0, 320) + '…' : text,
      });
    }
    return chats.map((chat, index) => ({
      ...chat,
      messageCount: counts[index],
      persona: (chat.personaId && personas.get(chat.personaId)) || (chat.activeLeafId ? writtenAs.get(chat.activeLeafId) : undefined),
      preview: chat.activeLeafId ? previews.get(chat.activeLeafId) : undefined,
    }));
  }

  async lastChatId(characterId: string): Promise<string | undefined> {
    return lastOpenedChat(await this.listChats(characterId))?.id;
  }

  async createChat(character: CharacterWithoutImage): Promise<VaultChat> {
    const now = new Date().toISOString();
    const existing = await characterDb.chats.where('characterId').equals(character.id).toArray();
    const chat: VaultChat = {
      id: uuidv4(),
      characterId: character.id,
      title: nextChatTitle(existing),
      activeLeafId: null,
      createdAt: now,
      updatedAt: now,
    };
    const greetings = greetingsFromSpec(character.data.spec);
    const greetingUser = greetings.length ? (await currentIdentity()).userName : undefined;
    await characterDb.transaction('rw', [characterDb.chats, characterDb.chatNodes], async () => {
      if (greetings.length > 0) {
        const root: VaultChatNode = {
          id: uuidv4(),
          chatId: chat.id,
          parentId: null,
          role: 'character',
          userName: greetingUser,
          swipes: greetings,
          activeSwipe: 0,
          createdAt: now,
        };
        Object.assign(chat, moveLeaf(chat, root.id, { now }));
        await characterDb.chatNodes.add(root);
      }
      await characterDb.chats.add(chat);
    });
    return chat;
  }

  async loadChat(chatId: string): Promise<LoadedChat | null> {
    const chat = await characterDb.chats.get(chatId);
    if (!chat) return null;
    const lastOpenedAt = new Date().toISOString();
    const nodes = await characterDb.chatNodes.where('chatId').equals(chatId).toArray();
    const unmarked = new Set(unmarkedBranches(buildChatTree(nodes)));
    if (unmarked.size > 0) {
      await characterDb.chatNodes.bulkUpdate([...unmarked].map((key) => ({ key, changes: { branch: {} } })));
    }
    await characterDb.chats.update(chatId, { lastOpenedAt });
    return {
      chat: { ...chat, lastOpenedAt },
      nodes: unmarked.size > 0 ? nodes.map((node) => (unmarked.has(node.id) ? { ...node, branch: {} } : node)) : nodes,
    };
  }

  /** The chat as saved now, or null when that is what is already shown (or it is gone). */
  async loadChanges(shown: LoadedChat): Promise<LoadedChat | null> {
    const [chat, nodes] = await Promise.all([
      characterDb.chats.get(shown.chat.id),
      characterDb.chatNodes.where('chatId').equals(shown.chat.id).toArray(),
    ]);
    if (!chat) return null;
    const latest = { chat, nodes };
    return snapshot(latest) === snapshot(shown) ? null : latest;
  }

  async renameChat(chatId: string, title: string): Promise<void> {
    const trimmed = title.trim();
    if (!trimmed) return;
    await characterDb.chats.update(chatId, { title: trimmed });
  }

  /** An empty name goes back to the first line. Null when the branch is gone. */
  async renameBranch(nodeId: string, name: string): Promise<VaultChatNode | null> {
    const trimmed = name.trim();
    const branch = trimmed ? { name: trimmed } : {};
    await characterDb.chatNodes.update(nodeId, { branch });
    return (await characterDb.chatNodes.get(nodeId)) ?? null;
  }

  async setAuthorsNote(chatId: string, authorsNote: ChatAuthorsNote): Promise<void> {
    await characterDb.chats.update(chatId, { authorsNote, updatedAt: new Date().toISOString() });
  }

  async putOffSummary(chatId: string, nodeId: string): Promise<void> {
    await characterDb.chats.update(chatId, { summaryPutOffAt: nodeId });
  }

  async setPersona(chatId: string, personaId: string | undefined): Promise<void> {
    await characterDb.chats.update(chatId, { personaId, updatedAt: new Date().toISOString() });
  }

  async setGreetingUser(nodeId: string, userName: string): Promise<void> {
    await characterDb.chatNodes.update(nodeId, { userName });
  }

  async deleteChat(chatId: string): Promise<void> {
    await this.deleteChats([chatId]);
  }

  async deleteChats(chatIds: string[]): Promise<void> {
    if (!chatIds.length) return;
    await characterDb.transaction('rw', [characterDb.chats, characterDb.chatNodes], async () => {
      await characterDb.chatNodes.where('chatId').anyOf(chatIds).delete();
      await characterDb.chats.bulkDelete(chatIds);
    });
    clearUnsentText(chatIds);
  }

  /** Null, with nothing saved, when the chat or the message it follows is gone. */
  async addNode(
    chatId: string,
    parentId: string | null,
    role: VaultChatRole,
    text: string,
    extras: SwipeExtras & Pick<VaultChatNode, 'userName' | 'personaId'> = {},
  ): Promise<VaultChatNode | null> {
    const identity = extras.userName ? extras : await currentIdentity();
    const now = new Date().toISOString();
    const node: VaultChatNode = {
      id: uuidv4(),
      chatId,
      parentId,
      role,
      userName: identity.userName,
      ...(role === 'user' ? { personaId: identity.personaId } : {}),
      swipes: [text],
      activeSwipe: 0,
      ...(extras.activations?.length ? { activations: [extras.activations] } : {}),
      ...(extras.reasoning?.trim() ? { reasoning: [extras.reasoning] } : {}),
      ...(extras.stats ? { stats: [extras.stats] } : {}),
      createdAt: now,
    };
    return characterDb.transaction('rw', [characterDb.chats, characterDb.chatNodes], async () => {
      if (parentId !== null && !(await characterDb.chatNodes.get(parentId))) return null;
      if (!(await this.updateLeaf(chatId, node.id, { now }, { updatedAt: now }))) return null;
      const others = await characterDb.chatNodes.where('chatId').equals(chatId).toArray();
      if (others.some((other) => other.parentId === parentId && !startsBranch(other))) node.branch = {};
      await characterDb.chatNodes.add(node);
      return node;
    });
  }

  async setActiveSwipe(nodeId: string, index: number): Promise<void> {
    await characterDb.chatNodes.update(nodeId, { activeSwipe: index });
  }

  /** `jump` marks a move to another branch, which "Back to previous branch" can undo. */
  async setActiveLeaf(chatId: string, leafId: string | null, jump = false): Promise<ChatLeafState | null> {
    return characterDb.transaction('rw', characterDb.chats, () => this.updateLeaf(chatId, leafId, { jump }));
  }

  private async updateLeaf(
    chatId: string,
    leafId: string | null,
    options: Parameters<typeof moveLeaf>[2],
    extra: Partial<VaultChat> = {},
  ): Promise<ChatLeafState | null> {
    const chat = await characterDb.chats.get(chatId);
    if (!chat) return null;
    const next = moveLeaf(chat, leafId, options);
    await characterDb.chats.update(chatId, { ...next, ...extra });
    return next;
  }

  private async patchNode(
    nodeId: string,
    change: (
      node: VaultChatNode,
    ) => Partial<Pick<VaultChatNode, 'swipes' | 'activeSwipe' | 'edited' | 'activations' | 'reasoning' | 'hidden' | 'summary'>> | null,
  ): Promise<VaultChatNode | null> {
    return characterDb.transaction('rw', [characterDb.chats, characterDb.chatNodes], async () => {
      const node = await characterDb.chatNodes.get(nodeId);
      if (!node) return null;
      const patch = change(node);
      if (!patch) return node;
      await characterDb.chatNodes.update(nodeId, patch);
      await characterDb.chats.update(node.chatId, { updatedAt: new Date().toISOString() });
      return { ...node, ...patch };
    });
  }

  addSwipe(nodeId: string, text: string, extras: SwipeExtras = {}): Promise<VaultChatNode | null> {
    return this.patchNode(nodeId, (node) => ({
      swipes: [...node.swipes, text],
      activeSwipe: node.swipes.length,
      activations: withActivations(node, node.swipes.length, extras.activations ?? []),
      reasoning: withReasoning(node, node.swipes.length, extras.reasoning ?? ''),
      stats: withSwipeValue(node.stats, node.swipes.length + 1, node.swipes.length, extras.stats ?? null),
    }));
  }

  /**
   * Writes a swipe over with another, extras included, and shows it. Null when the message is gone
   * or, given `expected`, when the swipe no longer reads that.
   */
  replaceSwipe(nodeId: string, index: number, text: string, extras: SwipeExtras = {}, expected?: string): Promise<VaultChatNode | null> {
    let found = false;
    return this.patchNode(nodeId, (node) => {
      if (index < 0 || index >= node.swipes.length || (expected !== undefined && node.swipes[index] !== expected)) return null;
      found = true;
      return {
        swipes: node.swipes.map((swipe, i) => (i === index ? text : swipe)),
        activeSwipe: index,
        activations: withActivations(node, index, extras.activations ?? []),
        reasoning: withReasoning(node, index, extras.reasoning ?? ''),
        stats: withSwipeValue(node.stats, node.swipes.length, index, extras.stats ?? null),
      };
    }).then((node) => (found ? node : null));
  }

  /** Extras are added to what the swipe already recorded (a continued message). */
  setSwipeText(nodeId: string, index: number, text: string, extras: SwipeExtras = {}): Promise<VaultChatNode | null> {
    return this.patchNode(nodeId, (node) => {
      if (index < 0 || index >= node.swipes.length) return null;
      const swipes = node.swipes.slice();
      swipes[index] = text;
      const patch: Partial<VaultChatNode> = { swipes, edited: true };
      if (extras.activations?.length) {
        const merged = [...new Set([...(node.activations?.[index] ?? []), ...extras.activations])];
        patch.activations = withActivations(node, index, merged);
      }
      if (extras.reasoning?.trim()) {
        const before = node.reasoning?.[index]?.trim();
        patch.reasoning = withReasoning(node, index, before ? `${before}\n\n${extras.reasoning}` : extras.reasoning);
      }
      if (extras.stats) patch.stats = withSwipeValue(node.stats, node.swipes.length, index, extras.stats);
      return patch;
    });
  }

  setHidden(nodeId: string, hidden: boolean): Promise<VaultChatNode | null> {
    return this.patchNode(nodeId, () => ({ hidden }));
  }

  /** Undefined brings the originals back. */
  setSummary(nodeId: string, summary: VaultChatNode['summary']): Promise<VaultChatNode | null> {
    return this.patchNode(nodeId, () => ({ summary }));
  }

  deleteSwipe(nodeId: string, index: number): Promise<VaultChatNode | null> {
    return this.patchNode(nodeId, (node) => {
      if (node.swipes.length <= 1 || index < 0 || index >= node.swipes.length) return null;
      const swipes = node.swipes.filter((_, i) => i !== index);
      const patch: Partial<VaultChatNode> = { swipes, activeSwipe: Math.min(index, swipes.length - 1) };
      if (node.activations) patch.activations = node.activations.filter((_, i) => i !== index);
      if (node.reasoning) patch.reasoning = node.reasoning.filter((_, i) => i !== index);
      if (node.stats) patch.stats = node.stats.filter((_, i) => i !== index);
      return patch;
    });
  }

  /** Undoes `deleteSwipe`, given the message from before it. Swipes written since are kept. */
  restoreSwipe(before: VaultChatNode): Promise<VaultChatNode | null> {
    const from = before.activeSwipe;
    return this.patchNode(before.id, (node) => {
      const length = node.swipes.length;
      const index = Math.min(from, length);
      return {
        swipes: [...node.swipes.slice(0, index), before.swipes[from], ...node.swipes.slice(index)],
        activeSwipe: index,
        activations: withInserted(node.activations, length, index, before.activations?.[from]),
        reasoning: withInserted(node.reasoning, length, index, before.reasoning?.[from]),
        stats: withInserted(node.stats, length, index, before.stats?.[from]),
      };
    });
  }

  async deleteNodes(chatId: string, ids: string[], nextLeafId: string | null): Promise<ChatLeafState | null> {
    return characterDb.transaction('rw', [characterDb.chats, characterDb.chatNodes], async () => {
      await characterDb.chatNodes.bulkDelete(ids);
      const now = new Date().toISOString();
      return this.updateLeaf(chatId, nextLeafId, { removed: new Set(ids), now }, { updatedAt: now });
    });
  }

  /** Undoes `deleteNodes`: the messages return and the chat goes back to where it was, unless told to stay. */
  async restoreNodes(chatId: string, nodes: VaultChatNode[], before: ChatLeafState, stay = false): Promise<ChatLeafState | null> {
    return characterDb.transaction('rw', [characterDb.chats, characterDb.chatNodes], async () => {
      const chat = await characterDb.chats.get(chatId);
      if (!chat) return null;
      const state = restoredLeafState(chat, before, stay);
      await characterDb.chatNodes.bulkPut(nodes);
      await characterDb.chats.update(chatId, { ...state, updatedAt: new Date().toISOString() });
      return state;
    });
  }

  /** Keeps an untouched opening message in step with the card's current greetings. */
  async syncGreetings(root: VaultChatNode, greetings: string[]): Promise<VaultChatNode | null> {
    if (greetings.length === 0 || root.edited) return null;
    const same =
      greetings.length === root.swipes.length && greetings.every((g, i) => g === root.swipes[i]);
    if (same) return null;
    const activeSwipe = Math.min(root.activeSwipe, greetings.length - 1);
    await characterDb.chatNodes.update(root.id, { swipes: greetings, activeSwipe });
    return { ...root, swipes: greetings, activeSwipe };
  }
}

export interface SwipeExtras {
  activations?: string[];
  reasoning?: string;
  /** Replaces the swipe's stats: a continued message shows its latest request. */
  stats?: StoredChatResponseStats;
}

function snapshot({ chat, nodes }: LoadedChat): string {
  return JSON.stringify([
    { ...chat, lastOpenedAt: undefined },
    [...nodes].sort((a, b) => a.id.localeCompare(b.id)),
  ]);
}

function withSwipeValue<T>(list: (T | null)[] | undefined, length: number, index: number, value: T | null): (T | null)[] {
  const next: (T | null)[] = Array.from({ length: Math.max(length, index + 1) }, (_, i) => list?.[i] ?? null);
  next[index] = value;
  return next;
}

function withInserted<T>(list: (T | null)[] | undefined, length: number, index: number, value: T | null | undefined): (T | null)[] {
  const next = Array.from({ length }, (_, i) => list?.[i] ?? null);
  next.splice(index, 0, value ?? null);
  return next;
}

function withReasoning(node: VaultChatNode, index: number, text: string): (string | null)[] {
  const list = Array.from({ length: Math.max(node.swipes.length, index + 1) }, (_, i) => node.reasoning?.[i] ?? null);
  list[index] = text.trim() ? text : null;
  return list;
}

function withActivations(node: VaultChatNode, index: number, keys: string[]): (string[] | null)[] {
  const list = Array.from({ length: Math.max(node.swipes.length, index + 1) }, (_, i) => node.activations?.[i] ?? null);
  list[index] = keys.length > 0 ? keys : null;
  return list;
}

export const chatService = new ChatService();
