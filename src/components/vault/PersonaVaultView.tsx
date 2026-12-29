import { useEffect, useRef, useState } from 'react';
import { onBrowserSettingsRestored } from '../../utils/browserSettings';
import { Check, ContactRound, Copy, LayoutGrid, Link2, List, Pencil, Send, Trash2 } from 'lucide-react';
import type { PersonaEntry } from '../../db/characterTypes';
import type { usePersonaVault } from '../../hooks/usePersonaVault';
import { ChatAvatar } from '../../pages/chat/ChatAvatar';
import { IconButton } from './IconButton';
import { VAULT_PERSONA_SORT_STORAGE_KEY, VAULT_PERSONA_VIEW_STORAGE_KEY } from './types';
import { getVaultPageSize } from './utils';
import { CardActionButton, cardActionsClass, cardBodyClass, cardFrameClass, cardMetaClass, cardNameClass } from './VaultCardParts';
import { PortraitCover } from './PortraitCover';
import { TavernImportButton } from './TavernImportButton';
import { VaultCardSkeleton } from './VaultCardSkeleton';
import { VaultGrid } from './VaultGrid';
import { VaultItemPill, VaultSortPills, VaultToolbarFrame, type SortOption } from './VaultToolbar';

type Vault = ReturnType<typeof usePersonaVault>;
type View = 'grid' | 'list';
type Sort = 'name' | 'recent' | 'linked' | 'library';

const SORT_OPTIONS: SortOption<Sort>[] = [
  { mode: 'name', label: 'Name', title: 'Sort A–Z by name' },
  { mode: 'recent', label: 'Recent', title: 'Recently opened first' },
  { mode: 'linked', label: 'Linked', title: 'Linked to SillyTavern first' },
  { mode: 'library', label: 'Library', title: 'Library order' },
];

const SORTS = SORT_OPTIONS.map(option => option.mode);
const VIEWS: View[] = ['grid', 'list'];

/** A choice remembered between visits, starting from the first option. */
function useStoredChoice<T extends string>(key: string, choices: T[]) {
  const read = () => {
    try {
      const stored = localStorage.getItem(key);
      return choices.find(choice => choice === stored) ?? choices[0];
    } catch {
      return choices[0];
    }
  };
  const [value, setValue] = useState<T>(read);
  const readRef = useRef(read);
  useEffect(() => onBrowserSettingsRestored(() => setValue(readRef.current())), []);
  const change = (next: T) => {
    setValue(next);
    try {
      localStorage.setItem(key, next);
    } catch {
      // ignore
    }
  };
  return [value, change] as const;
}

function label(item: PersonaEntry) {
  return item.name.trim() || 'User';
}

interface PersonaItemProps {
  item: PersonaEntry;
  vault: Vault;
  clash: boolean;
}

function describe(item: PersonaEntry, clash: boolean) {
  const name = label(item);
  const title = item.title?.trim();
  const detail = title || item.link?.key;
  return {
    name,
    editLabel: `Edit ${name}${detail ? ` (${detail})` : ''}`,
    linkLabel: title || (clash ? item.link?.key : 'Linked to SillyTavern'),
  };
}

function PersonaLink({ item, text }: { item: PersonaEntry; text?: string }) {
  if (!item.link) return null;
  return (
    <span className="flex items-center gap-1.5 text-xs text-accent" title={`Linked to SillyTavern · ${item.link.key}`}>
      <Link2 className="size-3.5 shrink-0" />
      <span className="truncate">{text}</span>
    </span>
  );
}

function ActivateButton({ name, active, onClick, className }: { name: string; active: boolean; onClick: () => void; className: string }) {
  return (
    <button
      type="button"
      disabled={active}
      aria-label={active ? `${name} is active in all chats` : `Use ${name} in all chats`}
      onClick={onClick}
      className={`inline-flex min-h-9 items-center justify-center gap-1 rounded-lg px-2 text-xs font-semibold ${active ? 'text-accent' : 'text-fg hover:bg-accent-soft hover:text-accent'} ${className}`}
    >
      {active && <Check className="size-4" />}
      {active ? 'Active' : 'Use in all chats'}
    </button>
  );
}

function PersonaCard({ item, vault, clash }: PersonaItemProps) {
  const active = item.id === vault.library.activeId;
  const { name, editLabel, linkLabel } = describe(item, clash);
  const portrait = vault.thumbnails.get(item.id) ?? item.avatar;
  return (
    <article
      aria-label={name}
      className={`${cardFrameClass} ${active ? 'border-accent/70 ring-1 ring-accent/30' : 'border-border hover:border-accent/40'}`}
    >
      <button
        type="button"
        aria-label={editLabel}
        onClick={() => vault.edit(item.id)}
        className="flex min-w-0 flex-1 flex-col rounded-2xl text-left focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-accent"
      >
        <span className="relative block aspect-3/4 w-full shrink-0 overflow-hidden">
          {portrait ? (
            <img src={portrait} alt="" className="size-full object-cover object-top transition-transform duration-500 ease-out group-hover:scale-105" />
          ) : (
            <PortraitCover id={item.id} kind="persona" />
          )}
        </span>
        <span className={`${cardBodyClass} w-full`}>
          <span className={cardNameClass}>{name}</span>
          <span className={cardMetaClass}>
            <PersonaLink item={item} text={linkLabel} />
            <span className="line-clamp-4 text-xs leading-relaxed text-fg-muted wrap-anywhere">
              {item.description.trim() || 'Add a description'}
            </span>
          </span>
        </span>
      </button>
      <div className="pointer-events-none absolute inset-x-0 top-0 aspect-3/4 *:pointer-events-auto">
        <div className={cardActionsClass}>
          {vault.connected && (
            <CardActionButton icon={Send} title="Send to SillyTavern" label={`Send ${name} to SillyTavern`} onClick={() => vault.transfer(item.id)} />
          )}
          <CardActionButton icon={Copy} title="Duplicate" label={`Duplicate ${name}`} onClick={() => vault.duplicate(item.id)} />
          {vault.library.items.length > 1 && (
            <CardActionButton icon={Trash2} title="Delete" label={`Delete ${name}`} onClick={() => vault.remove(item.id)} danger />
          )}
        </div>
        <ActivateButton
          name={name}
          active={active}
          onClick={() => vault.activate(item.id)}
          className={`absolute bottom-1.5 left-1.5 bg-surface/95 shadow-sm backdrop-blur-sm transition-opacity sm:bottom-2 sm:left-2 sm:min-h-8 ${active ? '' : 'sm:opacity-0 sm:group-hover:opacity-100 sm:group-focus-within:opacity-100'}`}
        />
      </div>
    </article>
  );
}

function PersonaRow({ item, vault, clash }: PersonaItemProps) {
  const active = item.id === vault.library.activeId;
  const { name, editLabel, linkLabel } = describe(item, clash);
  return (
    <article
      aria-label={name}
      className={`group flex min-w-0 flex-col overflow-hidden rounded-2xl border bg-surface shadow-sm transition-colors hover:border-accent/60 sm:flex-row sm:items-center ${active ? 'border-accent/70 ring-1 ring-accent/30' : 'border-border'}`}
    >
      <button
        type="button"
        aria-label={editLabel}
        onClick={() => vault.edit(item.id)}
        className="flex min-w-0 flex-1 items-center gap-3 p-3 text-left focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-accent sm:p-4"
      >
        <ChatAvatar id={item.id} name={name} src={vault.thumbnails.get(item.id) ?? item.avatar} tone="user" className="size-16 rounded-xl" />
        <span className="flex min-w-0 flex-1 flex-col gap-1">
          <span className="truncate font-semibold text-fg group-hover:text-accent">{name}</span>
          <PersonaLink item={item} text={linkLabel} />
          <span className="line-clamp-2 text-sm leading-relaxed text-fg-muted wrap-anywhere">
            {item.description.trim() || 'Add a description'}
          </span>
        </span>
      </button>
      <div className="flex flex-wrap items-center gap-1 border-t border-border p-2 sm:border-0 sm:pr-4">
        <ActivateButton name={name} active={active} onClick={() => vault.activate(item.id)} className={`mr-auto sm:text-sm ${active ? 'bg-accent-soft' : ''}`} />
        <div className="ml-auto flex items-center">
          {vault.connected && <IconButton icon={Send} title={`Send ${name} to SillyTavern`} onClick={() => vault.transfer(item.id)} />}
          <IconButton icon={Copy} title={`Duplicate ${name}`} onClick={() => vault.duplicate(item.id)} />
          {vault.library.items.length > 1 && (
            <IconButton icon={Trash2} variant="danger" title={`Delete ${name}`} onClick={() => vault.remove(item.id)} />
          )}
        </div>
      </div>
    </article>
  );
}

export function PersonaVaultView({ vault, searchQuery }: { vault: Vault; searchQuery: string }) {
  const [view, setView] = useStoredChoice(VAULT_PERSONA_VIEW_STORAGE_KEY, VIEWS);
  const [sort, setSort] = useStoredChoice(VAULT_PERSONA_SORT_STORAGE_KEY, SORTS);
  const { items, activeId } = vault.library;
  const active = items.find(item => item.id === activeId);
  const query = searchQuery.trim().toLowerCase();
  const sorted = items.filter(item => !query ||
    [label(item), item.description, item.link?.key, item.title]
      .some(value => typeof value === 'string' && value.toLowerCase().includes(query)));
  if (sort !== 'library') {
    sorted.sort((a, b) => {
      if (sort === 'recent' && a.lastOpenedAt !== b.lastOpenedAt) return (b.lastOpenedAt ?? '') > (a.lastOpenedAt ?? '') ? 1 : -1;
      if (sort === 'linked' && !!a.link !== !!b.link) return a.link ? -1 : 1;
      return label(a).localeCompare(label(b), undefined, { numeric: true });
    });
  }
  const countNoun = items.length === 1 ? 'persona' : 'personas';
  return (
    <section aria-label="Persona Vault">
      {vault.connected && !vault.loading && <TavernImportButton onClick={() => vault.openImport(true)} />}
      <VaultToolbarFrame
        summary={vault.loading ? 'Loading personas…' : query ? `${sorted.length} of ${items.length} ${countNoun}` : `${items.length} ${countNoun} stored locally`}
      >
        <div role="group" aria-label="Persona layout" className="inline-flex items-center gap-1 rounded-full border border-border bg-surface p-1 shadow-xs">
          {([['grid', LayoutGrid], ['list', List]] as const).map(([mode, Icon]) => (
            <button key={mode} type="button" aria-label={`Show personas as a ${mode}`} title={mode === 'grid' ? 'Grid' : 'List'} aria-pressed={mode === view} onClick={() => setView(mode)}
              className="rounded-full px-2 py-1.25 text-fg-muted transition-colors hover:bg-accent-soft hover:text-fg aria-pressed:bg-accent aria-pressed:text-accent-fg">
              <Icon className="size-3.5" />
            </button>
          ))}
        </div>
        <VaultSortPills options={SORT_OPTIONS} value={sort} onChange={setSort} />
        {active && !vault.loading && (
          <VaultItemPill
            name={label(active)}
            label={`Edit ${label(active)}, active in all chats`}
            title="Active in all chats"
            prefix="Active"
            avatar={<ChatAvatar id={active.id} name={label(active)} src={vault.thumbnails.get(active.id) ?? active.avatar} tone="user" className="size-full" />}
            icon={Pencil}
            onClick={() => vault.edit(active.id)}
          />
        )}
      </VaultToolbarFrame>
      <PersonaResults key={JSON.stringify([query, sort])} vault={vault} sorted={sorted} view={view} searchQuery={searchQuery} />
    </section>
  );
}

function PersonaResults({ vault, sorted, view, searchQuery }: { vault: Vault; sorted: PersonaEntry[]; view: View; searchQuery: string }) {
  const counts = new Map<string, number>();
  vault.library.items.forEach(item => counts.set(label(item), (counts.get(label(item)) ?? 0) + 1));
  const [page, setPage] = useState(1);
  const Item = view === 'grid' ? PersonaCard : PersonaRow;
  const pageSize = getVaultPageSize();
  const totalPages = Math.max(1, Math.ceil(sorted.length / pageSize));
  const current = Math.min(page, totalPages);
  return (
    <VaultGrid
      isLoading={vault.loading}
      noun={['persona', 'personas']}
      pageSize={pageSize}
      sortedItems={sorted}
      visibleItems={sorted.slice((current - 1) * pageSize, current * pageSize)}
      searchQuery={searchQuery}
      isFiltered={!!searchQuery.trim()}
      safeCurrentPage={current}
      totalPages={totalPages}
      onPageChange={next => setPage(typeof next === 'function' ? next(current) : next)}
      gridClassName={view === 'list' ? 'grid gap-3' : undefined}
      renderItem={item => <Item key={item.id} item={item} vault={vault} clash={(counts.get(label(item)) ?? 0) > 1} />}
      renderSkeleton={i => <VaultCardSkeleton key={i} />}
      emptyIcon={<ContactRound className="size-10 text-fg-subtle" />}
      emptyMessage="Create a persona or import one from SillyTavern."
    />
  );
}
