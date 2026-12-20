import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Link } from 'react-router-dom';
import { useLiveQuery } from 'dexie-react-hooks';
import { ArrowUpRight, Check, Search } from 'lucide-react';
import type { PersonaEntry } from '../../db/characterTypes';
import { commitPersonas, readPersonaVault } from '../../services/chat/personaVault';
import { showEphemeralToast } from '../../utils/ephemeralToast';
import { usePersonaThumbnails } from '../../hooks/usePersonaThumbnails';
import { ChatAvatar } from './ChatAvatar';

interface ChatPersonaMenuProps {
  name: string;
  avatar?: string;
  disabled?: boolean;
}

const label = (item: PersonaEntry) => item.name.trim() || 'User';

export function ChatPersonaMenu({ name, avatar, disabled }: ChatPersonaMenuProps): React.ReactElement {
  const [position, setPosition] = useState<{ bottom: number; left: number } | null>(null);
  const [search, setSearch] = useState('');
  const buttonRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const open = position !== null;
  const library = useLiveQuery(() => (open ? readPersonaVault(false) : undefined), [open]);
  const thumbnails = usePersonaThumbnails(library?.items.map(item => item.id) ?? [], open);

  const close = (focus = true) => {
    setPosition(null);
    setSearch('');
    if (focus) buttonRef.current?.focus();
  };

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (event: MouseEvent) => {
      const target = event.target as Node;
      if (buttonRef.current?.contains(target) || menuRef.current?.contains(target)) return;
      close(false);
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      event.preventDefault();
      close();
    };
    document.addEventListener('mousedown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [open]);

  const toggle = () => {
    if (open) return close();
    const rect = buttonRef.current?.getBoundingClientRect();
    if (rect) setPosition({ bottom: window.innerHeight - rect.top + 6, left: rect.left });
  };

  const choose = (item: PersonaEntry) => {
    close();
    if (item.id === library?.activeId) return;
    void commitPersonas(current => {
      if (!current.items.some(entry => entry.id === item.id)) throw new Error('This persona no longer exists.');
      return { ...current, activeId: item.id };
    }).catch(error => showEphemeralToast({
      type: 'error', title: 'Could not switch persona', message: error instanceof Error ? error.message : 'Try again.',
    }));
  };

  const items = library?.items ?? [];
  const counts = new Map<string, number>();
  items.forEach(item => counts.set(label(item), (counts.get(label(item)) ?? 0) + 1));
  const detail = (item: PersonaEntry) => item.title?.trim() || ((counts.get(label(item)) ?? 0) > 1 ? item.link?.key : undefined);
  const query = search.trim().toLowerCase();
  const matches = items
    .filter(item => !query || [label(item), item.title, item.description, item.link?.key].some(text => text?.toLowerCase().includes(query)))
    .sort((a, b) => label(a).localeCompare(label(b)));

  return (
    <>
      <button
        ref={buttonRef}
        type="button"
        onClick={toggle}
        disabled={disabled}
        className="p-1.5 rounded-xl hover:bg-accent-soft disabled:opacity-60 transition-colors"
        title={`Persona: ${name}`}
        aria-label={`Persona: ${name}`}
        aria-expanded={open}
        aria-haspopup="dialog"
      >
        <ChatAvatar name={name} src={avatar} tone="user" className="w-7 h-7 rounded-lg" />
      </button>
      {open &&
        createPortal(
          <div
            ref={menuRef}
            role="dialog"
            aria-label="Switch persona"
            className="fixed z-9999 flex w-80 max-w-[calc(100vw-1rem)] flex-col overflow-hidden rounded-xl border border-border bg-surface shadow-xl"
            style={{ bottom: position.bottom, left: Math.min(position.left, window.innerWidth - 328) }}
          >
            <label className="m-2 flex items-center gap-2 rounded-lg border border-border bg-bg px-2 focus-within:border-accent">
              <Search aria-hidden="true" className="size-4 text-fg-muted" />
              <input
                autoFocus
                type="search"
                aria-label="Search personas"
                placeholder="Search personas"
                value={search}
                onChange={event => setSearch(event.target.value)}
                className="min-h-9 min-w-0 flex-1 bg-transparent text-sm outline-none!"
              />
            </label>
            <div className="max-h-80 overflow-y-auto overscroll-contain px-1 pb-1">
              {matches.map(item => {
                const active = item.id === library?.activeId;
                const sub = detail(item);
                return (
                  <button
                    key={item.id}
                    type="button"
                    aria-current={active ? 'true' : undefined}
                    onClick={() => choose(item)}
                    className="flex w-full items-center gap-2 rounded-lg p-2 text-left text-sm hover:bg-hover focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-accent"
                  >
                    <ChatAvatar name={label(item)} src={thumbnails.get(item.id) ?? item.avatar} tone="user" className="size-8 rounded-lg" />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate font-medium text-fg">{label(item)}</span>
                      {sub && <span className="block truncate text-xs text-fg-muted">{sub}</span>}
                    </span>
                    {active && <Check aria-hidden="true" className="size-4 shrink-0 text-accent" />}
                  </button>
                );
              })}
              {library && !matches.length && <p role="status" className="p-2 text-sm text-fg-muted">No matching personas.</p>}
            </div>
            <Link
              to="/personas"
              className="flex items-center justify-between border-t border-border px-3 py-2 text-sm text-fg-muted hover:bg-hover hover:text-fg"
            >
              Persona Vault <ArrowUpRight aria-hidden="true" className="size-4" />
            </Link>
          </div>,
          document.body,
        )}
    </>
  );
}
