import type { Character, ChatAuthorsNote, ChatPreset, VaultChatNode } from '../../db/characterTypes';
import { buildChatPromptParts, type ChatPromptResult } from './ChatPromptBuilder';
import { resolveChatWorldInfo, type ChatWorldInfoResult } from './chatWorldInfo';
import type { MacroNames } from './macros';

export type ChatGenerationMode = 'reply' | 'swipe' | 'continue' | 'impersonate';

export interface AssembledChatPrompt extends ChatPromptResult {
  mode: ChatGenerationMode;
  worldInfo: ChatWorldInfoResult | null;
  contextLength: number;
  maxTokens: number;
}

export interface AssembleChatPromptInput {
  mode: ChatGenerationMode;
  character: Pick<Character, 'data'>;
  /** The branch as shown, oldest first. */
  path: readonly VaultChatNode[];
  names: MacroNames;
  preset: ChatPreset;
  /** Persona description; the persona name is `names.user`. */
  persona?: string;
  authorsNote?: ChatAuthorsNote;
  random?: () => number;
}

export function assembleChatPrompt({
  mode,
  character,
  path,
  names,
  preset,
  persona = '',
  authorsNote,
  random,
}: AssembleChatPromptInput): AssembledChatPrompt {
  const promptPath = mode === 'swipe' ? path.slice(0, -1) : path;
  const worldInfo = resolveChatWorldInfo({
    character,
    path: promptPath,
    history: path,
    chatLength: mode === 'continue' ? path.length - 1 : promptPath.length,
    names,
    preset,
    persona,
    trigger: mode === 'reply' ? 'normal' : mode,
    random,
  });
  const nudge =
    mode === 'continue' ? preset.continuePrompt : mode === 'impersonate' ? preset.impersonatePrompt : undefined;
  const prompt = buildChatPromptParts({
    spec: character.data.spec,
    path: promptPath,
    names,
    preset,
    persona,
    worldInfo: worldInfo?.insertions,
    nudge,
    authorsNote,
  });
  return {
    ...prompt,
    mode,
    worldInfo,
    contextLength: preset.sampler.contextLength,
    maxTokens: preset.sampler.maxTokens,
  };
}
