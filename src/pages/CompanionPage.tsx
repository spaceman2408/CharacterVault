import { useEffect, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useLiveQuery } from 'dexie-react-hooks';
import { ArrowLeft, ArrowRight, Book, Check, ContactRound, Download, Link2, Loader2, Search, Send, Unlink, Users, Zap, type LucideIcon } from 'lucide-react';
import { characterDb } from '../db';
import { SettingsGroup } from '../components/settings/components/SettingsGroup';
import { SettingsRow } from '../components/settings/components/SettingsRow';
import { SettingsToggle } from '../components/settings/components/SettingsToggle';
import { CompanionIntro } from '../components/companion/CompanionIntro';
import { isCompanionIntroHidden } from '../components/companion/introPreference';
import { VAULT_TAB_KEY } from '../components/vault/types';
import { logoSrc } from '../components/vault/utils';
import { ChatAvatar } from './chat/ChatAvatar';
import { importTavernCard, sendCharacter } from '../services/companion/characters';
import { usePersonaVault } from '../hooks/usePersonaVault';
import { useTavernLorebooks } from '../hooks/useTavernLorebooks';
import { connectCompanion, fastTransfers, MIN_COMPANION_VERSION, parseInvitation, useCompanion, useCompanionOutdated, type CompanionInvitation, type Connection } from '../services/companion/connection';
import { pairingCode } from '../services/companion/room';

function PersonasSection() {
  const vault = usePersonaVault(false);
  return (
    <SettingsGroup title="Personas">
      <SettingsRow label="From SillyTavern" description="Pick personas from this profile to add or refresh in the Vault.">
        <button type="button" className={primary} disabled={vault.loading} onClick={() => vault.openImport(true)}>
          <Download className="size-4" /> Import
        </button>
      </SettingsRow>
      <SettingsRow label="Persona Vault" description="Edit linked personas or send new ones.">
        <Link className={secondary} to="/personas">Open <ArrowRight className="size-4" /></Link>
      </SettingsRow>
      {vault.dialogs}
    </SettingsGroup>
  );
}

function LorebooksSection() {
  const tavern = useTavernLorebooks();
  return (
    <SettingsGroup title="Lorebooks">
      <SettingsRow label="From SillyTavern" description="Pick World Info files to add or refresh in the Vault.">
        <button type="button" className={primary} disabled={!tavern.connected} onClick={tavern.openImport}>
          <Download className="size-4" /> Import
        </button>
      </SettingsRow>
      <SettingsRow label="Lorebook library" description="Export a lorebook to SillyTavern from its card or editor.">
        <Link className={secondary} to="/" onClick={() => {
          try { localStorage.setItem(VAULT_TAB_KEY, 'lorebooks'); } catch { /* Storage may be disabled. */ }
        }}>Open <ArrowRight className="size-4" /></Link>
      </SettingsRow>
      {tavern.dialogs}
    </SettingsGroup>
  );
}

const primary = 'inline-flex min-h-10 items-center justify-center gap-2 rounded-lg bg-accent px-4 py-2 text-sm font-medium text-accent-fg hover:opacity-90 disabled:opacity-50';
const secondary = 'inline-flex min-h-10 items-center justify-center gap-2 rounded-lg border border-border-strong px-3 py-2 text-sm font-medium text-fg hover:bg-hover disabled:opacity-50';

const COMPANION_URL = 'https://github.com/spaceman2408/SillyTavern-CharacterVaultCompanion';

type SectionId = 'connection' | 'personas' | 'cards' | 'lorebooks' | 'approvals';
const SECTIONS: [SectionId, string, LucideIcon][] = [
  ['connection', 'Connection', Link2],
  ['personas', 'Personas', ContactRound],
  ['cards', 'Character cards', Users],
  ['lorebooks', 'Lorebooks', Book],
  ['approvals', 'Transfer approvals', Zap],
];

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
        setStatus(`Imported ${await sendCharacter(connection, source)} into SillyTavern.`);
      } else {
        const character = await importTavernCard(await connection.request('character.get'));
        setQuery('');
        setSelected(character.id);
        setStatus(`Added ${character.name} to your Vault.`);
      }
    } catch (error) {
      setStatus(error instanceof Error ? error.message : 'Transfer failed.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <SettingsGroup title="From SillyTavern">
        <SettingsRow label="Open card" description="Import the card open in SillyTavern as a new Vault character.">
          <button className={secondary} disabled={busy} onClick={() => void transfer(false)}>
            <Download className="size-4" /> Import
          </button>
        </SettingsRow>
      </SettingsGroup>
      <SettingsGroup title="To SillyTavern" scope="Creates a copy">
        <div className="space-y-3 p-4">
          <label className="flex items-center gap-2 rounded-lg border border-border-strong bg-bg px-3 focus-within:ring-2 focus-within:ring-accent/50">
            <Search className="size-4 shrink-0 text-fg-muted" />
            <input type="search" aria-label="Search Vault cards" placeholder="Search Vault cards…" value={query}
              onChange={e => setQuery(e.target.value)} className="h-10 min-w-0 flex-1 bg-transparent outline-none!" />
          </label>
          <fieldset className="grid max-h-80 gap-2 overflow-y-auto sm:grid-cols-2">
            <legend className="sr-only">Choose a card to send</legend>
            {filtered?.map(item => (
              <label key={item.id} className={`relative flex min-w-0 cursor-pointer items-center gap-3 rounded-lg border p-2 focus-within:ring-2 focus-within:ring-inset focus-within:ring-accent ${selected === item.id ? 'border-accent bg-accent-soft' : 'border-border hover:bg-hover'}`}>
                <input type="radio" className="sr-only" name="card" value={item.id} checked={selected === item.id}
                  disabled={busy} onChange={() => setSelected(item.id)} />
                <ChatAvatar id={item.id} name={item.name} src={item.thumbnailData} tone="character" className="size-10 rounded-lg" />
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-medium">{item.name}</span>
                  <span className="block truncate text-xs text-fg-muted">{new Date(item.updatedAt).toLocaleString()}</span>
                </span>
                {selected === item.id && <Check className="size-4 shrink-0 text-accent" />}
              </label>
            ))}
            {!filtered?.length && <p className="col-span-full py-8 text-center text-sm text-fg-muted">{query ? 'No matching cards.' : 'No cards yet.'}</p>}
          </fieldset>
          <div className="flex justify-end">
            <button className={primary} disabled={busy || !card} onClick={() => void transfer(true)}><Send className="size-4" /> Send as new</button>
          </div>
        </div>
      </SettingsGroup>
      {status && <p role="status" className="flex items-center gap-2 break-words px-1 text-sm">{busy && <Loader2 className="size-4 animate-spin" />}{status}</p>}
    </>
  );
}

function TransferSettings({ connection }: { connection: Connection }) {
  const [error, setError] = useState('');
  const fast = fastTransfers(connection);
  return (
    <SettingsGroup title="Approvals" scope={fast ? 'Automatic' : 'Ask each time'}>
      <SettingsToggle trailing label="Fast transfers (YOLO)" checked={connection.vaultFast} onChange={enabled => {
        try {
          connection.setFast(enabled);
          setError('');
        } catch {
          setError('Browser storage is unavailable. Check site permissions.');
        }
      }} description="Skip the SillyTavern prompt for reading personas, cards and lorebooks, adding cards, and saving personas and lorebooks on this profile." />
      <p className="px-4 py-3 text-xs leading-relaxed text-fg-muted" role="status">
        {error || (fast ? 'On in both apps. Turn off either switch to restore prompts.'
          : connection.tavernFast ? 'On in SillyTavern. Turn on the Vault switch to skip prompts.'
          : 'Also turn it on in SillyTavern under Extensions → CharacterVault Companion.')}
      </p>
    </SettingsGroup>
  );
}

function ConnectionSection({ connection, invitation, onApproved }: {
  connection: Connection | null;
  invitation: CompanionInvitation | null;
  onApproved: () => void;
}) {
  const outdated = useCompanionOutdated();
  const [waiting, setWaiting] = useState(false);
  const [error, setError] = useState('');
  const [code, setCode] = useState('');
  const key = invitation?.key;
  const pending = useRef<AbortController | null>(null);

  useEffect(() => () => pending.current?.abort(), []);

  useEffect(() => {
    if (key) void pairingCode(key).then(setCode);
  }, [key]);

  async function connect() {
    if (!invitation) return;
    setWaiting(true);
    setError('');
    pending.current = new AbortController();
    try {
      await connectCompanion(invitation, pending.current.signal);
      onApproved();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not connect.');
    } finally {
      setWaiting(false);
    }
  }

  if (connection) {
    return (
      <SettingsGroup title="SillyTavern">
        <SettingsRow label={connection.reconnecting ? 'Waiting for SillyTavern' : 'Connected'}
          description={connection.reconnecting ? 'Reconnects when SillyTavern opens.' : undefined}>
          <span className={`size-2.5 rounded-full ${connection.reconnecting ? 'bg-fg-muted' : 'bg-success'}`} aria-hidden="true" />
        </SettingsRow>
        <SettingsRow label="Profile" description={<span className="break-all">{connection.profile}</span>} />
        <SettingsRow label="Disconnect" description="Forget this pairing in both apps.">
          <button className={secondary} onClick={connection.disconnect}><Unlink className="size-4" /> Disconnect</button>
        </SettingsRow>
      </SettingsGroup>
    );
  }
  if (invitation) {
    return (
      <SettingsGroup title="Connect to SillyTavern?">
        <div className="space-y-3 p-4">
          <p className="break-all font-medium">{invitation.origin}</p>
          <p className="text-sm leading-relaxed text-fg-muted">Only connect if you opened this page from your own SillyTavern.</p>
          {key && <p className="text-sm">SillyTavern should show this code: <b className="tabular-nums">{code}</b></p>}
          <button className={primary} disabled={waiting} onClick={() => void connect()}>{waiting ? 'Connecting…' : 'Connect'}</button>
          {error && <p role="alert" className="text-sm text-danger">{error}</p>}
        </div>
      </SettingsGroup>
    );
  }
  return (
    <SettingsGroup title="Connect from SillyTavern">
      <div className="space-y-3 p-4">
        {outdated && <p role="status" className="font-medium">Update CharacterVault Companion in SillyTavern to {MIN_COMPANION_VERSION} or newer, then connect again.</p>}
        <p className="text-sm leading-relaxed text-fg-muted">
          Install <a className="text-accent underline-offset-2 hover:underline" href={COMPANION_URL} target="_blank" rel="noopener noreferrer">CharacterVault Companion</a> in
          SillyTavern. Then open Extensions → CharacterVault Companion, enter this address and select Connect to CharacterVault.
        </p>
        <p className="break-all rounded-lg bg-bg p-3 font-mono text-sm">{location.origin}{location.pathname}</p>
      </div>
    </SettingsGroup>
  );
}

export function CompanionPage() {
  const connection = useCompanion();
  const [params, setParams] = useSearchParams();
  const invitation = connection ? null : parseInvitation(params);
  const [section, setSection] = useState<SectionId>('connection');
  const active = connection ? section : 'connection';
  const outdated = useCompanionOutdated();
  const [introOpen, setIntroOpen] = useState(() => !connection && !invitation && !outdated && !isCompanionIntroHidden());
  const showIntro = introOpen && !invitation;

  return (
    <div className="flex h-dvh flex-col bg-bg text-sm text-fg">
      <header className="shrink-0 border-b border-border bg-surface">
        <div className="flex h-14 items-center gap-3 px-4">
          <Link to="/" aria-label="Back to Vault" className="flex items-center gap-2 rounded-lg text-fg-muted hover:text-accent">
            <ArrowLeft className="size-4" /><img src={logoSrc} alt="" className="h-7 w-auto dark:grayscale" />
          </Link>
          <h1 className="truncate text-base font-semibold">SillyTavern Companion</h1>
          {!showIntro && !invitation && (
            <button type="button" onClick={() => setIntroOpen(true)} className="ml-auto min-h-9 shrink-0 rounded-lg px-2 text-fg-muted hover:bg-hover hover:text-fg">About</button>
          )}
          {connection && <span className={`${showIntro ? 'ml-auto ' : ''}flex shrink-0 items-center gap-2 rounded-full border border-border px-3 py-1 text-xs`}>
            <span className={`size-2 rounded-full ${connection.reconnecting ? 'bg-fg-muted' : 'bg-success'}`} />
            {connection.reconnecting ? 'Reconnecting…' : 'Connected'}
          </span>}
        </div>
      </header>
      <div className="flex min-h-0 flex-1 flex-col md:flex-row">
        {!showIntro && <nav aria-label="Companion sections" className="flex shrink-0 gap-0.5 overflow-x-auto border-b border-border bg-surface p-2 md:w-60 md:flex-col md:overflow-x-visible md:border-r md:border-b-0 md:p-2.5">
          {SECTIONS.map(([id, label, Icon]) => (
            <button key={id} type="button" disabled={id !== 'connection' && !connection}
              aria-current={active === id ? 'page' : undefined} onClick={() => setSection(id)}
              className={`flex min-h-9 shrink-0 items-center gap-3 rounded-lg px-3 text-left text-sm transition-colors outline-none! hover:bg-hover focus-visible:ring-2 focus-visible:ring-accent/50 disabled:opacity-50 disabled:hover:bg-transparent ${
                active === id ? 'bg-hover font-medium text-fg' : 'text-fg-muted hover:text-fg'}`}>
              <Icon className="size-4 shrink-0" />
              <span className="truncate">{label}</span>
            </button>
          ))}
        </nav>}
        <main className="min-h-0 min-w-0 flex-1 overflow-y-auto overscroll-contain p-4 [scrollbar-gutter:stable] sm:p-6">
          <div className="mx-auto max-w-3xl space-y-4 sm:space-y-6">
            {showIntro && <CompanionIntro connected={!!connection} onContinue={() => setIntroOpen(false)} />}
            {!showIntro && active === 'connection' && (
              <ConnectionSection connection={connection} invitation={invitation}
                onApproved={() => setParams({}, { replace: true })} />
            )}
            {connection && !showIntro && active === 'personas' && <PersonasSection />}
            {connection && !showIntro && active === 'cards' && <CardTransfers connection={connection} />}
            {connection && !showIntro && active === 'lorebooks' && <LorebooksSection />}
            {connection && !showIntro && active === 'approvals' && <TransferSettings connection={connection} />}
          </div>
        </main>
      </div>
    </div>
  );
}
