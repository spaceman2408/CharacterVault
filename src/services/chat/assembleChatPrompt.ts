import type { VaultLorebook, Character, ChatAuthorsNote, ChatPreset, SamplerSettings, VaultChatNode } from '../../db/characterTypes';
import { buildChatPromptParts, type ChatPromptResult } from './ChatPromptBuilder';
import { characterNote } from './characterNote';
import { foldSummaries, isSummary } from './chatSummary';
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
  attached?: VaultLorebook[];
  character: Pick<Character, 'data'>;
  /** The branch as shown, oldest first. */
  path: readonly VaultChatNode[];
  names: MacroNames;
  preset: ChatPreset;
  /** The app's AI sampler: chat has none of its own. */
  sampler: SamplerSettings;
  /** Persona description; the persona name is `names.user`. */
  persona?: string;
  authorsNote?: ChatAuthorsNote;
  random?: () => number;
}

export function assembleChatPrompt({
  mode,
  character,
  attached,
  path,
  names,
  preset,
  sampler,
  persona = '',
  authorsNote,
  random,
}: AssembleChatPromptInput): AssembledChatPrompt {
  const promptPath = mode === 'swipe' ? path.slice(0, -1) : path;
  // A continue rewrites the last message, so the model has to see it even when hidden.
  const continued = mode === 'continue' ? promptPath.at(-1) : undefined;
  const sentPath = foldSummaries(promptPath).filter((item) => isSummary(item) || !item.hidden || item === continued);
  const worldInfo = resolveChatWorldInfo({
    character,
    attached,
    path: sentPath,
    history: path,
    chatLength: mode === 'continue' ? path.length - 1 : promptPath.length,
    names,
    preset,
    contextLength: sampler.contextLength,
    persona,
    trigger: mode === 'reply' ? 'normal' : mode,
    random,
  });
  const nudge =
    mode === 'continue' && preset.continueEnabled ? preset.continuePrompt
      : mode === 'impersonate' && preset.impersonateEnabled ? preset.impersonatePrompt
        : undefined;
  const prompt = buildChatPromptParts({
    spec: character.data.spec,
    path: sentPath,
    names,
    preset,
    sampler,
    persona,
    worldInfo: worldInfo?.insertions,
    nudge,
    authorsNote,
    characterNote: characterNote(character),
  });
  return {
    ...prompt,
    mode,
    worldInfo,
    contextLength: sampler.contextLength,
    maxTokens: sampler.maxTokens,
  };
}
