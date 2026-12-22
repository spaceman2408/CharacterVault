import { useId, useRef, useState } from 'react';
import { Check, ChevronDown, Search } from 'lucide-react';
import type { PersonaEntry } from '../../db/characterTypes';
import { ChatAvatar } from '../../pages/chat/ChatAvatar';

interface PersonaPickerProps {
  label: string;
  items: PersonaEntry[];
  value?: PersonaEntry;
  onChange: (item: PersonaEntry) => void;
}

function Identity({ item }: { item: PersonaEntry }) {
  return (
    <>
      <ChatAvatar id={item.id} name={item.name || 'User'} src={item.avatar} tone="user" className="size-10 rounded-lg" />
      <span className="min-w-0 flex-1">
        <span className="block truncate font-medium">{item.name.trim() || 'User'}</span>
        <span className="block truncate text-xs text-fg-muted">{item.title?.trim() || item.link?.key || item.description.trim().slice(0, 100) || 'No description'}</span>
      </span>
    </>
  );
}

export function PersonaPicker({ label, items, value, onChange }: PersonaPickerProps) {
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState('');
  const trigger = useRef<HTMLButtonElement>(null);
  const id = useId();
  const query = search.trim().toLowerCase();
  const matches = open ? items.filter(item => [item.name || 'User', item.title, item.description, item.link?.key]
    .some(text => text?.toLowerCase().includes(query))) : [];

  const close = () => {
    setOpen(false);
    setSearch('');
    trigger.current?.focus();
  };

  return (
    <div className="min-w-0 rounded-xl border border-border-strong bg-bg text-sm text-fg"
      onKeyDown={event => {
        if (open && event.key === 'Escape') {
          event.preventDefault();
          event.stopPropagation();
          close();
        }
      }}
    >
      <button
        type="button"
        ref={trigger}
        aria-expanded={open}
        aria-controls={open ? id : undefined}
        className="flex min-h-11 w-full items-center gap-3 rounded-xl p-2.5 text-left hover:bg-hover"
        onClick={() => open ? close() : setOpen(true)}
      >
        {value ? <><span className="sr-only">{label}</span><Identity item={value} /></> : <span className="flex-1">{label}</span>}
        <ChevronDown aria-hidden="true" className={`size-4 shrink-0 text-fg-muted ${open ? 'rotate-180' : ''}`} />
      </button>
      {open && (
        <div id={id} className="space-y-2 border-t border-border p-2">
          <label className="flex items-center gap-2 rounded-lg border border-border bg-surface px-2 focus-within:border-accent">
            <Search aria-hidden="true" className="size-4 text-fg-muted" />
            <input autoFocus type="search" aria-label="Search personas" placeholder="Search personas"
              value={search} onChange={event => setSearch(event.target.value)}
              className="min-h-10 min-w-0 flex-1 bg-transparent outline-none!" />
          </label>
          <div className="max-h-52 overflow-y-auto overscroll-contain">
            {matches.map(item => (
              <button key={item.id} type="button" aria-current={value?.id === item.id ? 'true' : undefined}
                className="flex w-full items-center gap-2 rounded-lg p-2 text-left hover:bg-hover focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-accent"
                onClick={() => { onChange(item); close(); }}>
                <Identity item={item} />
                {value?.id === item.id && <Check aria-hidden="true" className="size-4 text-accent" />}
              </button>
            ))}
            {!matches.length && <p role="status" className="p-2 text-fg-muted">No matching personas.</p>}
          </div>
        </div>
      )}
    </div>
  );
}
