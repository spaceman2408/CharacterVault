import { useState } from 'react';
import { Check, ContactRound, Copy, Download, LayoutGrid, Link2, List, Pencil, Send, Trash2 } from 'lucide-react';
import type { PersonaEntry } from '../../db/characterTypes';
import type { usePersonaVault } from '../../hooks/usePersonaVault';
import { ChatAvatar } from '../../pages/chat/ChatAvatar';
import { IconButton } from './IconButton';
import { getVaultPageSize } from './utils';
import { CardActionButton, cardActionsClass, cardBodyClass, cardFrameClass, cardMetaClass, cardNameClass } from './VaultCardParts';
import { VaultCardSkeleton } from './VaultCardSkeleton';
import { VaultGrid } from './VaultGrid';

type Vault = ReturnType<typeof usePersonaVault>;
type View = 'grid' | 'list';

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
        <span className="block aspect-3/4 w-full shrink-0 overflow-hidden">
          <ChatAvatar name={name} src={vault.thumbnails.get(item.id) ?? item.avatar} tone="user" className="size-full text-4xl! transition-transform duration-500 ease-out group-hover:scale-105 sm:text-5xl!" />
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
        <ChatAvatar name={name} src={vault.thumbnails.get(item.id) ?? item.avatar} tone="user" className="size-16 rounded-xl text-lg!" />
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
  const [view, setView] = useState<View>('grid');
  const [sort, setSort] = useState('name');
  const { items, activeId } = vault.library;
  const active = items.find(item => item.id === activeId);
  const query = searchQuery.trim().toLowerCase();
  const sorted = items.filter(item => !query ||
    [label(item), item.description, item.link?.key, item.title]
      .some(value => typeof value === 'string' && value.toLowerCase().includes(query)));
  if (sort !== 'library') {
    sorted.sort((a, b) => {
      if (sort === 'linked' && !!a.link !== !!b.link) return a.link ? -1 : 1;
      return label(a).localeCompare(label(b), undefined, { numeric: true }) * (sort === 'reverse' ? -1 : 1);
    });
  }
  return (
    <section aria-label="Persona Vault">
      <div className="mb-6 flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-border bg-surface p-4 sm:p-5">
        {active && (
          <button type="button" className="flex min-w-0 items-center gap-3 rounded-xl text-left hover:text-accent" onClick={() => vault.edit(active.id)}>
            <ChatAvatar name={label(active)} src={vault.thumbnails.get(active.id) ?? active.avatar} tone="user" className="size-12 rounded-full ring-2 ring-accent/40 ring-offset-2 ring-offset-surface" />
            <span className="min-w-0">
              <span className="block text-xs font-medium text-fg-muted">Active in all chats</span>
              <span className="block truncate font-semibold" aria-live="polite">{label(active)}</span>
            </span>
            <Pencil className="size-4 shrink-0 text-fg-muted" />
          </button>
        )}
        <div className="flex flex-wrap items-center gap-3">
          <a href="#/companion" className="inline-flex items-center gap-2 text-sm text-fg-muted hover:text-accent hover:underline">
            <span className={`size-2 rounded-full ${vault.connected ? 'bg-success' : 'bg-fg-subtle'}`} />
            {vault.reconnecting ? 'Reconnecting…' : vault.connected ? 'Companion connected' : 'Connect SillyTavern'}
          </a>
          <button
            type="button"
            disabled={vault.loading}
            onClick={() => vault.openImport(vault.connected)}
            className="inline-flex items-center gap-2 rounded-xl bg-accent px-4 py-2.5 text-sm font-medium text-accent-fg shadow-sm hover:opacity-90 disabled:opacity-50"
          >
            <Download className="size-4" />
            {vault.connected ? 'Import from SillyTavern' : 'Import personas'}
          </button>
        </div>
      </div>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Persona Vault</h1>
          <p className="mt-1 text-sm text-fg-muted" role="status">
            {vault.loading ? 'Loading personas…' : `${query ? `${sorted.length} of ` : ''}${items.length} ${items.length === 1 ? 'persona' : 'personas'} stored locally`}
          </p>
        </div>
        <div className="flex items-center gap-2">
          <select aria-label="Sort personas" className="rounded-lg border border-border bg-surface px-2 py-2 text-sm text-fg" value={sort} onChange={e => setSort(e.target.value)}>
            <option value="name">Name A–Z</option>
            <option value="reverse">Name Z–A</option>
            <option value="linked">Linked first</option>
            <option value="library">Library order</option>
          </select>
          <div role="group" aria-label="Persona layout" className="flex rounded-lg border border-border bg-surface p-0.5">
            {([['grid', LayoutGrid], ['list', List]] as const).map(([mode, Icon]) => (
              <button key={mode} type="button" aria-label={`Show personas as a ${mode}`} aria-pressed={mode === view} onClick={() => setView(mode)}
                className="rounded-md p-2 text-fg-muted hover:text-fg aria-pressed:bg-accent-soft aria-pressed:text-accent">
                <Icon className="size-4" />
              </button>
            ))}
          </div>
        </div>
      </div>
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
