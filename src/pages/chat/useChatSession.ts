import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { characterDb } from '../../db/CharacterDatabase';
import type {
  CharacterWithoutImage,
  ChatAuthorsNote,
  ChatPreset,
  ChatStyle,
  ChatTextSize,
  ChatWidth,
  RequestCost,
  AIConfig,
  RoleplayHighlightSettings,
  SamplerSettings,
  StoredChatResponseStats,
  VaultChat,
  VaultChatNode,
} from '../../db/characterTypes';
import {
  DEFAULT_GUIDE_PROMPT,
  DEFAULT_PERSON_PROMPTS,
  DEFAULT_SETTINGS,
  DEFAULT_SUMMARY_PROMPT,
  normalizeRoleplayHighlight,
} from '../../db/characterTypes';
import { computeResponseStats } from '../../components/ai/utils';
import { AIService } from '../../services/AIService';
import { applyModelBinding } from '../../services/resolveOperationConfig';
import { characterSettingsService } from '../../services/CharacterSettingsService';
import { chatPersona } from '../../services/chat/personaLibrary';
import { usePersonaThumbnails } from '../../hooks/usePersonaThumbnails';
import { loadAttachedBooks, portraitIdsFor, type ChatOpening } from './chatOpening';
import {
  activeChatPreset,
  activeText,
  assembleChatPrompt,
  buildChatTree,
  buildSummaryRequest,
  chatBranches,
  chatService,
  childrenOf,
  foldSummaries,
  greetingsFromSpec,
  greetingForPersona,
  isSummary,
  joinContinuation,
  moveLeaf,
  firstMessageTitle,
  normalizeChatSettings,
  personaName,
  readSummaryReply,
  rememberedLeaf,
  resolveActivePath,
  subtreeIds,
  suggestRange,
  summarizePrompt,
  type AssembledChatPrompt,
  type ChatLeafState,
  type ChatPathItem,
  type ChatGenerationMode,
  type ChatTree,
  type SuggestedRange,
} from '../../services/chat';

export type GenerationMode = ChatGenerationMode;

/** Regenerate writes over the swipe being shown; swipe adds one. */
export type GuideMode = 'reply' | 'swipe' | 'regenerate';

export interface SentPrompt extends AssembledChatPrompt {
  sentAt: string;
}

export interface ChatDraft {
  mode: GenerationMode;
  /** The message being swiped or continued. */
  nodeId: string | null;
  text: string;
  reasoning: string;
  /** A swipe that takes the place of the one being shown. */
  replaces?: boolean;
}

export interface SummaryDraft {
  startId: string;
  endId: string;
  text: string;
  reasoning: string;
}

interface DeletedMessages {
  nodes: VaultChatNode[];
  before: ChatLeafState;
  /** The chat was somewhere else, so undoing must not move it. */
  elsewhere?: boolean;
}

interface ReplacedSwipe {
  /** The message before it changed. */
  node: VaultChatNode;
  text: string;
}

export interface ChatSession {
  chat: VaultChat | null;
  notFound: boolean;
  tree: ChatTree;
  path: VaultChatNode[];
  /** The path as shown and sent: summaries in place of the messages they cover. */
  items: ChatPathItem[];
  draft: ChatDraft | null;
  isGenerating: boolean;
  overflow: number;
  error: string | null;
  needsSetup: boolean;
  userName: string;
  userAvatar?: string;
  /** Persona this chat uses now. */
  personaId?: string;
  /** This chat's own persona, if set. */
  chatPersonaId?: string;
  personaAvatars: ReadonlyMap<string, string | undefined>;
  style: ChatStyle;
  textSize: ChatTextSize;
  width: ChatWidth;
  enterToSend: boolean;
  personaWarning: boolean;
  /** The Guide buttons setting. */
  guides: boolean;
  /** The editor's roleplay colors, reused for chat text. */
  roleplay: RoleplayHighlightSettings;
  /** The app's AI settings; null while loading. */
  ai: AIConfig | null;
  /** The app's AI sampler, which chat uses as is. */
  sampler: SamplerSettings;
  /** The AI section's Show reasoning switch. */
  showReasoning: boolean;
  /** The active chat preset, kept in step with Settings; null while loading. */
  preset: ChatPreset | null;
  /** The prompt the next reply would send, rebuilt as the chat, card or preset change. */
  preview: AssembledChatPrompt | null;
  /** The last prompt this page sent. */
  lastSent: SentPrompt | null;
  /** The prompt that would write this message again, with today's card and settings. */
  rebuildPrompt: (nodeId: string) => AssembledChatPrompt | null;
  /** False when the message was not saved, so its text should be kept. */
  send: (text: string) => Promise<boolean>;
  generate: () => Promise<void>;
  stop: () => void;
  setSwipe: (nodeId: string, index: number) => Promise<void>;
  swipeNext: (nodeId: string) => Promise<void>;
  regenerate: () => Promise<void>;
  continueLast: () => Promise<void>;
  /** Text to steer it is only used while guides are on. */
  impersonate: (text: string) => Promise<string | null>;
  /** Writes the character's next message, or the latest one again, following the text. */
  guide: (mode: GuideMode, text: string) => Promise<void>;
  /** True while the reply a guided regenerate wrote over can be brought back. */
  canUndoReplace: boolean;
  undoReplace: () => Promise<void>;
  dismissReplaced: () => void;
  /** Edits the given swipe, else the active one. */
  editMessage: (nodeId: string, text: string, swipe?: number) => Promise<void>;
  /** Saves an edit to your message, then rewrites the reply: a swipe on the latest reply, else a new branch. */
  editAndRegenerate: (nodeId: string, text: string) => Promise<void>;
  deleteMessage: (nodeId: string) => Promise<void>;
  /** How many messages the last delete removed; 0 once undone, dismissed or a new reply starts. */
  deletedCount: number;
  /** False when the last delete was on a branch that wasn't being shown. */
  undoMoves: boolean;
  undoDelete: () => Promise<void>;
  dismissDeleted: () => void;
  deleteSwipe: (nodeId: string) => Promise<void>;
  /** True while the last deleted swipe can be brought back. */
  canUndoSwipe: boolean;
  undoDeleteSwipe: () => Promise<void>;
  dismissDeletedSwipe: () => void;
  setHidden: (nodeId: string, hidden: boolean) => Promise<void>;
  /** Saves a summary on the last message of its range; undefined restores the originals. */
  setSummary: (nodeId: string, summary: VaultChatNode['summary']) => Promise<void>;
  /** Has the AI summarize a range, replacing its summary once the new one is finished. True when saved. */
  writeSummary: (startId: string, endId: string) => Promise<boolean>;
  summaryDraft: SummaryDraft | null;
  summaryError: string | null;
  dismissSummaryError: () => void;
  /** Set when the reminder is on and enough messages have passed. */
  suggestedRange: SuggestedRange | null;
  putOffSummary: () => Promise<void>;
  branchFrom: (nodeId: string) => Promise<void>;
  /** Back to where the chat was before the last jump between branches. */
  resumeBranch: () => Promise<void>;
  /** Opens the branch a message belongs to, at that branch's own last message. */
  openBranch: (nodeId: string) => Promise<void>;
  /** An empty name goes back to the first line. */
  renameBranch: (branchId: string, name: string) => Promise<void>;
  /** Deletes a branch and every branch that comes off it. */
  deleteBranch: (branchId: string) => Promise<void>;
  setAuthorsNote: (note: ChatAuthorsNote) => Promise<void>;
  /** Sets this chat's persona; undefined follows the default from the Persona Vault. */
  setPersona: (personaId: string | undefined) => Promise<void>;
  renameChat: (title: string) => Promise<void>;
}

function errorMessage(error: unknown): string {
  return error instanceof Error && error.message ? error.message : 'The request failed.';
}

function goneMessage(outcome: string): string {
  return `This was deleted in another tab, so ${outcome}.`;
}

export function useChatSession(opening: ChatOpening, character: CharacterWithoutImage | null | undefined): ChatSession {
  const [chat, setChat] = useState<VaultChat | null>(opening.loaded?.chat ?? null);
  const [nodes, setNodes] = useState<VaultChatNode[]>(opening.loaded?.nodes ?? []);
  const notFound = !opening.loaded;
  const [draft, setDraft] = useState<ChatDraft | null>(null);
  const [isGenerating, setIsGenerating] = useState(false);
  const [summaryDraft, setSummaryDraft] = useState<SummaryDraft | null>(null);
  const [summaryError, setSummaryError] = useState<string | null>(null);
  const [deleted, setDeleted] = useState<DeletedMessages | null>(null);
  /** The message as it was before its swipe was deleted. */
  const [deletedSwipe, setDeletedSwipe] = useState<VaultChatNode | null>(null);
  const [replaced, setReplaced] = useState<ReplacedSwipe | null>(null);
  const [overflow, setOverflow] = useState(0);
  const characterId = character?.id;
  const attached = useLiveQuery(async () => characterId ? loadAttachedBooks(characterId) : [], [characterId], opening.attached);
  const [error, setError] = useState<string | null>(null);
  const [needsSetup, setNeedsSetup] = useState(false);
  const [lastSent, setLastSent] = useState<SentPrompt | null>(null);
  const settingsRow = useLiveQuery(() => characterDb.settings.get('app-settings'), [], opening.settingsRow);
  const chatSettings = useMemo(
    () => (settingsRow === undefined ? null : normalizeChatSettings(settingsRow?.chat)),
    [settingsRow],
  );
  const preset = useMemo(() => (chatSettings ? activeChatPreset(chatSettings) : null), [chatSettings]);
  const roleplay = useMemo(
    () => normalizeRoleplayHighlight(settingsRow?.ui?.roleplayHighlight),
    [settingsRow],
  );
  const sampler = useMemo<SamplerSettings>(
    () => ({ ...DEFAULT_SETTINGS.sampler, ...settingsRow?.sampler }),
    [settingsRow],
  );
  const ai = settingsRow === undefined ? null : { ...DEFAULT_SETTINGS.ai, ...settingsRow?.ai };
  const showReasoning = settingsRow?.ai?.showReasoning !== false;
  const library = chatSettings?.personaLibrary;
  const persona = library ? chatPersona(library, chat?.personaId) : undefined;
  const userName = personaName(persona);
  const portraitIds = useMemo(() => portraitIdsFor(persona, nodes), [persona, nodes]);
  const portraits = usePersonaThumbnails(portraitIds, true, opening.portraits);
  const personaAvatars = useMemo(() => new Map(library?.items.map(item => [item.id, portraits.get(item.id)])), [library, portraits]);

  const serviceRef = useRef<AIService | null>(null);
  const stoppedRef = useRef(false);
  const busyRef = useRef(false);
  /** Set when a refresh is due once the current request ends. */
  const staleRef = useRef(false);
  const mountedRef = useRef(true);
  const chatRef = useRef(chat);
  const nodesRef = useRef(nodes);

  useEffect(() => {
    chatRef.current = chat;
    nodesRef.current = nodes;
  });

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      // Leaving mid-reply stops it like Stop does, so the streamed part is still saved.
      if (serviceRef.current) stoppedRef.current = true;
      serviceRef.current?.dispose();
      serviceRef.current = null;
    };
  }, []);

  const tree = useMemo(() => buildChatTree(nodes), [nodes]);
  const path = useMemo(() => resolveActivePath(tree, chat?.activeLeafId ?? null), [tree, chat?.activeLeafId]);
  const items = useMemo(() => foldSummaries(path), [path]);
  const suggestedRange = useMemo(
    () => (chatSettings?.summaryReminder ? suggestRange(items, chatSettings.summaryInterval, chat?.summaryPutOffAt) : null),
    [items, chatSettings, chat?.summaryPutOffAt],
  );
  const root = path[0];
  const rootHasChildren = root ? childrenOf(tree, root.id).length > 0 : false;

  const spec = character?.data.spec;
  useEffect(() => {
    if (!spec || !root || root.role !== 'character' || root.parentId !== null || rootHasChildren) return;
    void chatService.syncGreetings(root, greetingsFromSpec(spec)).then((updated) => {
      if (!updated || !mountedRef.current) return;
      setNodes((prev) => prev.map((n) => n.id === updated.id
        ? { ...n, swipes: updated.swipes, activeSwipe: updated.activeSwipe }
        : n));
    });
  }, [spec, root, rootHasChildren]);

  const preview = useMemo(() => {
    if (!character || !preset || path.length === 0) return null;
    return assembleChatPrompt({
      attached,
      mode: 'reply',
      character,
      path,
      names: { char: character.name, user: userName },
      preset,
      sampler,
      persona: persona?.description,
      authorsNote: chat?.authorsNote,
    });
  }, [attached, character, preset, sampler, path, userName, persona?.description, chat?.authorsNote]);

  const rebuildPrompt = useCallback(
    (nodeId: string) => {
      const index = path.findIndex((n) => n.id === nodeId);
      if (!character || !preset || index < 1) return null;
      return assembleChatPrompt({
        mode: 'swipe',
        attached,
        character,
        path: path.slice(0, index + 1),
        names: { char: character.name, user: userName },
        preset,
        sampler,
        persona: persona?.description,
        authorsNote: chat?.authorsNote,
      });
    },
    [attached, character, preset, sampler, path, userName, persona?.description, chat?.authorsNote],
  );

  /** Applies a change to state and to the refs, so a follow-up call in the same tick sees it. */
  const commit = useCallback(
    (nextNodes: VaultChatNode[], leafId?: string | null, move?: Parameters<typeof moveLeaf>[2]) => {
      nodesRef.current = nextNodes;
      setNodes(nextNodes);
      if (leafId !== undefined && chatRef.current) {
        chatRef.current = { ...chatRef.current, ...moveLeaf(chatRef.current, leafId, move) };
        setChat(chatRef.current);
      }
    },
    [],
  );

  /** Another tab may have changed this chat since it was read here. */
  const refresh = useCallback(async () => {
    const shown = { chat: chatRef.current, nodes: nodesRef.current };
    if (busyRef.current) staleRef.current = true;
    if (!shown.chat || busyRef.current) return;
    const latest = await chatService.loadChanges({ chat: shown.chat, nodes: shown.nodes });
    if (!latest || !mountedRef.current || busyRef.current) return;
    if (chatRef.current !== shown.chat || nodesRef.current !== shown.nodes) return;
    chatRef.current = latest.chat;
    setChat(latest.chat);
    commit(latest.nodes);
  }, [commit]);

  useEffect(() => {
    const onReturn = () => {
      if (document.visibilityState === 'visible') void refresh();
    };
    window.addEventListener('focus', onReturn);
    document.addEventListener('visibilitychange', onReturn);
    return () => {
      window.removeEventListener('focus', onReturn);
      document.removeEventListener('visibilitychange', onReturn);
    };
  }, [refresh]);

  const replaceNode = useCallback(
    (node: VaultChatNode | null) => {
      if (!node || !mountedRef.current) return;
      commit(nodesRef.current.map((n) => (n.id === node.id ? node : n)));
    },
    [commit],
  );

  useEffect(() => {
    if (!persona) return;
    const greeting = greetingForPersona(nodesRef.current, userName);
    if (!greeting) return;
    replaceNode(greeting);
    void chatService.setGreetingUser(greeting.id, userName);
  }, [persona, userName, root, replaceNode]);

  const currentPath = useCallback(
    () => resolveActivePath(buildChatTree(nodesRef.current), chatRef.current?.activeLeafId ?? null),
    [],
  );

  /** A message inside a summary must not be rewritten while it is out of sight. */
  const isFolded = useCallback(
    (nodeId: string) =>
      foldSummaries(currentPath()).some((item) => isSummary(item) && item.nodes.some((node) => node.id === nodeId)),
    [currentPath],
  );

  const setLeaf = useCallback(
    async (leafId: string | null, jump = false) => {
      const currentChat = chatRef.current;
      if (!currentChat || busyRef.current) return;
      await chatService.setActiveLeaf(currentChat.id, leafId, jump);
      if (mountedRef.current) commit(nodesRef.current, leafId, { jump });
    },
    [commit],
  );

  const run = useCallback(
    async (mode: GenerationMode, guideText?: string, replaces = false): Promise<string | null> => {
      const currentChat = chatRef.current;
      if (!currentChat || !characterId || currentChat.characterId !== characterId || busyRef.current) return null;

      const fullPath = currentPath();
      const last = fullPath.at(-1) ?? null;
      const target = mode === 'swipe' || mode === 'continue' ? last : null;
      if ((mode === 'swipe' || mode === 'continue') && (target?.role !== 'character' || isFolded(target.id))) return null;

      busyRef.current = true;
      setError(null);
      setOverflow(0);
      setNeedsSetup(false);
      setDeleted(null);
      setDeletedSwipe(null);
      setReplaced(null);
      setIsGenerating(true);
      stoppedRef.current = false;
      let streamed = '';
      let cutOff = false;
      const save = <T,>(saved: T | null): T => {
        if (saved) return saved;
        staleRef.current = true;
        throw new Error(goneMessage("the reply wasn't saved"));
      };

      try {
        const [chatConfig, runSampler, chatSettings, currentCharacter, runBooks, savedChat] = await Promise.all([
          characterSettingsService.getAISettings(),
          characterSettingsService.getSamplerSettings(),
          characterSettingsService.getChatSettings(false),
          characterDb.getCharacter(characterId),
          loadAttachedBooks(characterId),
          characterDb.chats.get(currentChat.id),
        ]);
        if (stoppedRef.current) return null;
        if (!savedChat) throw new Error(goneMessage('nothing was sent'));
        if (!currentCharacter) throw new Error('This character no longer exists.');
        const guided = guideText !== undefined && chatSettings.guides;
        const config = guided ? applyModelBinding(chatConfig, chatSettings.guideModel) : chatConfig;
        const runPreset = activeChatPreset(chatSettings);
        const runPersona = chatPersona(chatSettings.personaLibrary, currentChat.personaId);
        if (!config.baseUrl || !config.modelId) {
          setNeedsSetup(true);
          throw new Error('Add an AI provider and model in Settings first.');
        }

        const prompt = assembleChatPrompt({
          mode,
          attached: runBooks,
          character: currentCharacter,
          path: fullPath,
          names: { char: currentCharacter.name, user: personaName(runPersona) },
          preset: runPreset,
          sampler: runSampler,
          persona: runPersona.description,
          authorsNote: currentChat.authorsNote,
          guide: !guided ? undefined : {
            text: guideText,
            template: mode === 'impersonate'
              ? chatSettings.personPrompts?.[chatSettings.impersonatePerson] ?? DEFAULT_PERSON_PROMPTS[chatSettings.impersonatePerson]
              : chatSettings.guidePrompt ?? DEFAULT_GUIDE_PROMPT,
          },
        });
        setOverflow(runPreset.worldInfo.alertOnOverflow ? prompt.worldInfo?.scan.dropped ?? 0 : 0);
        const messages = prompt.messages;
        const fresh = prompt.worldInfo?.fresh ?? [];
        setLastSent({ ...prompt, sentAt: new Date().toISOString() });

        const service = new AIService(config, runSampler);
        serviceRef.current = service;
        const costs: (RequestCost | null)[] = [];
        service.onBilling = ({ cost }) => costs.push(cost);
        const nodeId = target?.id ?? null;
        let thinking = '';
        const requestStartTime = Date.now();
        let firstTokenTime: number | null = null;
        setDraft({ mode, nodeId, text: '', reasoning: '', replaces });

        let result: Awaited<ReturnType<AIService['chat']>> | null = null;
        try {
          result = await service.chat(messages, undefined, (chunk) => {
            if ((!chunk.content && !chunk.reasoning) || !mountedRef.current) return;
            firstTokenTime ??= Date.now();
            streamed += chunk.content ?? '';
            thinking += chunk.reasoning ?? '';
            setDraft({ mode, nodeId, text: streamed, reasoning: thinking, replaces });
          }, { includeUsage: true });
        } catch (err) {
          if (!stoppedRef.current) {
            if (!streamed.trim()) throw err;
            cutOff = true;
            if (mountedRef.current) setError(`The reply was cut off: ${errorMessage(err)}`);
          }
        } finally {
          if (chatSettings.logToConsole) {
            const scan = prompt.worldInfo?.scan;
            const summary = summarizePrompt(prompt);
            const { temperature, topP, maxTokens, contextLength } = runSampler;
            let provider = 'Custom';
            try {
              provider = new URL(config.baseUrl).hostname;
            } catch {
              // Relative proxy URLs have no provider hostname.
            }
            console.groupCollapsed('[CV Chat] ' + mode);
            console.log('[CV Chat] Prompt', summary.sections, messages);
            console.log('[CV Chat] World info', scan && {
              ...summary.worldInfo,
              steps: scan.steps,
              recursionSteps: scan.recursionSteps,
              dropped: scan.dropped,
              skipped: scan.skipped.map(({ entry, reason }) => ({ label: entry.label, reason })),
            });
            console.log('[CV Chat] Request', { provider, model: config.modelId, temperature, topP, maxTokens, contextLength });
            console.log('[CV Chat] Response', {
              elapsedMs: Date.now() - requestStartTime,
              firstTokenMs: firstTokenTime === null ? null : firstTokenTime - requestStartTime,
              usage: result?.usage,
              stopped: stoppedRef.current,
              received: !!result,
            });
            console.groupEnd();
          }
        }

        const raw = stoppedRef.current ? streamed : (result?.content ?? streamed);
        const reasoning = (stoppedRef.current ? thinking : (result?.reasoning ?? thinking)).trim();
        const text = mode === 'continue' ? raw.trimEnd() : raw.trim();
        if (!text.trim()) {
          if (!stoppedRef.current && mountedRef.current) {
            setError(
              reasoning
                ? 'The model only returned thinking. Raise max response tokens and try again.'
                : 'The model returned an empty reply.',
            );
          }
          return null;
        }

        if (mode === 'impersonate') return text;
        const usage = stoppedRef.current ? undefined : result?.usage;
        const stats: StoredChatResponseStats = {
          ...computeResponseStats({
            requestStartTime,
            firstTokenTime,
            content: raw,
            reasoning,
            modelId: config.modelId,
            providerId: result?.provider,
            usage,
          }),
          ...(usage?.outputTokens !== undefined ? { outputTokens: usage.outputTokens } : {}),
          ...(usage?.reasoningTokens !== undefined ? { reasoningTokens: usage.reasoningTokens } : {}),
          ...(costs.length ? { costs } : {}),
          prompt: summarizePrompt(prompt),
        };
        const extras = { activations: fresh, reasoning, stats };
        if (mode === 'reply') {
          const node = save(await chatService.addNode(currentChat.id, last?.id ?? null, 'character', text, {
            ...extras, userName: personaName(runPersona),
          }));
          if (mountedRef.current) commit([...nodesRef.current, node], node.id);
        } else if (mode === 'swipe' && target && replaces && !cutOff && !stoppedRef.current && mountedRef.current) {
          // Unfinished, or with no one there to undo it, the reply falls through and becomes its own swipe.
          replaceNode(save(await chatService.replaceSwipe(target.id, target.activeSwipe, text, extras)));
          setReplaced({ node: target, text });
        } else if (mode === 'swipe' && target) {
          replaceNode(save(await chatService.addSwipe(target.id, text, extras)));
        } else if (mode === 'continue' && target) {
          const joined = joinContinuation(activeText(target), text);
          replaceNode(save(await chatService.setSwipeText(target.id, target.activeSwipe, joined, extras)));
        }
        return text;
      } catch (err) {
        if (mountedRef.current) setError(errorMessage(err));
        return null;
      } finally {
        busyRef.current = false;
        serviceRef.current = null;
        if (mountedRef.current) {
          setDraft(null);
          setIsGenerating(false);
          if (staleRef.current) {
            staleRef.current = false;
            void refresh();
          }
        }
      }
    },
    [characterId, commit, currentPath, isFolded, refresh, replaceNode],
  );

  const writeSummary = useCallback(
    async (startId: string, endId: string): Promise<boolean> => {
      const currentChat = chatRef.current;
      const path = currentPath();
      const start = path.findIndex((node) => node.id === startId);
      const end = path.findIndex((node) => node.id === endId);
      if (!currentChat || !characterId || start < 0 || end < start || busyRef.current) return false;

      busyRef.current = true;
      stoppedRef.current = false;
      setSummaryError(null);
      setIsGenerating(true);
      setSummaryDraft({ startId, endId, text: '', reasoning: '' });
      try {
        const [chatConfig, runSampler, chatSettings, currentCharacter] = await Promise.all([
          characterSettingsService.getAISettings(),
          characterSettingsService.getSamplerSettings(),
          characterSettingsService.getChatSettings(false),
          characterDb.getCharacter(characterId),
        ]);
        if (!currentCharacter) throw new Error('This character no longer exists.');
        const config = applyModelBinding(chatConfig, chatSettings.summaryModel);
        if (!config.baseUrl || !config.modelId) throw new Error('Add an AI provider and model in Settings first.');
        const messages = buildSummaryRequest({
          items: foldSummaries(path),
          nodes: path.slice(start, end + 1),
          prompt: chatSettings.summaryPrompt ?? DEFAULT_SUMMARY_PROMPT,
          names: { char: currentCharacter.name, user: personaName(chatPersona(chatSettings.personaLibrary, currentChat.personaId)) },
          sampler: runSampler,
        });
        if (stoppedRef.current) return false;

        const service = new AIService(config, runSampler);
        serviceRef.current = service;
        let streamed = '';
        let thinking = '';
        const reply = await service.chat(messages, undefined, (chunk) => {
          if ((!chunk.content && !chunk.reasoning) || !mountedRef.current) return;
          streamed += chunk.content ?? '';
          thinking += chunk.reasoning ?? '';
          setSummaryDraft({ startId, endId, text: streamed, reasoning: thinking });
        });
        if (stoppedRef.current || !mountedRef.current) return false;
        const text = readSummaryReply(reply);
        const reasoning = (reply.reasoning ?? thinking).trim();
        const summarized = await chatService.setSummary(endId, { startId, text, ...(reasoning ? { reasoning } : {}) });
        if (!summarized) {
          staleRef.current = true;
          throw new Error(goneMessage("the summary wasn't saved"));
        }
        replaceNode(summarized);
        return true;
      } catch (err) {
        if (mountedRef.current && !stoppedRef.current) setSummaryError(errorMessage(err));
        return false;
      } finally {
        busyRef.current = false;
        serviceRef.current = null;
        if (mountedRef.current) {
          setSummaryDraft(null);
          setIsGenerating(false);
          if (staleRef.current) {
            staleRef.current = false;
            void refresh();
          }
        }
      }
    },
    [characterId, currentPath, refresh, replaceNode],
  );

  const dismissSummaryError = useCallback(() => setSummaryError(null), []);

  const generate = useCallback(async () => {
    await run('reply');
  }, [run]);

  const renameChat = useCallback(async (title: string) => {
    const currentChat = chatRef.current;
    const trimmed = title.trim();
    if (!currentChat || !trimmed) return;
    chatRef.current = { ...currentChat, title: trimmed };
    setChat(chatRef.current);
    await chatService.renameChat(currentChat.id, trimmed);
  }, []);

  const send = useCallback(
    async (text: string) => {
      if (busyRef.current) return false;
      await refresh();
      const currentChat = chatRef.current;
      if (!currentChat || busyRef.current) return false;
      const trimmed = text.trim();
      if (trimmed) {
        const parentId = currentPath().at(-1)?.id ?? null;
        const sender = library && chatPersona(library, currentChat.personaId);
        const identity = sender ? { userName: personaName(sender), personaId: sender.id } : undefined;
        const node = await chatService.addNode(currentChat.id, parentId, 'user', trimmed, identity);
        if (!node) {
          if (mountedRef.current) setError(goneMessage("your message wasn't sent"));
          return false;
        }
        const title = firstMessageTitle(currentChat, nodesRef.current, node, { char: character?.name ?? '', user: userName });
        if (!mountedRef.current) {
          if (title) await chatService.renameChat(currentChat.id, title);
          return true;
        }
        commit([...nodesRef.current, node], node.id);
        if (title) await renameChat(title);
      }
      await run('reply');
      return true;
    },
    [character?.name, commit, currentPath, refresh, renameChat, run, library, userName],
  );

  const stop = useCallback(() => {
    stoppedRef.current = true;
    serviceRef.current?.abort();
  }, []);

  const setSwipe = useCallback(
    async (nodeId: string, index: number) => {
      if (busyRef.current || isFolded(nodeId)) return;
      await chatService.setActiveSwipe(nodeId, index);
      if (!mountedRef.current) return;
      commit(nodesRef.current.map((n) => (n.id === nodeId ? { ...n, activeSwipe: index } : n)));
    },
    [commit, isFolded],
  );

  const swipeNext = useCallback(
    async (nodeId: string) => {
      const node = nodesRef.current.find((n) => n.id === nodeId);
      if (!node) return;
      if (node.activeSwipe < node.swipes.length - 1) {
        await setSwipe(nodeId, node.activeSwipe + 1);
        return;
      }
      const isGreeting = node.parentId === null;
      if (!isGreeting && currentPath().at(-1)?.id === nodeId) await run('swipe');
    },
    [currentPath, run, setSwipe],
  );

  const regenerate = useCallback(async () => {
    const last = currentPath().at(-1);
    if (last?.role === 'character' && last.parentId !== null) await run('swipe');
    else if (last?.role === 'user') await run('reply');
  }, [currentPath, run]);

  const continueLast = useCallback(async () => {
    await run('continue');
  }, [run]);

  const impersonate = useCallback((text: string) => run('impersonate', text), [run]);

  const guide = useCallback(
    async (mode: GuideMode, text: string) => {
      if (!text.trim()) return;
      if (mode === 'reply') await run('reply', text);
      else if (currentPath().at(-1)?.parentId) await run('swipe', text, mode === 'regenerate');
    },
    [currentPath, run],
  );

  const undoReplace = useCallback(async () => {
    if (!replaced || busyRef.current) return;
    setReplaced(null);
    const { node, text } = replaced;
    const index = node.activeSwipe;
    replaceNode(await chatService.replaceSwipe(node.id, index, activeText(node), {
      activations: node.activations?.[index] ?? undefined,
      reasoning: node.reasoning?.[index] ?? undefined,
      stats: node.stats?.[index] ?? undefined,
    }, text));
  }, [replaceNode, replaced]);

  const dismissReplaced = useCallback(() => setReplaced(null), []);

  /** Editing, deleting or leaving the new reply takes the offer away. */
  const canUndoReplace = !!replaced && path.some(
    (node) => node.id === replaced.node.id && node.swipes[replaced.node.activeSwipe] === replaced.text,
  );

  const editMessage = useCallback(
    async (nodeId: string, text: string, swipe?: number) => {
      const node = nodesRef.current.find((n) => n.id === nodeId);
      if (!node || busyRef.current) return;
      replaceNode(await chatService.setSwipeText(nodeId, swipe ?? node.activeSwipe, text));
    },
    [replaceNode],
  );

  const editAndRegenerate = useCallback(
    async (nodeId: string, text: string) => {
      if (busyRef.current) return;
      const node = nodesRef.current.find((n) => n.id === nodeId);
      if (!node || node.role !== 'user') return;
      if (text !== activeText(node)) await editMessage(nodeId, text);
      const path = currentPath();
      const index = path.findIndex((n) => n.id === nodeId);
      if (index < 0) return;
      const next = path[index + 1];
      const nextIsTip =
        next?.role === 'character' && !isFolded(next.id) && index + 1 === path.length - 1 && childrenOf(buildChatTree(nodesRef.current), next.id).length === 0;
      if (!next) await run('reply');
      else if (nextIsTip) await run('swipe');
      else {
        await setLeaf(nodeId, true);
        await run('reply');
      }
    },
    [currentPath, editMessage, isFolded, run, setLeaf],
  );

  const removeSubtree = useCallback(
    async (nodeId: string, nextLeafId: string | null, elsewhere = false) => {
      const currentChat = chatRef.current;
      if (!currentChat) return;
      const ids = subtreeIds(buildChatTree(nodesRef.current), nodeId);
      await chatService.deleteNodes(currentChat.id, ids, nextLeafId);
      if (!mountedRef.current) return;
      const gone = new Set(ids);
      setDeleted({ nodes: nodesRef.current.filter((n) => gone.has(n.id)), before: currentChat, elsewhere });
      commit(
        nodesRef.current.filter((n) => !gone.has(n.id)),
        nextLeafId,
        { removed: gone },
      );
    },
    [commit],
  );

  const deleteMessage = useCallback(
    async (nodeId: string) => {
      const node = nodesRef.current.find((n) => n.id === nodeId);
      if (node && !busyRef.current) await removeSubtree(nodeId, node.parentId);
    },
    [removeSubtree],
  );

  const deleteBranch = useCallback(
    async (branchId: string) => {
      if (busyRef.current) return;
      await refresh();
      const branch = chatBranches(buildChatTree(nodesRef.current)).byMessage.get(branchId);
      if (!branch?.parent || branch.id !== branchId || busyRef.current) return;
      const path = currentPath();
      const elsewhere = !path.some((node) => node.id === branchId);
      await removeSubtree(branchId, (elsewhere ? path : branch.parent.nodes).at(-1)?.id ?? null, elsewhere);
    },
    [currentPath, refresh, removeSubtree],
  );

  const renameBranch = useCallback(
    async (branchId: string, name: string) => {
      const renamed = await chatService.renameBranch(branchId, name);
      if (renamed) replaceNode(renamed);
      else await refresh();
    },
    [refresh, replaceNode],
  );

  const undoDelete = useCallback(async () => {
    const currentChat = chatRef.current;
    if (!deleted || !currentChat || busyRef.current) return;
    setDeleted(null);
    const state = await chatService.restoreNodes(currentChat.id, deleted.nodes, deleted.before, deleted.elsewhere);
    if (!state || !mountedRef.current) return;
    commit([...nodesRef.current, ...deleted.nodes]);
    chatRef.current = { ...currentChat, ...state };
    setChat(chatRef.current);
  }, [commit, deleted]);

  const dismissDeleted = useCallback(() => setDeleted(null), []);

  const setHidden = useCallback(
    async (nodeId: string, hidden: boolean) => {
      if (busyRef.current) return;
      replaceNode(await chatService.setHidden(nodeId, hidden));
    },
    [replaceNode],
  );

  const setSummary = useCallback(
    async (nodeId: string, summary: VaultChatNode['summary']) => {
      if (busyRef.current) return;
      replaceNode(await chatService.setSummary(nodeId, summary));
    },
    [replaceNode],
  );

  const deleteSwipe = useCallback(
    async (nodeId: string) => {
      const node = nodesRef.current.find((n) => n.id === nodeId);
      if (!node || busyRef.current) return;
      replaceNode(await chatService.deleteSwipe(nodeId, node.activeSwipe));
      setDeletedSwipe(node);
    },
    [replaceNode],
  );

  const undoDeleteSwipe = useCallback(async () => {
    if (!deletedSwipe || busyRef.current) return;
    setDeletedSwipe(null);
    replaceNode(await chatService.restoreSwipe(deletedSwipe));
  }, [deletedSwipe, replaceNode]);

  const dismissDeletedSwipe = useCallback(() => setDeletedSwipe(null), []);

  const branchFrom = useCallback((nodeId: string) => setLeaf(nodeId, true), [setLeaf]);

  const setAuthorsNote = useCallback(async (note: ChatAuthorsNote) => {
    const currentChat = chatRef.current;
    if (!currentChat) return;
    chatRef.current = { ...currentChat, authorsNote: note };
    setChat(chatRef.current);
    await chatService.setAuthorsNote(currentChat.id, note);
  }, []);

  const putOffSummary = useCallback(async () => {
    const currentChat = chatRef.current;
    const leaf = currentPath().at(-1);
    if (!currentChat || !leaf) return;
    chatRef.current = { ...currentChat, summaryPutOffAt: leaf.id };
    setChat(chatRef.current);
    await chatService.putOffSummary(currentChat.id, leaf.id);
  }, [currentPath]);

  const setPersona = useCallback(async (personaId: string | undefined) => {
    const currentChat = chatRef.current;
    if (!currentChat) return;
    chatRef.current = { ...currentChat, personaId };
    setChat(chatRef.current);
    await chatService.setPersona(currentChat.id, personaId);
  }, []);

  const resumeBranch = useCallback(async () => {
    const previous = chatRef.current?.previousLeafId;
    const tree = buildChatTree(nodesRef.current);
    if (previous && tree.byId.has(previous)) {
      await setLeaf(previous, true);
      return;
    }
    const leaf = currentPath().at(-1);
    if (leaf) await setLeaf(rememberedLeaf(tree, chatRef.current?.leafVisits, leaf.id), true);
  }, [currentPath, setLeaf]);

  const openBranch = useCallback(
    async (nodeId: string) => {
      const last = chatBranches(buildChatTree(nodesRef.current)).byMessage.get(nodeId)?.nodes.at(-1);
      if (last) await setLeaf(last.id, true);
    },
    [setLeaf],
  );

  return {
    chat,
    notFound,
    tree,
    path,
    items,
    draft,
    isGenerating,
    overflow,
    error,
    needsSetup,
    userName,
    userAvatar: persona && personaAvatars.get(persona.id),
    personaId: persona?.id,
    chatPersonaId: chat?.personaId,
    personaAvatars,
    style: chatSettings?.style ?? 'cv',
    textSize: chatSettings?.textSize ?? 'default',
    width: chatSettings?.width ?? 'default',
    enterToSend: chatSettings?.enterToSend ?? true,
    personaWarning: chatSettings?.personaWarning ?? true,
    guides: chatSettings?.guides ?? true,
    roleplay,
    ai,
    sampler,
    showReasoning,
    preset,
    preview,
    lastSent,
    rebuildPrompt,
    send,
    generate,
    stop,
    setSwipe,
    swipeNext,
    regenerate,
    continueLast,
    impersonate,
    guide,
    canUndoReplace,
    undoReplace,
    dismissReplaced,
    editMessage,
    editAndRegenerate,
    deleteMessage,
    deletedCount: deleted?.nodes.length ?? 0,
    undoMoves: !deleted?.elsewhere,
    undoDelete,
    dismissDeleted,
    deleteSwipe,
    canUndoSwipe: !!deletedSwipe && path.some((node) => node.id === deletedSwipe.id),
    undoDeleteSwipe,
    dismissDeletedSwipe,
    setHidden,
    setSummary,
    writeSummary,
    summaryDraft,
    summaryError,
    dismissSummaryError,
    suggestedRange,
    putOffSummary,
    branchFrom,
    resumeBranch,
    openBranch,
    renameBranch,
    deleteBranch,
    setAuthorsNote,
    setPersona,
    renameChat,
  };
}
