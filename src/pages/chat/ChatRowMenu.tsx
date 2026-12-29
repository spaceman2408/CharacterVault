import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { EllipsisVertical, Pencil, Trash2 } from 'lucide-react';

interface ChatRowMenuProps {
  title: string;
  onRename: () => void;
  onDelete: () => void;
}

const MENU_HEIGHT = 92;
const itemClass = 'flex w-full items-center gap-2 rounded-lg px-2 py-2 text-left text-sm transition-colors outline-none!';

export function ChatRowMenu({ title, onRename, onDelete }: ChatRowMenuProps): React.ReactElement {
  const [position, setPosition] = useState<{ top: number; right: number } | null>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const open = position !== null;

  useEffect(() => {
    if (!open) return;
    menuRef.current?.querySelector('button')?.focus({ preventScroll: true });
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
        const items = [...(menuRef.current?.querySelectorAll('button') ?? [])];
        const step = event.key === 'ArrowDown' ? 1 : -1;
        const index = items.indexOf(document.activeElement as HTMLButtonElement);
        items[(index + step + items.length) % items.length]?.focus();
      }
    };
    document.addEventListener('pointerdown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    window.addEventListener('scroll', close, true);
    window.addEventListener('resize', close);
    return () => {
      document.removeEventListener('pointerdown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('scroll', close, true);
      window.removeEventListener('resize', close);
    };
  }, [open]);

  const toggle = () => {
    if (open) {
      setPosition(null);
      return;
    }
    const rect = buttonRef.current?.getBoundingClientRect();
    if (!rect) return;
    const below = rect.bottom + 4;
    setPosition({
      top: below + MENU_HEIGHT > window.innerHeight ? rect.top - MENU_HEIGHT - 4 : below,
      right: document.documentElement.clientWidth - rect.right,
    });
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
        className={`shrink-0 rounded-lg p-2 transition-colors hover:bg-hover hover:text-fg ${open ? 'bg-hover text-fg' : 'text-fg-muted'}`}
        aria-label={`Options for ${title}`}
        aria-expanded={open}
        aria-haspopup="menu"
      >
        <EllipsisVertical className="size-4" />
      </button>
      {open &&
        createPortal(
          <div
            ref={menuRef}
            role="menu"
            aria-label={`Options for ${title}`}
            className="fixed z-9999 w-40 rounded-xl border border-border bg-surface p-1 shadow-xl"
            style={position}
          >
            <button type="button" role="menuitem" onClick={() => pick(onRename)} className={`${itemClass} text-fg hover:bg-hover focus:bg-hover`}>
              <Pencil className="size-4 shrink-0 text-fg-muted" />
              Rename
            </button>
            <button type="button" role="menuitem" onClick={() => pick(onDelete)} className={`${itemClass} text-danger hover:bg-danger-soft focus:bg-danger-soft`}>
              <Trash2 className="size-4 shrink-0" />
              Delete
            </button>
          </div>,
          document.body,
        )}
    </>
  );
}
