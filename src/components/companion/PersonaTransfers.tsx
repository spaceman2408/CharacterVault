import { useEffect, useRef, useState } from 'react';
import { ArrowDownToLine, ArrowUpFromLine, Check, FileJson, Link2, Loader2, Search, X } from 'lucide-react';
import type { PersonaEntry, PersonaLibrary } from '../../db/characterTypes';
import { commitPersonas, readPersonaFile, savePersona } from '../../services/chat/personaVault';
import { fastTransfers, useCompanion } from '../../services/companion/connection';
import { sameTavernProfile } from '../../utils/tavernProfile';
import { fetchPersonas, importPersonas, linkedEntry, previewPersonas, sendPersona, type PersonaPreview } from '../../services/companion/personas';
import { showEphemeralToast } from '../../utils/ephemeralToast';
import { ChatAvatar } from '../../pages/chat/ChatAvatar';

interface Props {
  library: PersonaLibrary;
  persona?: PersonaEntry;
  incoming?: Promise<PersonaPreview>;
  onClose: () => void;
  onFile: (persona: PersonaEntry) => void;
}

const button = 'inline-flex min-h-10 items-center justify-center gap-2 rounded-xl border border-border-strong px-4 text-sm font-medium hover:bg-accent-soft hover:text-accent disabled:opacity-50';
const primary = 'inline-flex min-h-10 items-center justify-center gap-2 rounded-xl bg-accent px-4 text-sm font-semibold text-accent-fg hover:opacity-90 disabled:opacity-50';

export function PersonaTransfers({ library, persona, incoming, onClose, onFile }: Props) {
  const connection = useCompanion();
  const dialog = useRef<HTMLDialogElement>(null);
  const file = useRef<HTMLInputElement>(null);
  const [preview, setPreview] = useState<PersonaPreview>();
  const [search, setSearch] = useState('');
  const [selected, setSelected] = useState(new Set<string>());
  const [busy, setBusy] = useState(!!incoming);
  const initialLibrary = useRef(library);
  const [listRequest, setListRequest] = useState(incoming);
  const [error, setError] = useState('');
  const [confirm, setConfirm] = useState(false);
  const linked = sameTavernProfile(persona?.link?.profile, connection?.profile);
  const chosen = preview?.items.filter(item => selected.has(item.id)) ?? [];
  const replacements = chosen.filter(item => linkedEntry(library, item)).length;
  const query = search.trim().toLowerCase();
  const visible = preview?.items.filter(item => [item.name, item.description, item.link?.key].some(text => text?.toLowerCase().includes(query)));
  const fast = connection && fastTransfers(connection);

  useEffect(() => {
    const el = dialog.current!;
    el.showModal();
    return () => el.close();
  }, []);

  useEffect(() => {
    if (!listRequest) return;
    let disposed = false;
    listRequest.then(result => {
      if (disposed) return;
      setPreview(result);
      setSelected(new Set(result.items.filter(item => !linkedEntry(initialLibrary.current, item)).map(item => item.id)));
    }).catch(error => {
      if (!disposed) setError(error instanceof Error ? error.message : 'Import failed.');
    }).finally(() => { if (!disposed) setBusy(false); });
    return () => { disposed = true; };
  }, [listRequest]);

  async function run(operation: () => Promise<void>) {
    setBusy(true);
    setError('');
    try {
      await operation();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Transfer failed.');
    } finally {
      setBusy(false);
    }
  }

  function finish(title: string) {
    onClose();
    showEphemeralToast({ title });
  }

  async function send(update: boolean) {
    if (!connection || !persona) return;
    const saved = await sendPersona(connection, persona, update);
    try {
      await commitPersonas(current => {
        if (persona.link && !update) return savePersona(current, saved, false);
        return savePersona(current, { ...persona, link: saved.link }, false, persona);
      });
    } catch {
      throw new Error('Saved in SillyTavern, but Vault could not save the link. Import again before sending another copy.');
    }
    finish(update ? 'Updated in SillyTavern' : 'Created a linked persona in SillyTavern');
  }

  function load() {
    if (!connection) return;
    setError('');
    setBusy(true);
    setListRequest(previewPersonas(connection));
  }

  async function apply() {
    if (replacements && !confirm) {
      setConfirm(true);
      return;
    }
    if (!connection) return;
    const full = await fetchPersonas(connection, chosen);
    await commitPersonas(current => {
      for (const entry of chosen) {
        const before = linkedEntry(library, entry);
        const now = linkedEntry(current, entry);
        if (before?.id !== now?.id || before?.link?.digest !== now?.link?.digest) {
          throw new Error('A linked persona changed. Reopen the import to review it.');
        }
      }
      return importPersonas(current, full, confirm);
    });
    finish(`Imported ${chosen.length} ${chosen.length === 1 ? 'persona' : 'personas'}`);
  }

  return (
    <dialog ref={dialog} aria-labelledby="transfer-title"
      onCancel={event => { event.preventDefault(); if (!busy) onClose(); }}
      className="m-auto w-[min(36rem,94vw)] overflow-hidden rounded-2xl border border-border bg-surface p-0 text-sm text-fg shadow-2xl backdrop:bg-overlay">
      <div className="flex max-h-[88dvh] flex-col">
        <header className="flex items-center gap-3 border-b border-border px-5 py-4">
          <div className="rounded-xl bg-accent-soft p-2 text-accent">
            {persona ? <ArrowUpFromLine className="size-5" /> : <ArrowDownToLine className="size-5" />}
          </div>
          <div className="min-w-0 flex-1">
            <h2 id="transfer-title" className="text-base font-semibold">{persona ? 'Send to SillyTavern' : 'Import personas'}</h2>
            {connection && <p className="truncate text-xs text-fg-muted">{connection.profile}</p>}
          </div>
          <button aria-label="Close" disabled={busy} onClick={onClose} className="rounded-lg p-2 text-fg-muted hover:bg-hover"><X className="size-5" /></button>
        </header>

        <div className="min-h-0 space-y-4 overflow-y-auto p-5">
          {persona ? (
            <>
              <div className="flex items-start gap-4">
                <ChatAvatar id={persona.id} name={persona.name || 'User'} src={persona.avatar} tone="user" className="size-20 rounded-xl" />
                <div className="min-w-0">
                  <h3 className="break-words text-lg font-semibold">{persona.name || 'User'}</h3>
                  <p className="line-clamp-4 whitespace-pre-wrap break-words text-fg-muted">{persona.description || 'No description'}</p>
                </div>
              </div>
              {!persona.name.trim() && <p>Add a name in the editor before sending this persona.</p>}
              {linked ? (
                <div className="space-y-1 rounded-xl border border-border bg-bg p-3">
                  <p className="flex items-center gap-2 font-medium"><Link2 className="size-4 text-accent" />Linked persona</p>
                  <p className="break-all text-xs text-fg-muted">{persona.link?.key}</p>
                  <p className="text-fg-muted">Update the linked entry or create a separate copy in both libraries. An empty portrait keeps the existing image on update.</p>
                </div>
              ) : <p className="text-fg-muted">This creates a new persona in SillyTavern. Existing entries with the same name stay unchanged.</p>}
            </>
          ) : !preview && busy ? null : !preview ? (
            <div className="grid gap-3">
              {connection && <button className={button + ' justify-start! p-4 text-left'} disabled={busy} onClick={load}>
                <Link2 className="mr-2 size-5 shrink-0 text-accent" />
                <span>Import from SillyTavern<span className="mt-1 block text-xs font-normal text-fg-muted">Review names, portraits and existing links before importing.</span></span>
              </button>}
              <button className={button + ' justify-start! p-4 text-left'} disabled={busy} onClick={() => file.current?.click()}>
                <FileJson className="mr-2 size-5 shrink-0 text-accent" />
                <span>Open a persona file<span className="mt-1 block text-xs font-normal text-fg-muted">Edit a CharacterVault persona JSON file before saving a copy.</span></span>
              </button>
              <input hidden type="file" accept=".json,application/json" ref={file} onChange={e => {
                const picked = e.target.files?.[0];
                e.target.value = '';
                if (picked) void run(async () => onFile(await readPersonaFile(picked)));
              }} />
            </div>
          ) : confirm ? (
            <p>Replace local edits to {replacements} linked {replacements === 1 ? 'persona' : 'personas'}? Your SillyTavern library stays unchanged.</p>
          ) : (
            <>
              <div className="flex items-center gap-2 rounded-xl border border-border-strong bg-bg px-3 focus-within:ring-2 focus-within:ring-accent/50">
                <Search className="size-4 text-fg-muted" />
                <input type="search" aria-label="Filter personas" placeholder="Search by name, description or filename" className="h-10 min-w-0 flex-1 bg-transparent outline-none!" value={search} onChange={e => setSearch(e.target.value)} />
              </div>
              <div className="flex flex-wrap gap-3 text-xs">
                <span className="mr-auto text-fg-muted">{chosen.length} of {preview.items.length} selected</span>
                <button className="font-medium text-accent" onClick={() => setSelected(new Set(preview.items.filter(item => !linkedEntry(library, item)).map(item => item.id)))}>Select new</button>
                <button className="font-medium text-accent" onClick={() => setSelected(new Set())}>Clear</button>
              </div>
              {preview.warnings.length > 0 && <details className="text-fg-muted">
                <summary>{preview.warnings.length} import warnings</summary>
                {preview.warnings.map((w, i) => <p key={i} className="break-all">{w}</p>)}
              </details>}
              <div className="max-h-[40dvh] divide-y divide-border overflow-y-auto rounded-xl border border-border bg-bg">
                {visible?.map(item => {
                  const match = linkedEntry(library, item);
                  const conflict = !!match && match.link?.key !== item.link?.key;
                  return (
                    <label key={item.id} className="flex cursor-pointer items-center gap-3 p-3 hover:bg-hover">
                      <input type="checkbox" className="size-4 shrink-0 accent-accent" disabled={conflict} checked={selected.has(item.id)} onChange={event => {
                        const next = new Set(selected);
                        if (event.target.checked) next.add(item.id);
                        else next.delete(item.id);
                        setSelected(next);
                      }} />
                      <ChatAvatar id={match?.id ?? item.id} name={item.name || 'User'} src={item.avatar} tone="user" className="size-10 rounded-lg" />
                      <span className="min-w-0 flex-1">
                        <span className="block truncate font-medium">{item.name || 'User'}</span>
                        <span className="block truncate text-xs text-fg-muted" title={item.link?.key}>{item.link?.key}</span>
                      </span>
                      <span className="text-xs text-fg-muted">{conflict ? 'Key conflict' : match ? 'Linked' : 'New'}</span>
                    </label>
                  );
                })}
                {!visible?.length && <p className="p-5 text-center text-fg-muted">No matching personas.</p>}
              </div>
            </>
          )}
          {busy && <p role="status" className="flex items-center gap-2"><Loader2 className="size-4 animate-spin" />{fast || preview ? 'Transferring…' : 'Approve the transfer in SillyTavern.'}</p>}
          {!connection && <p className="text-fg-muted">Open CharacterVault from the SillyTavern Companion extension to connect.</p>}
          {error && <p role="alert" className="text-danger">{error}</p>}
        </div>
        {(persona || preview) && <footer className="flex flex-wrap justify-end gap-2 border-t border-border p-4">
          {persona ? (
            <>
              <button type="button" className={linked ? button : primary} disabled={!connection || busy || !persona.name.trim()} onClick={() => void run(() => send(false))}>Save as new</button>
              {linked && <button type="button" className={primary} disabled={busy || !persona.name.trim()} onClick={() => void run(() => send(true))}>Update linked persona</button>}
            </>
          ) : (
            <>
              {confirm && <button className={button} disabled={busy} onClick={() => setConfirm(false)}>Back</button>}
              <button className={primary} disabled={busy || !chosen.length} onClick={() => void run(apply)}>
                <Check className="size-4" />{confirm ? 'Replace and import' : `Import ${chosen.length}`}
              </button>
            </>
          )}
        </footer>}
      </div>
    </dialog>
  );
}
