import { useEffect, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useLiveQuery } from 'dexie-react-hooks';
import { ArrowLeft, ArrowRight, Check, ContactRound, Download, Link2, Loader2, Search, Send, Unlink, Users, Zap } from 'lucide-react';
import { characterDb } from '../db';
import { SettingsToggle } from '../components/settings/components/SettingsToggle';
import { logoSrc } from '../components/vault/utils';
import { ChatAvatar } from './chat/ChatAvatar';
import { characterImportService } from '../services/CharacterImportService';
import { characterExportService } from '../services/CharacterExportService';
import { connectCompanion, fastTransfers, parseInvitation, useCompanion, type Connection } from '../services/companion/connection';

const primary = 'inline-flex min-h-10 items-center justify-center gap-2 rounded-xl bg-accent px-4 py-2 text-sm font-medium text-accent-fg hover:opacity-90 disabled:opacity-50';
const secondary = 'inline-flex min-h-10 items-center justify-center gap-2 rounded-xl border border-border-strong px-4 py-2 text-sm font-medium hover:bg-accent-soft hover:text-accent disabled:opacity-50';
const panel = 'overflow-hidden rounded-2xl border border-border bg-surface shadow-sm';

function CardTransfers({ connection }: { connection: Connection }) {
  const cards = useLiveQuery(() => characterDb.getAllCharacterListItems(), []);
  const [selected, setSelected] = useState('');
  const [query, setQuery] = useState('');
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState('');
  const filtered = cards?.filter(item => item.name.toLowerCase().includes(query.trim().toLowerCase()));
  const card = filtered?.find(item => item.id === selected);

  async function transfer(send: boolean) {
    setBusy(true);
    setStatus(fastTransfers(connection) ? 'Transferring…' : 'Approve the transfer in your SillyTavern tab.');
    try {
      if (send) {
        const source = await characterDb.getCharacter(selected);
        if (!source) throw new Error('Choose an existing character.');
        const result = await (source.imageData
          ? characterExportService.exportAsPNG(source)
          : characterExportService.exportAsJSON(source));
        if (!result.success || !result.blob || !result.filename) throw new Error(result.error || 'Export failed.');
        const file = new File([result.blob], result.filename, { type: result.blob.type });
        const filename = await connection.request('character.add', file);
        if (typeof filename !== 'string' || !filename) throw new Error('Check SillyTavern to verify the import.');
        setStatus(`Imported ${filename} into SillyTavern.`);
      } else {
        const file = await connection.request('character.get');
        if (!(file instanceof File) || file.type !== 'image/png') throw new Error('Expected a character PNG.');
        const result = await characterImportService.importFromFile(file);
        if (!result.success || !result.character) throw new Error(result.error || 'Import failed.');
        setQuery('');
        setSelected(result.character.id);
        setStatus(`Added ${result.character.name} to your Vault.`);
      }
    } catch (error) {
      setStatus(error instanceof Error ? error.message : 'Transfer failed.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className={panel}>
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border p-5">
        <h2 className="flex items-center gap-2 text-base font-semibold"><Users className="size-5 text-accent" /> Character cards</h2>
        <button className={secondary} disabled={busy} onClick={() => void transfer(false)}>
          <Download className="size-4" /> Import open ST card
        </button>
      </div>
      <div className="space-y-4 p-5">
        <label className="flex items-center gap-2 rounded-xl border border-border-strong bg-bg px-3 focus-within:ring-2 focus-within:ring-accent/50">
          <Search className="size-4 shrink-0 text-fg-muted" />
          <input type="search" aria-label="Search Vault cards" placeholder="Search Vault cards…" value={query}
            onChange={e => setQuery(e.target.value)} className="h-10 min-w-0 flex-1 bg-transparent outline-none!" />
        </label>
        <fieldset className="grid max-h-80 gap-2 overflow-y-auto sm:grid-cols-2">
          <legend className="sr-only">Choose a card to send</legend>
          {filtered?.map(item => (
            <label key={item.id} className={`flex min-w-0 cursor-pointer items-center gap-3 rounded-xl border p-2.5 focus-within:ring-2 focus-within:ring-inset focus-within:ring-accent ${selected === item.id ? 'border-accent bg-accent-soft' : 'border-border hover:bg-hover'}`}>
              <input type="radio" className="sr-only" name="card" value={item.id} checked={selected === item.id}
                disabled={busy} onChange={() => setSelected(item.id)} />
              <ChatAvatar name={item.name} src={item.thumbnailData} tone="character" className="size-12 rounded-lg" />
              <span className="min-w-0 flex-1">
                <span className="block truncate font-semibold">{item.name}</span>
                <span className="block truncate text-xs text-fg-muted">{new Date(item.updatedAt).toLocaleString()}</span>
              </span>
              {selected === item.id && <Check className="size-4 shrink-0 text-accent" />}
            </label>
          ))}
          {!filtered?.length && <p className="col-span-full py-8 text-center text-fg-muted">{query ? 'No matching cards.' : 'Import a card from SillyTavern to get started.'}</p>}
        </fieldset>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="max-w-xs text-xs leading-relaxed text-fg-muted">Transfers create separate copies. Original cards and chats stay in place.</p>
          <button className={primary} disabled={busy || !card} onClick={() => void transfer(true)}><Send className="size-4" /> Send as new</button>
        </div>
        {status && <p role="status" className="flex items-center gap-2 break-words">{busy && <Loader2 className="size-4 animate-spin" />}{status}</p>}
      </div>
    </section>
  );
}

function TransferSettings({ connection }: { connection: Connection }) {
  const [error, setError] = useState('');
  const fast = fastTransfers(connection);
  return (
    <section className={panel}>
      <div className="flex items-center gap-2 border-b border-border px-4 py-3">
        <Zap className="size-4 text-accent" />
        <h2 className="flex-1 font-semibold">Transfer approvals</h2>
        <span className={`rounded-lg px-2 py-1 text-xs font-medium ${fast ? 'bg-accent-soft text-accent' : 'bg-bg text-fg-muted'}`}>
          {fast ? 'Automatic' : 'Ask each time'}
        </span>
      </div>
      <SettingsToggle trailing label="Fast transfers (YOLO)" checked={connection.vaultFast} onChange={enabled => {
        try {
          connection.setFast(enabled);
          setError('');
        } catch {
          setError('Browser storage is unavailable. Check site permissions.');
        }
      }} description="Allow transfers for this profile without another prompt in SillyTavern. This includes reading personas and cards, adding cards and updating linked personas." />
      <div className="border-t border-border px-4 py-3 text-xs leading-relaxed text-fg-muted" role="status">
        {error || (fast ? 'Enabled on both sides. Turn off either switch to restore prompts.'
          : connection.tavernFast ? 'Enabled in SillyTavern. Turn on the Vault switch to skip prompts.'
          : 'Enable Fast transfers in both apps. The SillyTavern switch is in Extensions → CharacterVault Companion.')}
      </div>
    </section>
  );
}

export function CompanionPage() {
  const connection = useCompanion();
  const [params, setParams] = useSearchParams();
  const invitation = parseInvitation(params);
  const [waiting, setWaiting] = useState(false);
  const [error, setError] = useState('');
  const pending = useRef<AbortController | null>(null);

  useEffect(() => () => pending.current?.abort(), []);

  async function connect() {
    if (!invitation) return;
    setWaiting(true);
    setError('');
    pending.current = new AbortController();
    try {
      await connectCompanion(invitation, pending.current.signal);
      setParams({}, { replace: true });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not connect.');
    } finally {
      setWaiting(false);
    }
  }

  return (
    <div className="h-dvh overflow-y-auto bg-bg text-sm text-fg">
      <header className="border-b border-border bg-surface/85">
        <div className="mx-auto flex h-16 max-w-7xl items-center gap-4 px-4 sm:px-6 lg:px-8">
          <Link to="/" className="flex items-center gap-2 rounded-lg text-fg-muted hover:text-accent">
            <ArrowLeft className="size-4" /><img src={logoSrc} alt="Character Vault" className="h-8 w-auto dark:grayscale" />
          </Link>
          {connection && <button className="ml-auto inline-flex items-center gap-2 rounded-lg p-2 text-fg-muted hover:bg-hover hover:text-fg" onClick={connection.disconnect}><Unlink className="size-4" />Disconnect</button>}
        </div>
      </header>
      <main className="mx-auto max-w-7xl space-y-6 px-4 py-8 sm:px-6 lg:px-8">
        <div className="flex flex-wrap items-center gap-3">
          <h1 className="text-2xl font-semibold tracking-tight">SillyTavern Companion</h1>
          {connection && <span className="flex items-center gap-2 rounded-full border border-border bg-surface px-3 py-1 text-xs">
            {connection.reconnecting ? 'Reconnecting…' : <><span className="size-2 rounded-full bg-success" />Connected</>}
          </span>}
        </div>
        {connection ? (
          <div className="grid items-start gap-5 lg:grid-cols-[minmax(20rem,2fr)_3fr]">
            <div className="space-y-5">
              <section className={panel + ' space-y-4 p-5'}>
                <h2 className="flex items-center gap-2 text-base font-semibold"><ContactRound className="size-5 text-accent" /> Persona Vault</h2>
                <p className="break-all text-xs text-fg-muted">{connection.profile}</p>
                <p className="leading-relaxed text-fg-muted">Import personas from this profile, edit a linked copy or create one from an existing persona.</p>
                <Link className={primary} to="/personas">Open Persona Vault <ArrowRight className="size-4" /></Link>
              </section>
              <TransferSettings connection={connection} />
            </div>
            <CardTransfers connection={connection} />
          </div>
        ) : (
          <section className={panel + ' max-w-xl space-y-4 p-6'}>
            <Link2 className="size-7 text-accent" />
            {invitation ? (
              <>
                <h2 className="text-lg font-semibold">Connect to SillyTavern?</h2>
                <p className="break-all font-medium">{invitation.origin}</p>
                <p className="leading-relaxed text-fg-muted">Only connect if you opened this page from your own SillyTavern. Keep both tabs open while transferring.</p>
                <button className={primary} disabled={waiting} onClick={() => void connect()}>{waiting ? 'Connecting…' : 'Connect'}</button>
                {error && <p role="alert">{error}</p>}
              </>
            ) : (
              <>
                <h2 className="text-lg font-semibold">Connect from SillyTavern</h2>
                <p className="leading-relaxed text-fg-muted">Go to Extensions → CharacterVault Companion, enter the Vault address below and select Connect to CharacterVault.</p>
                <p className="break-all rounded-lg bg-bg p-3 font-mono">{location.origin}{location.pathname}</p>
                <Link to="/personas" className={secondary}>Open Persona Vault</Link>
              </>
            )}
          </section>
        )}
      </main>
    </div>
  );
}
