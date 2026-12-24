import type { VaultLorebook, Character, ChatPreset, VaultChatNode } from '../../db/characterTypes';
import { sameLorebookContent } from '../LorebookAttachmentService';
import { characterNote } from './characterNote';
import { isSummary, type ChatPathItem } from './chatSummary';
import { activeText } from './chatTree';
import { applyChatMacros, messageContext, type MacroContext, type MacroNames } from './macros';
import {
  buildInsertions,
  collectEntries,
  replayTimedEffects,
  scanWorldInfo,
  type ActivationEvent,
  type WorldInfoInsertions,
  type WorldInfoScanResult,
  type WorldInfoTrigger,
} from './worldInfo';

export interface ChatWorldInfoInput {
  attached?: VaultLorebook[];
  character: Pick<Character, 'data'>;
  /** The messages sent with this generation, oldest first. */
  path: readonly ChatPathItem[];
  /** Earlier nodes on the branch whose recorded activations still run timers (the path, plus a swiped node). */
  history?: readonly VaultChatNode[];
  /** Index of the message being written; defaults to the path length. A continue rewrites the last one. */
  chatLength?: number;
  names: MacroNames;
  preset: ChatPreset;
  contextLength: number;
  persona?: string;
  trigger: WorldInfoTrigger;
  /** Text typed to steer this generation; it can activate entries too. */
  guide?: string;
  random?: () => number;
}

export interface ChatWorldInfoResult {
  insertions: WorldInfoInsertions;
  scan: WorldInfoScanResult;
  /** Entries that newly activated, to record on the message being written. */
  fresh: string[];
}

export function activationEvents(path: readonly VaultChatNode[]): ActivationEvent[] {
  const events: ActivationEvent[] = [];
  path.forEach((node, index) => {
    const keys = node.activations?.[node.activeSwipe];
    if (keys?.length) events.push({ chatLength: index, keys });
  });
  return events;
}

export function resolveChatWorldInfo(input: ChatWorldInfoInput): ChatWorldInfoResult | null {
  const book = input.character.data.characterBook;
  const sources = (input.attached ?? [])
    .filter((item) => !book || !sameLorebookContent(book, item.book))
    .map(({ id, book }) => ({ sourceId: id, book }));
  if (book) sources.unshift({ sourceId: 'card', book });
  const entries = collectEntries(sources);
  if (entries.length === 0) return null;

  const spec = input.character.data.spec;
  const ctx: MacroContext = {
    ...input.names,
    description: spec.description ?? '',
    personality: spec.personality ?? '',
    scenario: spec.scenario ?? '',
    persona: input.persona ?? '',
    mesExamples: spec.mes_example ?? '',
  };
  const macro = (text: string) => applyChatMacros(text, ctx);

  const byKey = new Map(entries.map((entry) => [entry.key, entry]));
  const timed = replayTimedEffects(
    activationEvents(input.history ?? input.path.flatMap((item) => (isSummary(item) ? item.nodes : item))),
    byKey,
    input.chatLength ?? input.path.length,
  );

  const scan = scanWorldInfo({
    entries,
    messages: input.path.map((item) => {
      if (isSummary(item)) return { name: '', text: applyChatMacros(item.text, messageContext(item.node, ctx)) };
      const node = item;
      const context = messageContext(node, ctx);
      return {
        name: node.role === 'user' ? context.user : context.char,
        text: applyChatMacros(activeText(node), context),
      };
    }),
    settings: input.preset.worldInfo,
    contextLength: input.contextLength,
    trigger: input.trigger,
    guide: macro(input.guide ?? ''),
    timed,
    macro,
    random: input.random,
    matchTexts: {
      persona: macro(input.persona ?? ''),
      description: macro(spec.description ?? ''),
      personality: macro(spec.personality ?? ''),
      scenario: macro(spec.scenario ?? ''),
      creatorNotes: macro(spec.creator_notes ?? ''),
      depthPrompt: macro(characterNote(input.character).text),
    },
  });

  return {
    insertions: buildInsertions(scan.activated),
    scan,
    fresh: scan.activated.filter((a) => a.fresh).map((a) => a.entry.key),
  };
}
