import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { GuideRegenerateIcon, GuideReplyIcon, GuideSwipeIcon, RecoverIcon } from './chatGuideIcons';
import type { GuideMode } from './useChatSession';

interface ChatGuideBarProps {
  hasText: boolean;
  busy: boolean;
  /** The latest message is a reply that can be written again. */
  canRewrite: boolean;
  canGenerate: boolean;
  /** Newest first. */
  recent: readonly string[];
  onRecover: (text: string) => void;
  onGuide: (mode: GuideMode) => void;
}

const buttonClass =
  'rounded-lg p-2 text-fg-muted transition-colors hover:bg-accent-soft hover:text-accent aria-expanded:bg-accent-soft aria-expanded:text-accent disabled:opacity-40 disabled:hover:bg-transparent disabled:hover:text-fg-muted';

const GUIDES = [
  { mode: 'reply', label: 'Guide reply', Icon: GuideReplyIcon },
  { mode: 'swipe', label: 'Guide swipe', Icon: GuideSwipeIcon },
  { mode: 'regenerate', label: 'Guide regenerate', Icon: GuideRegenerateIcon },
] as const;

export function ChatGuideBar({ hasText, busy, canRewrite, canGenerate, recent, onRecover, onGuide }: ChatGuideBarProps): React.ReactElement {
  const [position, setPosition] = useState<{ bottom: number; left: number } | null>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const open = position !== null;

  useEffect(() => {
    if (!open) return;
    menuRef.current?.querySelector('button')?.focus();
    const onPointerDown = (event: MouseEvent) => {
      const target = event.target as Node;
      if (buttonRef.current?.contains(target) || menuRef.current?.contains(target)) return;
      setPosition(null);
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      event.preventDefault();
      setPosition(null);
      buttonRef.current?.focus();
    };
    document.addEventListener('mousedown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [open]);

  const toggle = () => {
    const rect = buttonRef.current?.getBoundingClientRect();
    setPosition(open || !rect ? null : { bottom: window.innerHeight - rect.top + 6, left: rect.left });
  };

  return (
    <div className="mr-auto flex items-center gap-0.5">
      <button
        ref={buttonRef}
        type="button"
        onClick={toggle}
        disabled={busy || recent.length === 0}
        className={buttonClass}
        title="Recover text"
        aria-label="Recover text"
        aria-expanded={open}
        aria-haspopup="dialog"
      >
        <RecoverIcon />
      </button>
      {hasText && (
        <>
          <span className="mx-1 h-4 w-px bg-border" />
          {GUIDES.map(({ mode, label, Icon }) => (
            <button
              key={mode}
              type="button"
              onClick={() => onGuide(mode)}
              disabled={busy || !canGenerate || (mode !== 'reply' && !canRewrite)}
              className={buttonClass}
              title={label}
              aria-label={label}
            >
              <Icon />
            </button>
          ))}
        </>
      )}
      {open &&
        createPortal(
          <div
            ref={menuRef}
            role="dialog"
            aria-label="Recover text"
            className="fixed z-9999 max-h-80 w-96 max-w-[calc(100vw-1rem)] overflow-y-auto overscroll-contain rounded-xl border border-border bg-surface p-1 shadow-xl"
            style={{ bottom: position.bottom, left: Math.max(8, Math.min(position.left, window.innerWidth - 392)) }}
          >
            {recent.map((text) => (
              <button
                key={text}
                type="button"
                onClick={() => {
                  setPosition(null);
                  onRecover(text);
                }}
                className="block w-full rounded-lg px-3 py-2 text-left text-sm text-fg hover:bg-hover focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-accent"
              >
                <span className="line-clamp-2 wrap-anywhere">{text}</span>
              </button>
            ))}
          </div>,
          document.body,
        )}
    </div>
  );
}
