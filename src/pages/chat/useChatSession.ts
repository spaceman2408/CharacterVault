import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { Character, VaultChat, VaultChatNode } from '../../db/characterTypes';
import { AIService } from '../../services/AIService';
import { characterSettingsService } from '../../services/CharacterSettingsService';
import {
  activeChatPreset,
  buildChatPrompt,
  buildChatTree,
  chatService,
  DEFAULT_USER_NAME,
  greetingsFromSpec,
  resolveActivePath,
} from '../../services/chat';

export interface ChatSession {
  chat: VaultChat | null;
  notFound: boolean;
  path: VaultChatNode[];
  rootHasChildren: boolean;
  draft: string | null;
  isGenerating: boolean;
  error: string | null;
  needsSetup: boolean;
  userName: string;
  send: (text: string) => Promise<void>;
  generate: () => Promise<void>;
  stop: () => void;
  setSwipe: (nodeId: string, index: number) => Promise<void>;
}

function errorMessage(error: unknown): string {
  return error instanceof Error && error.message ? error.message : 'The request failed.';
}

export function useChatSession(chatId: string, character: Character | null | undefined): ChatSession {
  const [chat, setChat] = useState<VaultChat | null>(null);
  const [nodes, setNodes] = useState<VaultChatNode[]>([]);
  const [notFound, setNotFound] = useState(false);
  const [draft, setDraft] = useState<string | null>(null);
  const [isGenerating, setIsGenerating] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [needsSetup, setNeedsSetup] = useState(false);

  const serviceRef = useRef<AIService | null>(null);
  const stoppedRef = useRef(false);
  const busyRef = useRef(false);
  const mountedRef = useRef(true);
  const characterRef = useRef(character);
  const chatRef = useRef(chat);
  const nodesRef = useRef(nodes);

  useEffect(() => {
    characterRef.current = character;
    chatRef.current = chat;
    nodesRef.current = nodes;
  });

  useEffect(() => {
    mountedRef.current = true;
    let cancelled = false;
    void chatService.loadChat(chatId).then((loaded) => {
      if (cancelled) return;
      if (!loaded) {
        setNotFound(true);
        return;
      }
      setChat(loaded.chat);
      setNodes(loaded.nodes);
    });
    return () => {
      cancelled = true;
      mountedRef.current = false;
      serviceRef.current?.dispose();
      serviceRef.current = null;
    };
  }, [chatId]);

  const tree = useMemo(() => buildChatTree(nodes), [nodes]);
  const path = useMemo(() => resolveActivePath(tree, chat?.activeLeafId ?? null), [tree, chat?.activeLeafId]);
  const root = path[0];
  const rootHasChildren = root ? (tree.children.get(root.id)?.length ?? 0) > 0 : false;

  const spec = character?.data.spec;
  useEffect(() => {
    if (!spec || !root || root.role !== 'character' || rootHasChildren) return;
    void chatService.syncGreetings(root, greetingsFromSpec(spec)).then((updated) => {
      if (!updated || !mountedRef.current) return;
      setNodes((prev) => prev.map((n) => (n.id === updated.id ? updated : n)));
    });
  }, [spec, root, rootHasChildren]);

  const appendNode = useCallback((node: VaultChatNode) => {
    setNodes((prev) => [...prev, node]);
    setChat((prev) => (prev ? { ...prev, activeLeafId: node.id, updatedAt: node.createdAt } : prev));
  }, []);

  const generate = useCallback(async () => {
    const currentChat = chatRef.current;
    const currentCharacter = characterRef.current;
    if (!currentChat || !currentCharacter || busyRef.current) return;
    busyRef.current = true;

    const currentPath = resolveActivePath(buildChatTree(nodesRef.current), currentChat.activeLeafId);
    const parentId = currentPath.at(-1)?.id ?? null;

    setError(null);
    setNeedsSetup(false);
    setIsGenerating(true);
    stoppedRef.current = false;
    let streamed = '';

    try {
      const [config, chatSettings] = await Promise.all([
        characterSettingsService.getAISettings(),
        characterSettingsService.getChatSettings(),
      ]);
      const preset = activeChatPreset(chatSettings);
      if (!config.baseUrl || !config.modelId) {
        setNeedsSetup(true);
        throw new Error('Add an AI provider and model in Settings first.');
      }

      const messages = buildChatPrompt({
        spec: currentCharacter.data.spec,
        path: currentPath,
        names: { char: currentCharacter.name, user: DEFAULT_USER_NAME },
        preset,
      });

      const service = new AIService(config, preset.sampler);
      serviceRef.current = service;
      setDraft('');

      let result: Awaited<ReturnType<AIService['chat']>> | null = null;
      try {
        result = await service.chat(messages, undefined, (chunk) => {
          if (!chunk.content || !mountedRef.current) return;
          streamed += chunk.content;
          setDraft(streamed);
        });
      } catch (err) {
        if (!stoppedRef.current) throw err;
      }

      const text = (stoppedRef.current ? streamed : (result?.content ?? streamed)).trim();
      if (!mountedRef.current) return;
      if (text) {
        appendNode(await chatService.addNode(currentChat.id, parentId, 'character', text));
      } else if (!stoppedRef.current) {
        setError('The model returned an empty reply.');
      }
    } catch (err) {
      if (mountedRef.current) setError(errorMessage(err));
    } finally {
      busyRef.current = false;
      serviceRef.current = null;
      if (mountedRef.current) {
        setDraft(null);
        setIsGenerating(false);
      }
    }
  }, [appendNode]);

  const send = useCallback(
    async (text: string) => {
      const currentChat = chatRef.current;
      if (!currentChat || busyRef.current) return;
      const trimmed = text.trim();
      if (trimmed) {
        const currentPath = resolveActivePath(buildChatTree(nodesRef.current), currentChat.activeLeafId);
        const parentId = currentPath.at(-1)?.id ?? null;
        const node = await chatService.addNode(currentChat.id, parentId, 'user', trimmed);
        if (!mountedRef.current) return;
        appendNode(node);
        nodesRef.current = [...nodesRef.current, node];
        chatRef.current = { ...currentChat, activeLeafId: node.id };
      }
      await generate();
    },
    [appendNode, generate],
  );

  const stop = useCallback(() => {
    stoppedRef.current = true;
    serviceRef.current?.abort();
  }, []);

  const setSwipe = useCallback(async (nodeId: string, index: number) => {
    await chatService.setActiveSwipe(nodeId, index);
    if (!mountedRef.current) return;
    setNodes((prev) => prev.map((n) => (n.id === nodeId ? { ...n, activeSwipe: index } : n)));
  }, []);

  return {
    chat,
    notFound,
    path,
    rootHasChildren,
    draft,
    isGenerating,
    error,
    needsSetup,
    userName: DEFAULT_USER_NAME,
    send,
    generate,
    stop,
    setSwipe,
  };
}
