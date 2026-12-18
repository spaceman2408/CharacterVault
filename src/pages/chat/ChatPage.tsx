import React, { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { ChevronLeft, ChevronRight, RotateCcw, SendHorizontal, Settings, Square, User } from 'lucide-react';
import type { VaultChatNode } from '../../db/characterTypes';
import { activeText, applyChatMacros, type MacroNames } from '../../services/chat';
import { CharacterSettingsPanel } from '../../components/settings/CharacterSettingsPanel';
import { ChatPageHeader } from './ChatPageHeader';
import { useChatSession } from './useChatSession';
import { useLiveCharacter } from './useLiveCharacter';

interface MessageProps {
  role: VaultChatNode['role'];
  name: string;
  thumbnail?: string;
  text: string;
  streaming?: boolean;
  footer?: React.ReactNode;
}

function Message({ role, name, thumbnail, text, streaming, footer }: MessageProps): React.ReactElement {
  const isUser = role === 'user';
  return (
    <div className="flex gap-3">
      <div className="w-9 h-9 rounded-full overflow-hidden bg-muted shrink-0 flex items-center justify-center">
        {!isUser && thumbnail ? (
          <img src={thumbnail} alt="" className="w-full h-full object-cover object-top" />
        ) : (
          <User className="w-4 h-4 text-fg-muted" />
        )}
      </div>
      <div className="min-w-0 flex-1">
        <div className="text-xs font-semibold text-fg-muted mb-1">{name}</div>
        <div
          className={`rounded-2xl px-4 py-3 text-sm leading-relaxed whitespace-pre-wrap break-words ${
            isUser ? 'bg-accent-soft' : 'bg-surface border border-border'
          }`}
        >
          {text}
          {streaming && <span className="inline-block w-2 h-4 ml-1 align-middle bg-fg-muted animate-pulse" />}
        </div>
        {footer}
      </div>
    </div>
  );
}

function SwipeControls({
  node,
  onSwipe,
}: {
  node: VaultChatNode;
  onSwipe: (index: number) => void;
}): React.ReactElement {
  const count = node.swipes.length;
  const btn =
    'p-1 rounded-md text-fg-muted hover:text-accent hover:bg-accent-soft disabled:opacity-30 disabled:hover:bg-transparent disabled:hover:text-fg-muted';
  return (
    <div className="flex items-center gap-1 mt-1 text-xs text-fg-muted">
      <button
        className={btn}
        disabled={node.activeSwipe <= 0}
        onClick={() => onSwipe(node.activeSwipe - 1)}
        aria-label="Previous greeting"
      >
        <ChevronLeft className="w-4 h-4" />
      </button>
      <span className="tabular-nums">
        {node.activeSwipe + 1} / {count}
      </span>
      <button
        className={btn}
        disabled={node.activeSwipe >= count - 1}
        onClick={() => onSwipe(node.activeSwipe + 1)}
        aria-label="Next greeting"
      >
        <ChevronRight className="w-4 h-4" />
      </button>
    </div>
  );
}

function ChatView({ characterId, chatId }: { characterId: string; chatId: string }): React.ReactElement {
  const navigate = useNavigate();
  const character = useLiveCharacter(characterId);
  const session = useChatSession(chatId, character);
  const [input, setInput] = useState('');
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [settingsTab, setSettingsTab] = useState<'ai' | 'chat'>('chat');
  const openSettings = (tab: 'ai' | 'chat') => {
    setSettingsTab(tab);
    setSettingsOpen(true);
  };
  const scrollRef = useRef<HTMLDivElement>(null);
  const stickToBottomRef = useRef(true);
  const inputRef = useRef<HTMLTextAreaElement>(null);

  const names: MacroNames = { char: character?.name ?? '', user: session.userName };
  const lastRole = session.path.at(-1)?.role;

  useLayoutEffect(() => {
    const el = scrollRef.current;
    if (el && stickToBottomRef.current) el.scrollTop = el.scrollHeight;
  }, [session.path, session.draft, session.error]);

  useEffect(() => {
    const el = inputRef.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${Math.min(el.scrollHeight, 240)}px`;
  }, [input]);

  const handleScroll = () => {
    const el = scrollRef.current;
    if (!el) return;
    stickToBottomRef.current = el.scrollHeight - el.scrollTop - el.clientHeight < 80;
  };

  const handleSend = useCallback(() => {
    if (session.isGenerating) return;
    if (!input.trim() && lastRole !== 'user') return;
    const text = input;
    setInput('');
    stickToBottomRef.current = true;
    void session.send(text);
  }, [input, lastRole, session]);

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

  return (
    <div className="h-dvh flex flex-col bg-bg text-fg overflow-hidden">
      <CharacterSettingsPanel
        key={settingsTab}
        isOpen={settingsOpen}
        onClose={() => setSettingsOpen(false)}
        initialTab={settingsTab}
      />

      <ChatPageHeader
        title={character?.name ?? ''}
        subtitle={session.chat?.title}
        thumbnail={character?.thumbnailData}
        backLabel="Back to chats"
        onBack={() => navigate(`/chat/${characterId}`)}
      >
        <button
          onClick={() => openSettings('chat')}
          className="p-2 rounded-lg text-fg-muted hover:text-accent hover:bg-accent-soft transition-colors"
          title="Chat settings"
          aria-label="Chat settings"
        >
          <Settings className="w-4 h-4" />
        </button>
      </ChatPageHeader>

      <main ref={scrollRef} onScroll={handleScroll} className="flex-1 overflow-y-auto">
        <div className="max-w-4xl mx-auto px-4 sm:px-6 py-6 flex flex-col gap-5">
          {session.path.map((node, index) => {
            const isGreeting = index === 0 && node.role === 'character' && !session.rootHasChildren;
            return (
              <Message
                key={node.id}
                role={node.role}
                name={node.role === 'user' ? names.user : names.char}
                thumbnail={character?.thumbnailData}
                text={applyChatMacros(activeText(node), names)}
                footer={
                  isGreeting && node.swipes.length > 1 ? (
                    <SwipeControls node={node} onSwipe={(i) => void session.setSwipe(node.id, i)} />
                  ) : undefined
                }
              />
            );
          })}

          {session.draft !== null && (
            <Message
              role="character"
              name={names.char}
              thumbnail={character?.thumbnailData}
              text={session.draft}
              streaming
            />
          )}

          {session.error && (
            <div className="flex items-start gap-3 rounded-xl border border-danger/40 bg-danger-soft text-danger-soft-fg px-4 py-3 text-sm">
              <span className="flex-1">{session.error}</span>
              {session.needsSetup ? (
                <button onClick={() => openSettings('ai')} className="font-medium hover:underline shrink-0">
                  Open Settings
                </button>
              ) : (
                lastRole === 'user' && (
                  <button
                    onClick={() => void session.generate()}
                    className="flex items-center gap-1 font-medium hover:underline shrink-0"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    Retry
                  </button>
                )
              )}
            </div>
          )}
        </div>
      </main>

      <footer className="shrink-0 border-t border-border bg-surface/80 backdrop-blur-xl">
        <div className="max-w-4xl mx-auto px-4 sm:px-6 py-3 flex items-end gap-2">
          <textarea
            ref={inputRef}
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
                e.preventDefault();
                handleSend();
              }
            }}
            rows={1}
            placeholder={`Message ${names.char}`}
            className="flex-1 resize-none rounded-xl bg-bg border border-border px-4 py-2.5 text-sm leading-relaxed focus:outline-none focus:border-accent"
            aria-label="Message"
          />
          {session.isGenerating ? (
            <button
              onClick={session.stop}
              className="p-3 rounded-xl bg-surface border border-border text-fg hover:text-danger transition-colors"
              title="Stop"
              aria-label="Stop"
            >
              <Square className="w-4 h-4" />
            </button>
          ) : (
            <button
              onClick={handleSend}
              disabled={!session.chat || (!input.trim() && lastRole !== 'user')}
              className="p-3 rounded-xl bg-accent text-accent-fg hover:opacity-90 disabled:opacity-40 transition-all active:scale-95"
              title="Send"
              aria-label="Send"
            >
              <SendHorizontal className="w-4 h-4" />
            </button>
          )}
        </div>
      </footer>
    </div>
  );
}

export function ChatPage(): React.ReactElement | null {
  const { characterId, chatId } = useParams<{ characterId: string; chatId: string }>();
  if (!characterId || !chatId) return null;
  return <ChatView key={chatId} characterId={characterId} chatId={chatId} />;
}
