import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useLiveQuery } from 'dexie-react-hooks';
import { Check, ChevronDown, MessageSquarePlus, PanelLeft, Pencil } from 'lucide-react';
import { chatService } from '../../services/chat';
import { formatRelativeTime } from '../../components/vault/utils';
import { useCharactersToggle } from './useCharactersToggle';

interface ChatSwitcherProps {
  characterId: string;
  characterName: string;
  chatId: string;
  title: string;
  onOpen: (chatId: string) => void;
  onNewChat: () => void;
  onRename: () => void;
}

const itemClass =
  'flex w-full items-center gap-2 rounded-lg px-2 py-2 text-left text-sm text-fg transition-colors outline-none! hover:bg-hover focus:bg-hover';

/** The chat's name in the header; opens the character's other chats. */
export function ChatSwitcher({ characterId, characterName, chatId, title, onOpen, onNewChat, onRename }: ChatSwitcherProps): React.ReactElement {
  const [position, setPosition] = useState<{ top: number; left: number } | null>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const open = position !== null;
  const characters = useCharactersToggle();
  const chats = useLiveQuery(
    () => (open ? chatService.listChatPreviews(characterId, characterName) : undefined),
    [open, characterId, characterName],
  );
  const ready = open && chats !== undefined;

  useEffect(() => {
    if (!ready) return;
    menuRef.current?.querySelector<HTMLElement>('[aria-checked="true"]')?.focus();
  }, [ready]);

  useEffect(() => {
    if (!open) return;
    const close = () => setPosition(null);
    const onPointerDown = (event: PointerEvent) => {
      const target = event.target as Node;
      if (buttonRef.current?.contains(target) || menuRef.current?.contains(target)) return;
      close();
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Tab') close();
      if (event.key === 'Escape') {
        event.preventDefault();
        close();
        buttonRef.current?.focus();
      }
      if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
        event.preventDefault();
        const items = [...(menuRef.current?.querySelectorAll('button') ?? [])].filter((item) => item.offsetParent);
        const step = event.key === 'ArrowDown' ? 1 : -1;
        const index = items.indexOf(document.activeElement as HTMLButtonElement);
        items[(index + step + items.length) % items.length]?.focus();
      }
    };
    document.addEventListener('pointerdown', onPointerDown);
    // Capturing, so Esc closes this menu before an open side panel sees it.
    document.addEventListener('keydown', onKeyDown, true);
    window.addEventListener('resize', close);
    return () => {
      document.removeEventListener('pointerdown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown, true);
      window.removeEventListener('resize', close);
    };
  }, [open]);

  const toggle = () => {
    if (open) {
      setPosition(null);
      return;
    }
    const rect = buttonRef.current?.getBoundingClientRect();
    if (rect) setPosition({ top: rect.bottom + 6, left: Math.max(8, Math.min(rect.left, window.innerWidth - 328)) });
  };

  const pick = (action: () => void) => {
    setPosition(null);
    action();
  };

  return (
    <>
      <button
        ref={buttonRef}
        type="button"
        onClick={toggle}
        className="flex max-w-full items-center gap-1 rounded-md text-left text-xs text-fg-muted transition-colors hover:text-accent"
        aria-label={`Chat: ${title}. Switch chat`}
        aria-expanded={open}
        aria-haspopup="menu"
      >
        <span className="truncate">{title}</span>
        <ChevronDown aria-hidden="true" className={`size-3.5 shrink-0 transition-transform ${open ? 'rotate-180' : ''}`} />
      </button>
      {open &&
        createPortal(
          <div
            ref={menuRef}
            role="menu"
            aria-label="Switch chat"
            className="fixed z-9999 w-80 max-w-[calc(100vw-1rem)] overflow-hidden rounded-xl border border-border bg-surface shadow-xl"
            style={position}
          >
            <div className="max-h-[min(24rem,60dvh)] overflow-y-auto overscroll-contain p-1">
              {chats?.map((chat) => {
                const current = chat.id === chatId;
                return (
                  <button
                    key={chat.id}
                    type="button"
                    role="menuitemradio"
                    aria-checked={current}
                    onClick={() => pick(() => !current && onOpen(chat.id))}
                    className={itemClass}
                  >
                    <span className="min-w-0 flex-1">
                      <span className="flex items-baseline gap-2">
                        <span className="min-w-0 flex-1 truncate font-medium">{chat.title}</span>
                        <span className="shrink-0 text-xs text-fg-muted">{formatRelativeTime(chat.updatedAt)}</span>
                      </span>
                      <span className="block truncate text-xs text-fg-muted">{chat.preview?.text ?? 'No messages yet'}</span>
                    </span>
                    <Check aria-hidden="true" className={`size-4 shrink-0 text-accent ${current ? '' : 'invisible'}`} />
                  </button>
                );
              })}
            </div>
            <div className="border-t border-border p-1">
              <button type="button" role="menuitem" onClick={() => pick(onNewChat)} className={itemClass}>
                <MessageSquarePlus aria-hidden="true" className="size-4 shrink-0 text-fg-muted" />
                New chat
              </button>
              <button type="button" role="menuitem" onClick={() => pick(onRename)} className={itemClass}>
                <Pencil aria-hidden="true" className="size-4 shrink-0 text-fg-muted" />
                Rename this chat
              </button>
              {/* Phones have no room for the header button. */}
              <button type="button" role="menuitem" onClick={() => pick(characters.toggle)} className={`${itemClass} sm:hidden`}>
                <PanelLeft aria-hidden="true" className="size-4 shrink-0 text-fg-muted" />
                Switch character
              </button>
            </div>
          </div>,
          document.body,
        )}
    </>
  );
}
