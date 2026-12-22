import { useEffect, useRef, useState } from 'react';
import { ArrowDownToLine, Book, Check, Loader2, Search, X } from 'lucide-react';
import type { LorebookListItem } from '../../db/characterTypes';
import { fastTransfers, useCompanion } from '../../services/companion/connection';
import { fetchTavernLorebooks, importTavernLorebooks, matchingLorebooks, type NameClash } from '../../services/companion/lorebooks';
import { lorebookService } from '../../services/LorebookService';
import { showEphemeralToast } from '../../utils/ephemeralToast';

const button = 'inline-flex min-h-10 items-center justify-center gap-2 rounded-xl border border-border-strong px-4 text-sm font-medium hover:bg-accent-soft hover:text-accent disabled:opacity-50';
const primary = 'inline-flex min-h-10 items-center justify-center gap-2 rounded-xl bg-accent px-4 text-sm font-semibold text-accent-fg hover:opacity-90 disabled:opacity-50';

export function LorebookImport({ request, onClose }: { request: Promise<string[]>; onClose: () => void }) {
  const connection = useCompanion();
  const dialog = useRef<HTMLDialogElement>(null);
  const [names, setNames] = useState<string[]>();
  const [library, setLibrary] = useState<LorebookListItem[]>([]);
  const [selected, setSelected] = useState(new Set<string>());
  const [search, setSearch] = useState('');
  const [busy, setBusy] = useState(true);
  const [error, setError] = useState('');
  const [confirm, setConfirm] = useState(false);

  useEffect(() => {
    const el = dialog.current!;
    el.showModal();
    return () => el.close();
  }, []);

  useEffect(() => {
    let disposed = false;
    Promise.all([request, lorebookService.listItems()]).then(([found, items]) => {
      if (disposed) return;
      setNames(found);
      setLibrary(items);
    }).catch(err => {
      if (!disposed) setError(err instanceof Error ? err.message : 'Import failed.');
    }).finally(() => { if (!disposed) setBusy(false); });
    return () => { disposed = true; };
  }, [request]);

  const chosen = names?.filter(name => selected.has(name)) ?? [];
  const clashes = chosen.map(name => matchingLorebooks(library, name)).filter(matches => matches.length);
  const replaceable = clashes.filter(matches => matches.length === 1).length;
  const query = search.trim().toLowerCase();
  const visible = names?.filter(name => name.toLowerCase().includes(query));

  async function run(clash: NameClash) {
    if (!connection) return;
    setBusy(true);
    setError('');
    try {
      const { items, skipped } = await fetchTavernLorebooks(connection, chosen);
      if (!items.length) throw new Error('SillyTavern could not share these lorebooks.');
      await importTavernLorebooks(items, clash, connection.profile);
      onClose();
      showEphemeralToast({
        type: skipped.length ? 'info' : 'success',
        title: `Imported ${items.length} ${items.length === 1 ? 'lorebook' : 'lorebooks'}`,
        message: skipped.length ? `Could not read ${skipped.join(', ')}.` : undefined,
        durationMs: skipped.length ? 7000 : undefined,
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Import failed.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <dialog ref={dialog} aria-labelledby="lorebook-import-title"
      onCancel={event => { event.preventDefault(); if (!busy) onClose(); }}
      className="m-auto w-[min(36rem,94vw)] overflow-hidden rounded-2xl border border-border bg-surface p-0 text-sm text-fg shadow-2xl backdrop:bg-overlay">
      <div className="flex max-h-[88dvh] flex-col">
        <header className="flex items-center gap-3 border-b border-border px-5 py-4">
          <div className="rounded-xl bg-accent-soft p-2 text-accent"><ArrowDownToLine className="size-5" /></div>
          <div className="min-w-0 flex-1">
            <h2 id="lorebook-import-title" className="text-base font-semibold">Import lorebooks</h2>
            {connection && <p className="truncate text-xs text-fg-muted">{connection.profile}</p>}
          </div>
          <button type="button" aria-label="Close" disabled={busy} onClick={onClose} className="rounded-lg p-2 text-fg-muted hover:bg-hover disabled:opacity-50"><X className="size-5" /></button>
        </header>

        <div className="min-h-0 space-y-4 overflow-y-auto p-5">
          {names && confirm && (
            <div className="space-y-2">
              <p>{clashes.length === 1 ? '1 lorebook is' : `${clashes.length} lorebooks are`} already in your Vault.</p>
              {replaceable > 0 && <p className="text-fg-muted">Replacing also updates linked characters. The current version is saved in Snapshots.</p>}
              {replaceable < clashes.length && <p className="text-fg-muted">Names used by several Vault lorebooks are added as copies.</p>}
            </div>
          )}
          {names && !confirm && (
            <>
              <div className="flex items-center gap-2 rounded-xl border border-border-strong bg-bg px-3 focus-within:ring-2 focus-within:ring-accent/50">
                <Search className="size-4 text-fg-muted" />
                <input type="search" aria-label="Filter lorebooks" placeholder="Search lorebooks" className="h-10 min-w-0 flex-1 bg-transparent outline-none!" value={search} onChange={e => setSearch(e.target.value)} />
              </div>
              <div className="flex flex-wrap gap-3 text-xs">
                <span className="mr-auto text-fg-muted">{chosen.length} of {names.length} selected</span>
                <button type="button" className="font-medium text-accent" onClick={() => setSelected(new Set(names.filter(name => !matchingLorebooks(library, name).length)))}>Select new</button>
                <button type="button" className="font-medium text-accent" onClick={() => setSelected(new Set())}>Clear</button>
              </div>
              <div className="max-h-[40dvh] divide-y divide-border overflow-y-auto rounded-xl border border-border bg-bg">
                {visible?.map(name => (
                  <label key={name} className="flex cursor-pointer items-center gap-3 p-3 hover:bg-hover">
                    <input type="checkbox" className="size-4 shrink-0 accent-accent" checked={selected.has(name)} disabled={busy} onChange={event => {
                      const next = new Set(selected);
                      if (event.target.checked) next.add(name);
                      else next.delete(name);
                      setSelected(next);
                    }} />
                    <Book className="size-4 shrink-0 text-accent" />
                    <span className="min-w-0 flex-1 truncate font-medium" title={name}>{name}</span>
                    <span className="shrink-0 text-xs text-fg-muted">{matchingLorebooks(library, name).length ? 'In Vault' : 'New'}</span>
                  </label>
                ))}
                {!visible?.length && <p className="p-5 text-center text-fg-muted">{names.length ? 'No matching lorebooks.' : 'No lorebooks in SillyTavern.'}</p>}
              </div>
            </>
          )}
          {busy && <p role="status" className="flex items-center gap-2"><Loader2 className="size-4 animate-spin" />{connection && fastTransfers(connection) ? 'Transferring…' : 'Approve the transfer in SillyTavern.'}</p>}
          {error && <p role="alert" className="text-danger">{error}</p>}
        </div>

        {names && (
          <footer className="flex flex-wrap justify-end gap-2 border-t border-border p-4">
            {confirm ? (
              <>
                <button type="button" className={button} disabled={busy} onClick={() => setConfirm(false)}>Back</button>
                <button type="button" className={replaceable ? button : primary} disabled={busy || !connection} onClick={() => void run('copy')}>Keep both</button>
                {replaceable > 0 && <button type="button" className={primary} disabled={busy || !connection} onClick={() => void run('replace')}>Replace</button>}
              </>
            ) : (
              <button type="button" className={primary} disabled={busy || !chosen.length || !connection}
                onClick={() => { if (clashes.length) setConfirm(true); else void run('copy'); }}>
                <Check className="size-4" />Import {chosen.length || ''}
              </button>
            )}
          </footer>
        )}
      </div>
    </dialog>
  );
}
