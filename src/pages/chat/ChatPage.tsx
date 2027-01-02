import React, { use, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import { useNavigate, useParams } from 'react-router-dom';
import {
  ArrowDown,
  GitBranch,
  NotebookPen,
  RotateCcw,
  ScanText,
  SendHorizontal,
  Settings,
  Square,
  VenetianMask,
  X,
} from 'lucide-react';
import {
  chatBranches,
  chatService,
  childrenOf,
  countMessages,
  isSummary,
  resolveRange,
  subtreeSizes,
  type MacroNames,
  type SummaryRange,
} from '../../services/chat';
import { messageSnippet } from '../../services/chat/macros';
import { CharacterSettingsPanel } from '../../components/settings/CharacterSettingsPanel';
import { ConfirmDialog } from '../../components/ui/ConfirmDialog';
import { characterSettingsService } from '../../services/CharacterSettingsService';
import { CHAT_TEXT_SCALE, customRoleplayColor, type ChatStyle, type ChatWidth, type VaultChatNode } from '../../db/characterTypes';
import { ChatAIMenu } from './ChatAIMenu';
import { CHAT_TEXT, ChatMessageItem, type RangeSpot } from './ChatMessageItem';
import { ChatDeletedBar } from './ChatDeletedBar';
import { ChatGuideBar } from './ChatGuideBar';
import { ChatGreetingsPanel } from './ChatGreetingsPanel';
import { ChatPageHeader } from './ChatPageHeader';
import { ChatPathMessage, type ChatMessageActions } from './ChatPathMessage';
import { ChatSummaryBar, ChatSummaryReminder } from './ChatSummaryBar';
import { ChatSummaryBlock, ChatSummaryDraft } from './ChatSummaryBlock';
import { ChatSummaryOriginals } from './ChatSummaryOriginals';
import { ChatSummaryEditor } from './ChatSummaryEditor';
import { ChatPersonaMenu } from './ChatPersonaMenu';
import { ChatAuthorsNotePanel } from './ChatAuthorsNotePanel';
import { branchTitle } from './branchText';
import { onBrowserSettingsRestored } from '../../utils/browserSettings';
import { loadBranchView, saveBranchView, type BranchView } from './branchViewPreference';
import { ChatBranchCanvas } from './ChatBranchCanvas';
import { ChatBranchesPanel } from './ChatBranchesPanel';
import { ChatPromptInspector, ChatTokenMeter, type InspectedMessage } from './ChatPromptInspector';
import { showEphemeralToast } from '../../utils/ephemeralToast';
import { addRecentGuide, loadRecentGuides, loadUnsavedSummary, loadUnsentText, saveAIText, saveUnsavedSummary, saveUnsentText } from '../../utils/chatUnsentText';
import { openChat, releaseOpening } from './chatOpening';
import { useChatSession, type GuideMode } from './useChatSession';
import { useShareChatLook } from './useShareChatLook';
import { DRAWN_WHOLE, useMessageWindow } from './useMessageWindow';
import { useLiveCharacter } from './useLiveCharacter';
import { useCharacterThumbnail } from '../../hooks/useCharacterThumbnail';

const WIDTH_STEPS = ['max-w-xl', 'max-w-2xl', 'max-w-3xl', 'max-w-4xl', 'max-w-5xl', 'max-w-6xl', 'max-w-7xl'];
/** Each style's own column, as an index into WIDTH_STEPS. */
const STYLE_WIDTH: Record<ChatStyle, number> = { cv: 4, flat: 4, bubbles: 3, document: 1 };
const WIDTH_SHIFT: Record<ChatWidth, number> = { narrow: -1, default: 0, wide: 2 };

const LIST_CLASS: Record<ChatStyle, string> = {
  cv: 'cv-scene px-1.5 sm:px-6 py-6 flex flex-col [&>:not(.cv-line)]:my-3',
  flat: 'py-2 flex flex-col',
  bubbles: 'px-4 sm:px-6 py-6 flex flex-col gap-2',
  document: 'px-4 sm:px-6 py-8 flex flex-col gap-4',
};

function ChatView({ characterId, chatId }: { characterId: string; chatId: string }): React.ReactElement {
  const navigate = useNavigate();
  const [loading] = useState(() => openChat(characterId, chatId));
  const opening = use(loading);
  useEffect(() => releaseOpening(loading), [loading]);
  const character = useLiveCharacter(characterId, opening.character);
  const session = useChatSession(opening, character);
  const [input, setInput] = useState(() => loadUnsentText(chatId));
  useEffect(() => saveUnsentText(chatId, input), [chatId, input]);
  const [recentGuides, setRecentGuides] = useState(() => loadRecentGuides(chatId));
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [settingsTab, setSettingsTab] = useState<'ai' | 'chat'>('chat');
  const [panel, setPanel] = useState<'inspector' | 'note' | 'branches' | 'greetings' | null>(null);
  const [branchFocus, setBranchFocus] = useState<{ parentId: string | null } | undefined>(undefined);
  const [branchView, setBranchView] = useState(loadBranchView);
  useEffect(() => onBrowserSettingsRestored(() => setBranchView(loadBranchView())), []);
  const showBranchView = useCallback((view: BranchView) => {
    setBranchView(view);
    saveBranchView(view);
  }, []);
  const closePanel = useCallback(() => setPanel(null), []);
  const [inspecting, setInspecting] = useState<string | null>(null);
  const togglePanel = (next: 'inspector' | 'note' | 'branches') => {
    setBranchFocus(undefined);
    setInspecting(null);
    setPanel((open) => (open === next ? null : next));
  };
  const headerButtonClass = (active: boolean) =>
    `relative p-2 rounded-lg transition-colors ${
      active ? 'text-accent bg-accent-soft' : 'text-fg-muted hover:text-accent hover:bg-accent-soft'
    }`;
  const openSettings = (tab: 'ai' | 'chat') => {
    setSettingsTab(tab);
    setSettingsOpen(true);
  };
  const scrollRef = useRef<HTMLDivElement>(null);
  const stickToBottomRef = useRef(true);
  const contentRef = useRef<HTMLDivElement>(null);
  const [awayFromBottom, setAwayFromBottom] = useState(false);
  const [editRequest, setEditRequest] = useState<{ id: string; n: number } | null>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const composerResizedRef = useRef(false);

  const { tree, path, items, draft, summaryDraft, suggestedRange } = session;
  useShareChatLook(characterId, path, session.isGenerating);
  const charName = character?.name ?? '';
  const { userName } = session;
  const names = useMemo<MacroNames>(() => ({ char: charName, user: userName }), [charName, userName]);
  const [range, setRange] = useState<SummaryRange | null>(null);
  const [writing, setWriting] = useState(() => loadUnsavedSummary(chatId));
  const [reveal, setReveal] = useState<{ id: string; n: number } | null>(null);
  const revealedRef = useRef(0);
  const [placedReveal, setPlacedReveal] = useState(reveal);
  /** Summaries showing their originals, by the message that stores each. */
  const [openSummaries, setOpenSummaries] = useState<ReadonlySet<string>>(() => new Set());
  const showOriginals = (id: string, open: boolean) =>
    setOpenSummaries((prev) => {
      const next = new Set(prev);
      if (open) next.add(id);
      else next.delete(id);
      return next;
    });
  /** A summary just saved, to bring into view. */
  const [savedSummary, setSavedSummary] = useState<{ id: string } | null>(null);
  const [placedSummary, setPlacedSummary] = useState(savedSummary);
  const [placedEnd, setPlacedEnd] = useState<string>();
  const writingRange = useMemo(() => resolveRange(items, writing), [items, writing]);
  /** Set while its range is on the branch being shown. */
  const newSummary = writingRange?.complete ? writing : null;
  /** Where a new summary is being written. */
  const writingEnd = newSummary?.endId ?? summaryDraft?.endId;
  const messageWindow = useMessageWindow({ items, scrollRef, contentRef, busyKey: writingEnd });
  const placeNode = (id: string) =>
    messageWindow.place(items.findIndex((item) => (isSummary(item) ? item.nodes.some((node) => node.id === id) : item.id === id)));
  if (writingEnd !== placedEnd) {
    setPlacedEnd(writingEnd);
    if (writingEnd) placeNode(writingEnd);
  }
  if (savedSummary !== placedSummary) {
    setPlacedSummary(savedSummary);
    if (savedSummary) placeNode(savedSummary.id);
  }
  if (reveal !== placedReveal) {
    setPlacedReveal(reveal);
    if (reveal) placeNode(reveal.id);
    const holder = reveal && items.find((item) => isSummary(item) && item.nodes.some((node) => node.id === reveal.id));
    if (holder && isSummary(holder)) showOriginals(holder.node.id, true);
  }
  const pickedRange = useMemo(() => resolveRange(items, range), [items, range]);
  const picked = newSummary ? writingRange : pickedRange;
  const spots = useMemo(() => {
    const result = new Map<string, RangeSpot>();
    if (!picked) return result;
    for (const node of picked.nodes) result.set(node.id, 'inside');
    if (picked.complete) result.set(picked.nodes[picked.nodes.length - 1].id, 'end');
    result.set(picked.startId, 'start');
    return result;
  }, [picked]);
  const messageCounts = useMemo(() => subtreeSizes(tree), [tree]);
  const leaf = path.at(-1);
  const branches = useMemo(() => chatBranches(tree), [tree]);
  const currentBranch = leaf && branches.byMessage.get(leaf.id);
  const { rebuildPrompt } = session;
  const inspectedNode = panel === 'inspector' && inspecting ? path.find((n) => n.id === inspecting) : undefined;
  const inspectedMessage = useMemo<InspectedMessage | null>(
    () =>
      inspectedNode
        ? {
            key: `${inspectedNode.id}:${inspectedNode.activeSwipe}`,
            name: names.char,
            sent: inspectedNode.stats?.[inspectedNode.activeSwipe]?.prompt,
            rebuilt: rebuildPrompt(inspectedNode.id),
          }
        : null,
    [inspectedNode, names.char, rebuildPrompt],
  );
  const lastRole = leaf?.role;
  const tail = items.at(-1);
  const leafFolded = !!tail && isSummary(tail);
  const leafHasChildren = leaf ? childrenOf(tree, leaf.id).length > 0 : false;
  /** The opening message while its greeting can still be changed. */
  const openGreeting = leaf?.role === 'character' && leaf.parentId === null && !leafHasChildren && !leafFolded ? leaf : undefined;
  const impersonating = draft?.mode === 'impersonate';
  const { showReasoning } = session;
  const style = session.style;
  const portrait = useCharacterThumbnail({ id: characterId, thumbnailData: character?.thumbnailData ?? '' });
  const { roleplay } = session;
  const roleplayVars = (
    roleplay.enabled
      ? Object.fromEntries(
          (['dialogue', 'narration', 'action'] as const).flatMap((key) => {
            const color = customRoleplayColor(roleplay, key);
            return color ? [[`--rp-${key}`, color]] : [];
          }),
        )
      : undefined
  ) as React.CSSProperties | undefined;
  const width = WIDTH_STEPS[STYLE_WIDTH[style] + WIDTH_SHIFT[session.width]];
  const inset = style === 'flat' ? 'mx-4 sm:mx-6 mt-4' : '';
  const composerText = impersonating ? draft.text : input;

  useLayoutEffect(() => {
    const el = scrollRef.current;
    if (el && stickToBottomRef.current) el.scrollTop = el.scrollHeight;
  }, [path, draft, session.error]);

  useLayoutEffect(() => {
    if (!reveal || reveal.n === revealedRef.current) return;
    revealedRef.current = reveal.n;
    const view = scrollRef.current;
    const message = view?.querySelector<HTMLElement>(`[data-message="${CSS.escape(reveal.id)}"]`);
    if (!view || !message) return;
    stickToBottomRef.current = false;
    message.scrollIntoView({ block: message.offsetHeight > view.clientHeight ? 'start' : 'center' });
  }, [reveal]);

  useLayoutEffect(() => {
    if (savedSummary) scrollRef.current?.querySelector(`[data-summary="${CSS.escape(savedSummary.id)}"]`)?.scrollIntoView({ block: 'nearest' });
  }, [savedSummary]);

  const followRef = useRef<() => void>(() => undefined);
  useEffect(() => {
    followRef.current = () => messageWindow.follow(stickToBottomRef.current);
  });

  // Messages settle and the footer grows after the first paint; keep a pinned view at the bottom while they do.
  useEffect(() => {
    const el = scrollRef.current;
    const content = contentRef.current;
    if (!el || !content) return;
    const observer = new ResizeObserver(() => {
      // A growing message box covers the end of the chat instead of pushing it up with every new line.
      const typing = composerResizedRef.current;
      composerResizedRef.current = false;
      if (stickToBottomRef.current && !typing) el.scrollTop = el.scrollHeight;
      followRef.current();
    });
    observer.observe(el);
    observer.observe(content);
    return () => observer.disconnect();
  }, []);

  useLayoutEffect(() => {
    const el = inputRef.current;
    if (!el) return;
    const chat = scrollRef.current;
    const scrollTop = chat?.scrollTop ?? 0;
    const before = el.style.height;
    el.style.height = 'auto';
    el.style.height = `${Math.min(el.scrollHeight, 240)}px`;
    if (el.style.height === before) {
      // Measuring made the chat taller for a moment, which can move it.
      if (chat && chat.scrollTop !== scrollTop) chat.scrollTop = scrollTop;
    } else if (before) {
      composerResizedRef.current = true;
      if (chat) chat.scrollTop = scrollTop;
    }
  }, [composerText, session.textSize]);

  const { showLatest: drawLatest, follow } = messageWindow;
  const showLatest = useCallback(() => {
    stickToBottomRef.current = true;
    drawLatest();
  }, [drawLatest]);

  const handleScroll = () => {
    const el = scrollRef.current;
    if (!el) return;
    const fromBottom = el.scrollHeight - el.scrollTop - el.clientHeight;
    stickToBottomRef.current = fromBottom < 80;
    setAwayFromBottom(fromBottom > 300);
    follow(stickToBottomRef.current);
  };

  const jumpToLatest = () => {
    const el = scrollRef.current;
    if (!el) return;
    stickToBottomRef.current = true;
    // A smooth scroll would unstick while a reply streams in.
    if (!messageWindow.atEnd) flushSync(showLatest);
    const smooth = messageWindow.atEnd && !session.isGenerating && !window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    el.scrollTo({ top: el.scrollHeight, behavior: smooth ? 'smooth' : 'auto' });
  };

  const [personaCheck, setPersonaCheck] = useState<{ id?: string; name: string } | null>(null);
  const [quietPersonaCheck, setQuietPersonaCheck] = useState(false);

  const sendNow = useCallback((text: string) => {
    setInput('');
    showLatest();
    void session.send(text).then((sent) => {
      if (!sent) setInput((current) => current || text);
    });
  }, [session, showLatest]);

  const handleSend = useCallback(() => {
    if (session.isGenerating) return;
    if (!input.trim() && lastRole !== 'user') return;
    const lastMine = [...path].reverse().find((n) => n.role === 'user');
    if (input.trim() && session.personaWarning && lastMine?.personaId && session.personaId && lastMine.personaId !== session.personaId) {
      setQuietPersonaCheck(false);
      setPersonaCheck({
        id: session.personaAvatars.has(lastMine.personaId) ? lastMine.personaId : undefined,
        name: lastMine.userName || 'another persona',
      });
      return;
    }
    sendNow(input);
  }, [input, lastRole, path, session, sendNow]);

  const resolvePersonaCheck = async (switchBack: boolean) => {
    const check = personaCheck;
    setPersonaCheck(null);
    if (!check) return;
    if (quietPersonaCheck) void characterSettingsService.setPersonaWarning(false);
    if (switchBack && check.id) await session.setPersona(check.id);
    sendNow(input);
  };

  const keepGuide = () => setRecentGuides(addRecentGuide(chatId, recentGuides, input));

  /** Swaps the text in the box, keeping the old text recoverable. */
  const replaceInput = (text: string) => {
    keepGuide();
    setInput(text);
    inputRef.current?.focus();
  };

  const handleImpersonate = async () => {
    const text = await session.impersonate(input);
    if (!text) return;
    replaceInput(text);
    // The box is gone when the chat was left meanwhile, so keep the text for the next visit.
    saveUnsentText(chatId, text);
    saveAIText(chatId, text);
  };

  const handleGuide = (mode: GuideMode) => {
    keepGuide();
    showLatest();
    void session.guide(mode, input);
  };

  const handleNewChat = async () => {
    if (!character) return;
    try {
      const chat = await chatService.createChat(character);
      navigate(`/chat/${characterId}/${chat.id}`);
    } catch (error) {
      console.error('[ChatPage] Failed to create chat', error);
      showEphemeralToast({ type: 'error', title: "Couldn't create the chat." });
    }
  };

  const runAtBottom = useCallback((action: () => Promise<void>) => {
    stickToBottomRef.current = true;
    void action();
  }, []);

  /** After a change of branch: a pinned view lands at the end, so it needs only the latest messages. */
  const trimIfPinned = useCallback(() => {
    if (stickToBottomRef.current) showLatest();
  }, [showLatest]);

  const { openBranch, resumeBranch, renameBranch, deleteBranch, undoDelete: restoreDeleted, undoMoves } = session;
  const closePanelOnPhone = useCallback(() => {
    if (!window.matchMedia('(min-width: 1024px)').matches) closePanel();
  }, [closePanel]);
  const showChat = useCallback(() => {
    if (branchView === 'map') closePanel();
    else closePanelOnPhone();
  }, [branchView, closePanel, closePanelOnPhone]);
  const goToBranch = useCallback((nodeId: string) => {
    stickToBottomRef.current = true;
    void openBranch(nodeId).then(showLatest);
    showChat();
  }, [openBranch, showLatest, showChat]);
  const goToSplit = useCallback((nodeId: string) => {
    stickToBottomRef.current = false;
    const show = () => setReveal((prev) => ({ id: nodeId, n: (prev?.n ?? 0) + 1 }));
    if (path.some((node) => node.id === nodeId)) show();
    else void openBranch(nodeId).then(show);
    showChat();
  }, [path, openBranch, showChat]);
  const removeBranch = useCallback((branchId: string) => {
    if (path.some((node) => node.id === branchId)) {
      stickToBottomRef.current = true;
      void deleteBranch(branchId).then(showLatest);
    } else void deleteBranch(branchId);
    // The side panel would cover Undo there; the full panel has its own.
    if (branchView === 'panel') closePanelOnPhone();
  }, [path, deleteBranch, showLatest, branchView, closePanelOnPhone]);
  const undoDelete = useCallback(() => {
    if (undoMoves) {
      stickToBottomRef.current = true;
      void restoreDeleted().then(showLatest);
    } else void restoreDeleted();
  }, [undoMoves, restoreDeleted, showLatest]);
  const backToBranch = useCallback(() => {
    stickToBottomRef.current = true;
    void resumeBranch().then(showLatest);
    if (branchView === 'map') closePanel();
  }, [resumeBranch, showLatest, branchView, closePanel]);
  const showBranchPanel = useCallback(() => showBranchView('panel'), [showBranchView]);
  const showBranchMap = useCallback(() => showBranchView('map'), [showBranchView]);

  const {
    setSwipe, swipeNext, editMessage, editAndRegenerate, deleteMessage, deleteSwipe, setHidden, branchFrom, regenerate, continueLast,
  } = session;
  const [openEdits, setOpenEdits] = useState(0);
  const canGenerate = openEdits === 0;
  const trackEdit = useCallback(() => {
    setOpenEdits((count) => count + 1);
    return () => setOpenEdits((count) => count - 1);
  }, []);
  const actions = useMemo<ChatMessageActions>(
    () => ({
      setSwipe, swipeNext, editMessage, editAndRegenerate, deleteMessage, deleteSwipe, setHidden, branchFrom, regenerate, continueLast,
      runAtBottom,
      trackEdit,
      openBranches: (parentId) => {
        setBranchFocus({ parentId });
        setPanel('branches');
      },
      openGreetings: () => setPanel('greetings'),
      inspect: (nodeId) => {
        setInspecting(nodeId);
        setPanel('inspector');
      },
      summarizeFrom: (startId) => setRange((prev) => ({ startId, endId: prev?.endId ?? null })),
      summarizeTo: (endId) => setRange((prev) => prev && { ...prev, endId }),
    }),
    [setSwipe, swipeNext, editMessage, editAndRegenerate, deleteMessage, deleteSwipe, setHidden, branchFrom, regenerate, continueLast, runAtBottom, trackEdit],
  );

  const closeNewSummary = () => {
    if (writing) saveUnsavedSummary(chatId, writing.startId, writing.endId, '');
    setWriting(null);
  };

  const summarizeRange = async () => {
    if (!picked?.complete) return;
    const endId = picked.nodes[picked.nodes.length - 1].id;
    stickToBottomRef.current = false;
    if (!(await session.writeSummary(picked.startId, endId))) return;
    setRange(null);
    setSavedSummary({ id: endId });
  };

  const saveNewSummary = async (text: string) => {
    if (!newSummary) return;
    stickToBottomRef.current = false;
    await session.setSummary(newSummary.endId, { startId: newSummary.startId, text });
    closeNewSummary();
    setRange(null);
    setSavedSummary({ id: newSummary.endId });
  };

  const shortcutRef = useRef<(event: KeyboardEvent) => void>(() => undefined);
  useEffect(() => {
    shortcutRef.current = (event) => {
      if (event.defaultPrevented || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
      if (settingsOpen || document.querySelector('dialog[open], [aria-modal="true"]')) return;
      if (event.key === 'Escape') {
        if (session.isGenerating) {
          event.preventDefault();
          session.stop();
        } else if (range && !newSummary) {
          event.preventDefault();
          setRange(null);
        }
        return;
      }
      if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
      const target = event.target instanceof HTMLElement ? event.target : null;
      const typing = target?.closest('input, textarea, select, [contenteditable="true"]');
      if (typing && !(target === inputRef.current && input === '')) return;
      if (session.isGenerating) return;
      const tip = path.at(-1);
      if (!tip || leafFolded || tip.role !== 'character' || childrenOf(tree, tip.id).length > 0) return;
      if (scrollRef.current?.querySelector(`[data-message="${CSS.escape(tip.id)}"] textarea`)) return;
      if (event.key === 'ArrowLeft') {
        if (tip.activeSwipe === 0) return;
        event.preventDefault();
        void session.setSwipe(tip.id, tip.activeSwipe - 1);
      } else {
        event.preventDefault();
        if (!canGenerate && tip.activeSwipe >= tip.swipes.length - 1) return;
        runAtBottom(() => session.swipeNext(tip.id));
      }
    };
  });
  useEffect(() => {
    // On window, so panels and menus that close on Esc get the key first.
    const onKey = (event: KeyboardEvent) => shortcutRef.current(event);
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  if (session.notFound || character === null) {
    return (
      <div className="h-dvh flex flex-col items-center justify-center gap-3 bg-bg text-fg">
        <p className="text-sm text-fg-muted">This chat no longer exists.</p>
        <button onClick={() => navigate(`/chat/${characterId}`)} className="text-sm text-accent hover:underline">
          Back to chats
        </button>
      </div>
    );
  }

  const busy = session.isGenerating;
  const branchProps = {
    tree,
    path,
    chat: session.chat,
    names,
    focusParentId: branchFocus?.parentId,
    busy,
    onOpen: goToBranch,
    onShowSplit: goToSplit,
    onRename: renameBranch,
    onDelete: removeBranch,
    onBack: backToBranch,
    onClose: closePanel,
  };

  const renderMessage = (node: VaultChatNode, folded: boolean, scrolled = messageWindow.moved) => {
    const isCharacter = node.role === 'character';
    return (
      <ChatPathMessage
        key={node.id}
        node={node}
        number={path.indexOf(node) + 1}
        names={names}
        draft={draft?.nodeId === node.id ? draft : null}
        isLast={node.id === leaf?.id}
        folded={folded}
        rangeSpot={spots.get(node.id)}
        canEndRange={!newSummary && !!picked?.ends.has(node.id)}
        hasChildren={childrenOf(tree, node.id).length > 0}
        siblingCount={childrenOf(tree, node.parentId).length}
        deleteCount={messageCounts.get(node.id)}
        thumbnail={isCharacter ? portrait : node.personaId && session.personaAvatars.get(node.personaId)}
        senderId={isCharacter ? characterId : node.personaId}
        style={style}
        showReasoning={showReasoning}
        busy={busy}
        openEdits={openEdits}
        editRequest={editRequest?.id === node.id ? editRequest.n : undefined}
        quiet={scrolled}
        actions={actions}
      />
    );
  };

  return (
    <div
      className="h-dvh flex flex-col bg-bg text-fg overflow-hidden"
      style={{ '--chat-scale': CHAT_TEXT_SCALE[session.textSize] } as React.CSSProperties}
    >
      <ConfirmDialog
        open={!!personaCheck}
        title="Different persona"
        message={`Your earlier messages here were written as ${personaCheck?.name}. You're now ${names.user}. Continue with the new persona?`}
        confirmLabel={`Continue as ${names.user}`}
        secondaryLabel={personaCheck?.id ? `Switch back to ${personaCheck.name}` : undefined}
        onSecondary={() => void resolvePersonaCheck(true)}
        onConfirm={() => void resolvePersonaCheck(false)}
        onCancel={() => setPersonaCheck(null)}
      >
        <label className="mt-3 flex items-center gap-2 text-sm text-fg-muted">
          <input type="checkbox" className="size-4 accent-accent" checked={quietPersonaCheck}
            onChange={(event) => setQuietPersonaCheck(event.target.checked)} />
          Don't show this again
        </label>
      </ConfirmDialog>
      <CharacterSettingsPanel
        key={settingsTab}
        isOpen={settingsOpen}
        onClose={() => setSettingsOpen(false)}
        initialTab={settingsTab}
        chatCharacterId={characterId}
      />

      <div className="flex-1 min-h-0 flex">
        <div className="flex-1 min-w-0 flex flex-col">
          <ChatPageHeader
            characterId={characterId}
            title={character?.name ?? ''}
            vaultLabel={character?.vaultLabel?.trim()}
            chatId={chatId}
            chatTitle={session.chat?.title}
            branchTitle={currentBranch?.parent ? branchTitle(currentBranch, names) : undefined}
            onShowBranches={() => {
              setBranchFocus(undefined);
              setPanel('branches');
            }}
            onOpenChat={(id) => navigate(`/chat/${characterId}/${id}`)}
            onNewChat={() => void handleNewChat()}
            onRenameChat={(title) => void session.renameChat(title)}
            thumbnail={character?.thumbnailData}
            personaId={session.personaId}
            personaName={names.user}
            width={width}
            backLabel="Back to chats"
            onBack={() => navigate(`/chat/${characterId}`)}
          >
            <ChatAIMenu
              ai={session.ai}
              sampler={session.sampler}
              buttonClassName={headerButtonClass(false)}
              onOpenSettings={() => openSettings('ai')}
            />
            <button
              onClick={() => togglePanel('note')}
              aria-pressed={panel === 'note'}
              className={headerButtonClass(panel === 'note')}
              title="Author's note"
              aria-label="Author's note"
            >
              <NotebookPen className="w-4 h-4" />
              {session.chat?.authorsNote?.text.trim() && (
                <span className="absolute top-1.5 right-1.5 w-1.5 h-1.5 rounded-full bg-accent" />
              )}
            </button>
            <button
              onClick={() => togglePanel('branches')}
              aria-pressed={panel === 'branches'}
              className={headerButtonClass(panel === 'branches')}
              title="Branches"
              aria-label="Branches"
            >
              <GitBranch className="w-4 h-4" />
            </button>
            <button
              onClick={() => togglePanel('inspector')}
              aria-pressed={panel === 'inspector'}
              className={`hidden sm:block ${headerButtonClass(panel === 'inspector')}`}
              title="Prompt inspector"
              aria-label="Prompt inspector"
            >
              <ScanText className="w-4 h-4" />
            </button>
            <button
              onClick={() => openSettings('chat')}
              className="-mr-2 p-2 rounded-lg text-fg-muted hover:text-accent hover:bg-accent-soft transition-colors"
              title="Chat settings"
              aria-label="Chat settings"
            >
              <Settings className="w-4 h-4" />
            </button>
          </ChatPageHeader>

          <main ref={scrollRef} onScroll={handleScroll} className="flex-1 overflow-y-auto [scrollbar-gutter:stable_both-edges]"
            style={path.length > DRAWN_WHOLE ? { overflowAnchor: 'none' } : undefined}
          >
            <div ref={contentRef} className={`${width} mx-auto ${LIST_CLASS[style]}`} style={roleplayVars}>
              {messageWindow.rows.map((row) => {
                if ('height' in row) return <div key={row.key} aria-hidden className="shrink-0" style={{ height: row.height }} />;
                const { item } = row;
                return isSummary(item) ? (
                  <ChatSummaryBlock
                    key={row.key}
                    quiet={messageWindow.moved}
                    trackEdit={trackEdit}
                    canGenerate={canGenerate}
                    summary={item}
                    names={names}
                    style={style}
                    busy={busy}
                    open={openSummaries.has(item.node.id)}
                    onEdit={(text) => void session.setSummary(item.node.id, { ...item.node.summary, startId: item.nodes[0].id, text })}
                    draft={summaryDraft?.endId === item.node.id ? summaryDraft : undefined}
                    showReasoning={showReasoning}
                    onToggle={() => {
                      stickToBottomRef.current = false;
                      showOriginals(item.node.id, !openSummaries.has(item.node.id));
                    }}
                    onRegenerate={() => {
                      stickToBottomRef.current = false;
                      void session.writeSummary(item.nodes[0].id, item.node.id);
                    }}
                    onRestore={() => {
                      stickToBottomRef.current = false;
                      showOriginals(item.node.id, false);
                      void session.setSummary(item.node.id, undefined);
                    }}
                    renderOriginals={(className) => (
                      <ChatSummaryOriginals
                        nodes={item.nodes}
                        scrollRef={scrollRef}
                        className={className}
                        reveal={reveal && item.nodes.some((node) => node.id === reveal.id) ? reveal : undefined}
                        isPinnedToEnd={() => stickToBottomRef.current}
                        renderMessage={(node, scrolled) => renderMessage(node, true, scrolled || messageWindow.moved)}
                      />
                    )}
                  />
                ) : (
                  <React.Fragment key={row.key}>
                    {renderMessage(item, false)}
                    {summaryDraft?.endId === item.id && <ChatSummaryDraft style={style} draft={summaryDraft} showReasoning={showReasoning} />}
                    {newSummary && item.id === newSummary.endId && (
                      <div className={inset}>
                        <ChatSummaryEditor
                          original=""
                          unsaved={newSummary.text}
                          busy={busy}
                          trackEdit={trackEdit}
                          onChange={(text) => saveUnsavedSummary(chatId, newSummary.startId, newSummary.endId, text)}
                          onSave={(text) => void saveNewSummary(text)}
                          onClose={closeNewSummary}
                        />
                      </div>
                    )}
                  </React.Fragment>
                );
              })}

              {draft?.mode === 'reply' && (
                <ChatMessageItem
                  node={{
                    id: 'draft',
                    chatId,
                    parentId: leaf?.id ?? null,
                    role: 'character',
                    swipes: [draft.text],
                    activeSwipe: 0,
                    createdAt: '',
                  }}
                  number={path.length + 1}
                  name={names.char}
                  thumbnail={portrait}
                  senderId={characterId}
                  style={style}
                  text={draft.text}
                  reasoning={showReasoning ? draft.reasoning : undefined}
                  rawText={draft.text}
                  streaming
                  busy
                  onEdit={() => undefined}
                  onDelete={() => undefined}
                />
              )}

              {leafHasChildren && !busy && (
                <div className={`flex items-center gap-2 rounded-xl border border-dashed border-border px-4 py-2.5 text-sm text-fg-muted ${inset}`}>
                  <GitBranch className="w-4 h-4 shrink-0" />
                  <span className="flex-1">New branch from here</span>
                  <button onClick={() => void resumeBranch().then(trimIfPinned)} className="font-medium text-accent hover:underline">
                    Back to previous branch
                  </button>
                </div>
              )}

              {session.overflow > 0 && (
                <div role="status" className="p-2 text-sm text-fg-muted">
                  World info budget reached. Entries skipped: {session.overflow}
                </div>
              )}
              {session.error && (
                <div className={`flex items-start gap-3 rounded-xl border border-danger/40 bg-danger-soft text-danger-soft-fg px-4 py-3 text-sm ${inset}`}>
                  <span className="flex-1">{session.error}</span>
                  {session.needsSetup && (
                    <button onClick={() => openSettings('ai')} className="font-medium hover:underline shrink-0">
                      Open Settings
                    </button>
                  )}
                  {lastRole === 'user' && (
                    <button
                      onClick={() => void session.generate()}
                      disabled={!canGenerate}
                      className="disabled:opacity-40 disabled:no-underline flex items-center gap-1 font-medium hover:underline shrink-0"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                      Retry
                    </button>
                  )}
                </div>
              )}
            </div>
          </main>

          {awayFromBottom && (
            <div className="relative">
              <button
                onClick={jumpToLatest}
                className="absolute bottom-3 left-1/2 -translate-x-1/2 z-10 flex items-center gap-1.5 rounded-full border border-border bg-surface px-3 py-1.5 text-xs font-medium text-fg-muted shadow-lg hover:text-accent transition-colors"
                aria-label="Jump to latest"
              >
                <ArrowDown className="w-3.5 h-3.5" />
                {busy ? <span className="w-1.5 h-1.5 rounded-full bg-accent animate-pulse" /> : null}
                Latest
              </button>
            </div>
          )}

          <footer className="shrink-0 border-t border-border bg-surface/80 backdrop-blur-xl">
            {session.deletedCount > 0 && !busy && (
              <div className={`${width} mx-auto px-4 sm:px-6 pt-2`}>
                <ChatDeletedBar label={`Deleted ${countMessages(session.deletedCount)}`} onUndo={undoDelete} onDismiss={session.dismissDeleted} />
              </div>
            )}
            {session.canUndoSwipe && !busy && (
              <div className={`${width} mx-auto px-4 sm:px-6 pt-2`}>
                <ChatDeletedBar label="Swipe deleted" onUndo={() => void session.undoDeleteSwipe()} onDismiss={session.dismissDeletedSwipe} />
              </div>
            )}
            {session.canUndoReplace && !busy && (
              <div className={`${width} mx-auto px-4 sm:px-6 pt-2`}>
                <ChatDeletedBar label="Reply replaced" onUndo={() => void session.undoReplace()} onDismiss={session.dismissReplaced} />
              </div>
            )}
            {session.summaryError && !busy && (
              <div className={`${width} mx-auto px-4 sm:px-6 pt-2`}>
                <div role="alert" className="flex items-center gap-3 rounded-xl border border-danger/40 bg-danger-soft py-1 pl-4 pr-1 text-sm text-danger-soft-fg">
                  <span className="flex-1 py-1.5">{session.summaryError}</span>
                  <button onClick={session.dismissSummaryError} className="rounded-lg p-2 hover:opacity-70" aria-label="Dismiss">
                    <X className="w-4 h-4" />
                  </button>
                </div>
              </div>
            )}
            {suggestedRange && !picked && !busy && (
              <div className={`${width} mx-auto px-4 sm:px-6 pt-2`}>
                <ChatSummaryReminder
                  range={suggestedRange}
                  onChoose={() => setRange(suggestedRange)}
                  onPutOff={() => void session.putOffSummary()}
                />
              </div>
            )}
            {picked && !newSummary && !busy && (
              <div className={`${width} mx-auto px-4 sm:px-6 pt-2`}>
                <ChatSummaryBar
                  range={picked}
                  canGenerate={canGenerate}
                  onSummarize={() => void summarizeRange()}
                  startText={messageSnippet(picked.nodes[0], names).slice(0, 200)}
                  onWrite={() => {
                    const endId = picked.nodes[picked.nodes.length - 1].id;
                    setWriting({ startId: picked.startId, endId, text: '' });
                  }}
                  onCancel={() => {
                    setRange(null);
                    session.dismissSummaryError();
                  }}
                />
              </div>
            )}
            <div className={`${width} mx-auto px-4 sm:px-6 pt-1.5 flex items-center justify-end`}>
              {session.guides && (
                <ChatGuideBar
                  hasText={input.trim() !== ''}
                  busy={busy || !session.chat}
                  canRewrite={lastRole === 'character' && !!leaf?.parentId && !leafHasChildren && !leafFolded}
                  canGenerate={canGenerate}
                  recent={recentGuides}
                  onRecover={replaceInput}
                  onGuide={handleGuide}
                />
              )}
              <ChatTokenMeter
                prompt={session.preview}
                active={panel === 'inspector'}
                compact={session.guides}
                onClick={() => togglePanel('inspector')}
              />
            </div>
            <div className={`${width} mx-auto px-4 sm:px-6 pb-3 pt-1`}>
            <div className="flex items-end gap-1 rounded-2xl border border-border bg-surface p-1.5 focus-within:border-accent focus-within:ring-2 focus-within:ring-accent/25 transition-colors">
              <ChatPersonaMenu
                name={names.user}
                avatar={session.userAvatar}
                disabled={busy}
                current={session.personaId}
                chatPersonaId={session.chatPersonaId}
                onChoose={session.setPersona}
              />
              <button
                onClick={() => void handleImpersonate()}
                disabled={busy || !canGenerate || !session.chat || (!session.guides && input.trim() !== '')}
                className="p-2.5 rounded-xl text-fg-muted hover:text-accent hover:bg-accent-soft disabled:opacity-40 disabled:hover:bg-transparent disabled:hover:text-fg-muted transition-colors"
                title="Impersonate"
                aria-label="Impersonate"
              >
                <VenetianMask className="w-4 h-4" />
              </button>
              <textarea
                ref={inputRef}
                value={composerText}
                readOnly={impersonating}
                onChange={(e) => setInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'ArrowUp' && input === '' && !busy) {
                    const mine = [...items].reverse().find((n) => !isSummary(n) && n.role === 'user');
                    if (mine && !isSummary(mine)) {
                      e.preventDefault();
                      flushSync(() => placeNode(mine.id));
                      setEditRequest((prev) => ({ id: mine.id, n: (prev?.n ?? 0) + 1 }));
                    }
                    return;
                  }
                  if (e.key !== 'Enter' || e.shiftKey || e.nativeEvent.isComposing) return;
                  const withModifier = e.ctrlKey || e.metaKey;
                  if (session.enterToSend ? !e.altKey : withModifier) {
                    e.preventDefault();
                    if (canGenerate) handleSend();
                  }
                }}
                rows={1}
                placeholder={
                  impersonating
                    ? `${draft.reasoning ? 'Thinking' : 'Writing'} as ${names.user}…`
                    : `Message ${names.char}`
                }
                className={`flex-1 resize-none bg-transparent px-2 py-2 ${CHAT_TEXT} leading-relaxed outline-none! ${impersonating && !draft.text ? 'animate-pulse' : ''}`}
                aria-label="Message"
              />
              {session.guides && !busy && input.trim() !== '' && (
                <button
                  onClick={() => replaceInput('')}
                  className="p-2.5 rounded-xl text-fg-muted hover:text-accent hover:bg-accent-soft transition-colors"
                  title="Clear"
                  aria-label="Clear"
                >
                  <X className="w-4 h-4" />
                </button>
              )}
              {busy ? (
                <button
                  onClick={session.stop}
                  className="p-2.5 rounded-xl bg-surface border border-border text-fg hover:text-danger transition-colors"
                  title="Stop"
                  aria-label="Stop"
                >
                  <Square className="w-4 h-4" />
                </button>
              ) : (
                <button
                  onClick={handleSend}
                  disabled={!canGenerate || !session.chat || (!input.trim() && lastRole !== 'user')}
                  className="p-2.5 rounded-xl bg-accent text-accent-fg hover:opacity-90 disabled:opacity-40 transition-all active:scale-95"
                  title={canGenerate ? 'Send' : 'Finish editing first'}
                  aria-label="Send"
                >
                  <SendHorizontal className="w-4 h-4" />
                </button>
              )}
            </div>
            </div>
          </footer>
        </div>
        {panel === 'inspector' && (
          <ChatPromptInspector
            preview={session.preview}
            lastSent={session.lastSent}
            message={inspectedMessage}
            onClose={closePanel}
          />
        )}
        {panel === 'branches' && branchView === 'panel' && (
          <ChatBranchesPanel {...branchProps} onExpand={showBranchMap} />
        )}
        {panel === 'branches' && branchView === 'map' && (
          <ChatBranchCanvas
            {...branchProps}
            deletedCount={session.deletedCount}
            onUndo={undoDelete}
            onDismissDeleted={session.dismissDeleted}
            onShowPanel={showBranchPanel}
          />
        )}
        {panel === 'greetings' && openGreeting && (
          <ChatGreetingsPanel
            greeting={openGreeting}
            names={names}
            onPick={(index) => {
              stickToBottomRef.current = false;
              void session.setSwipe(openGreeting.id, index).then(() => scrollRef.current?.scrollTo({ top: 0 }));
              if (!window.matchMedia('(min-width: 1024px)').matches) closePanel();
            }}
            onClose={closePanel}
          />
        )}
        {panel === 'note' && (
          <ChatAuthorsNotePanel
            note={session.chat?.authorsNote}
            onChange={(note) => void session.setAuthorsNote(note)}
            onClose={closePanel}
          />
        )}
      </div>
    </div>
  );
}

export function ChatPage(): React.ReactElement | null {
  const { characterId, chatId } = useParams<{ characterId: string; chatId: string }>();
  if (!characterId || !chatId) return null;
  return <ChatView key={chatId} characterId={characterId} chatId={chatId} />;
}
