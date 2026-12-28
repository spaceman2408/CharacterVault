import { CharacterSettingsPanel } from '../settings';
import { estimateTokens } from '../../services/AIService';
import { PortalTarget } from '../ui/PortalTarget';
import { useEffect, useRef, useState } from 'react';
import { reviewStore } from '../../services/agentReviewStore';
import { showEphemeralToast } from '../../utils/ephemeralToast';
import { discardPersonaDraft, isAgentBusy, isAgentWorking, keepPersonaDraft, PersonaAgentChat, releasePersonaDraft } from '../../agent';
import { Bot, CircleAlert, CircleCheck, Copy, Download, Eye, ImagePlus, Pencil, Trash2, X } from 'lucide-react';
import type { PersonaEntry, PersonaLibrary } from '../../db/characterTypes';
import { applyChatMacros, personaName } from '../../services/chat/macros';
import { PortraitCover } from '../vault/PortraitCover';
import { PersonaPicker } from './PersonaPicker';
import './PersonaEditor.css';
import { AGENT_NAME } from '../../utils/agentName';

interface PersonaEditorProps {
  library: PersonaLibrary;
  initial: PersonaEntry;
  isNew: boolean;
  /** For a new persona that was left earlier and is opened again: whether it was ticked to become active. */
  kept?: { makeActive: boolean };
  showAgent?: boolean;
  /** Resolves to the stored entry, which the still-open editor continues from. */
  onSave: (entry: PersonaEntry, makeActive: boolean) => Promise<PersonaEntry>;
  onSaveToTavern?: (entry: PersonaEntry, makeActive: boolean) => Promise<PersonaEntry>;
  /** Full portrait for a library item whose `avatar` is only a thumbnail. */
  loadPortrait?: (id: string) => Promise<string | undefined>;
  onClose: () => void;
}

const field = 'w-full rounded-lg border border-border-strong bg-bg px-3 py-2.5 text-base text-fg outline-none! focus:ring-2 focus:ring-accent/50 sm:text-sm';
const button = 'inline-flex min-h-10 items-center justify-center gap-2 rounded-lg px-3 text-sm font-medium text-fg hover:bg-hover disabled:opacity-50';
const primary = 'inline-flex min-h-10 items-center justify-center gap-2 rounded-lg bg-accent px-4 text-sm font-semibold text-accent-fg hover:opacity-90 disabled:opacity-50';

async function readPortrait(file: File): Promise<string> {
  if (!['image/png', 'image/jpeg', 'image/webp', 'image/gif'].includes(file.type) || file.size > 10 * 1024 * 1024) {
    throw new Error('Choose a PNG, JPEG, GIF or WebP portrait up to 10 MB.');
  }
  const data = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error('Could not read the portrait.'));
    reader.readAsDataURL(file);
  });
  const image = new Image();
  image.src = data;
  await image.decode().catch(() => { throw new Error('The portrait could not be decoded.'); });
  return data;
}

function downloadPersona({ name, description, avatar, title }: PersonaEntry) {
  const file = { kind: 'charactervault-persona', version: 1, persona: { name, description, avatar, title } };
  const url = URL.createObjectURL(new Blob([JSON.stringify(file, null, 2)], { type: 'application/json' }));
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = `${name.trim().replace(/[^\p{L}\p{N} ._-]/gu, '_').slice(0, 80) || 'User'}.persona.json`;
  anchor.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

const fields = [['name', 'Name'], ['description', 'Description'], ['avatar', 'Portrait']] as const;

function InheritFields({ items, onApply }: {
  items: PersonaEntry[];
  onApply: (patch: Partial<PersonaEntry>, source: PersonaEntry) => void;
}) {
  const [source, setSource] = useState<PersonaEntry>();
  const [chosen, setChosen] = useState({ name: false, description: true, avatar: false });
  const selected = fields.filter(([key]) => chosen[key] && source?.[key]);
  return (
    <div className="space-y-3 rounded-xl border border-border bg-bg p-3">
      <PersonaPicker label="Choose a source persona" items={items} value={source} onChange={setSource} />
      {source && (
        <>
          <p className="text-xs leading-relaxed text-fg-muted">
            Replace the selected fields in this draft once. The source and its SillyTavern link stay separate.
          </p>
          <div className="flex flex-wrap gap-3">
            {fields.map(([key, label]) => (
              <label key={key} className="flex items-center gap-2 text-sm has-disabled:opacity-50">
                <input type="checkbox" className="size-4 accent-accent" disabled={!source[key]}
                  checked={!!source[key] && chosen[key]}
                  onChange={event => setChosen({ ...chosen, [key]: event.target.checked })} />
                {label}
              </label>
            ))}
          </div>
          <button type="button" className={primary} disabled={!selected.length}
            onClick={() => onApply(Object.fromEntries(selected.map(([key]) => [key, source[key]])), source)}>
            Copy selected fields
          </button>
        </>
      )}
    </div>
  );
}

export function PersonaEditor({ library, initial, isNew, kept, showAgent = false, onSave, onSaveToTavern, loadPortrait, onClose }: PersonaEditorProps) {
  const dialog = useRef<HTMLDialogElement>(null);
  const portrait = useRef<HTMLInputElement>(null);
  const [agent, setAgent] = useState<'closed' | 'open' | 'hidden'>(
    () => showAgent ? 'open' : isAgentWorking('persona', initial.id) ? 'hidden' : 'closed',
  );
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [agentBusy, setAgentBusy] = useState(false);
  const [reviewWaiting, setReviewWaiting] = useState(false);
  const [portalTarget, setPortalTarget] = useState<HTMLDivElement | null>(null);
  const expanded = agent === 'open';
  const [draft, setDraft] = useState(initial);
  const [baseline, setBaseline] = useState({
    draft: kept ? { id: initial.id, name: '', description: '' } as PersonaEntry : initial,
    makeActive: library.activeId === initial.id,
  });
  const active = baseline.makeActive;
  const [makeActive, setMakeActive] = useState(kept?.makeActive ?? active);
  const [notice, setNotice] = useState('');
  const [preview, setPreview] = useState(false);
  const [inherit, setInherit] = useState(false);
  const [discard, setDiscard] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const sources = library.items.filter(item => item.id !== initial.id);
  const name = personaName(draft);

  useEffect(() => {
    const modal = dialog.current!;
    modal.showModal();
    return () => modal.close();
  }, []);

  useEffect(() => {
    if (isNew) return;
    let stale = false;
    // Mounting the hidden agent loads the waiting review and marks the button.
    void reviewStore.has({ ownerType: 'persona', ownerId: initial.id }).then(
      found => { if (found && !stale) setAgent(current => current === 'closed' ? 'hidden' : current); },
      () => undefined,
    );
    return () => { stale = true; };
  }, [initial.id, isNew]);

  const dirty = fields.some(([key]) => draft[key] !== baseline.draft[key]) ||
    (draft.title ?? '') !== (baseline.draft.title ?? '') || draft.link !== baseline.draft.link ||
    makeActive !== baseline.makeActive;
  const canSave = !busy && (isNew ? !!draft.name.trim() : dirty);
  const save = (persist: PersonaEditorProps['onSave'], message: string) => run(async () => {
    const saved = await persist(isNew ? { ...draft, link: undefined } : draft, makeActive);
    if (isNew) releasePersonaDraft(saved.id);
    setDraft(latest => latest === draft ? saved : { ...latest, link: saved.link });
    setBaseline({ draft: saved, makeActive });
    setNotice(message);
  });

  const keepsDraft = () => isNew && (isAgentBusy('persona', initial.id) || reviewWaiting);
  const discarded = useRef(false);
  const keepRef = useRef<() => void>(() => undefined);
  useEffect(() => {
    keepRef.current = () => {
      const written = dirty && agent !== 'closed';
      if (!discarded.current && (keepsDraft() || (isNew && (kept || written)))) keepPersonaDraft({ entry: draft, makeActive });
    };
  });
  // Also covers leaving with the browser's Back button.
  useEffect(() => () => keepRef.current(), []);

  /** Where to go once the editor has closed. */
  const next = useRef<() => void>(undefined);
  const finish = () => {
    onClose();
    next.current?.();
  };

  const keepAndFinish = () => {
    keepPersonaDraft({ entry: draft, makeActive });
    showEphemeralToast({ title: 'Draft kept', message: `Click ${AGENT_NAME} in the corner to open it again.` });
    finish();
  };

  const abandon = () => {
    discarded.current = true;
    if (isNew && (kept || agent !== 'closed')) void discardPersonaDraft(initial.id);
    finish();
  };

  const close = (then?: () => void) => {
    if (busy) return;
    next.current = then;
    if (discard && !then) setDiscard(false);
    else if (keepsDraft()) keepAndFinish();
    else if (dirty) {
      setDiscard(true);
      if (then && window.innerWidth < 1024) setAgent('hidden');
    }
    else abandon();
  };

  const run = async (action: () => Promise<void>) => {
    setBusy(true);
    setError('');
    setNotice('');
    try {
      await action();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not complete the action.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <dialog
      ref={dialog}
      aria-labelledby="persona-editor-title"
      onCancel={event => {
        event.preventDefault();
        if (settingsOpen) return;
        if (expanded) setAgent('hidden');
        else close();
      }}
      className={`persona-editor m-auto max-h-none ${expanded ? 'open:flex h-dvh sm:h-[90dvh] lg:h-[min(43rem,96dvh)] w-full lg:w-[min(76rem,100%)]' : 'lg:open:flex w-[min(48rem,100%)]'} max-w-none overflow-hidden bg-surface text-fg shadow-2xl backdrop:bg-overlay backdrop:backdrop-blur-sm sm:rounded-2xl sm:border sm:border-border`}
    >
      <div ref={setPortalTarget} />
      <div className={expanded ? 'hidden min-w-0 flex-1 flex-col lg:flex' : 'flex h-dvh flex-col sm:h-auto sm:max-h-[90dvh] lg:min-w-0 lg:flex-1'}>
        <header className={`flex items-center gap-3 border-b border-border px-4 sm:px-6 ${expanded ? 'bg-muted/50 py-2' : 'py-3'}`}>
          <h2 id="persona-editor-title" className="flex-1 text-lg font-semibold">{isNew ? 'New persona' : 'Edit persona'}</h2>
          <button type="button" className={button} disabled={busy} aria-label="Export persona as JSON"
            title="Export persona as JSON" onClick={() => downloadPersona(draft)}>
            <Download className="size-4" aria-hidden="true" /> <span className="hidden sm:inline">Export JSON</span>
          </button>
          <button type="button" aria-label={AGENT_NAME} aria-expanded={expanded} title={expanded ? `Hide ${AGENT_NAME}` : reviewWaiting ? 'Review waiting' : `Open ${AGENT_NAME}`}
            className={`${button} ${expanded || agentBusy ? 'bg-accent-soft text-accent' : ''}`} disabled={busy || discard}
            onClick={() => setAgent(expanded ? 'hidden' : 'open')}>
            <Bot className="size-5" aria-hidden="true" />
            {(agentBusy || reviewWaiting) && <span className={`size-2 rounded-full ${agentBusy ? 'bg-accent' : 'bg-warning'}`} />}
          </button>
          <button type="button" aria-label="Close persona editor" className={button} disabled={busy} onClick={() => close()}>
            <X aria-hidden="true" className="size-5" />
          </button>
        </header>
        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain sm:flex-auto">
          <fieldset disabled={busy || discard} className="grid min-w-0 gap-5 p-4 sm:grid-cols-[12rem_1fr] sm:gap-6 sm:p-6">
            <div className="flex items-center gap-3 sm:block sm:space-y-3">
              <div className="relative flex aspect-[3/4] w-24 shrink-0 items-center justify-center overflow-hidden rounded-xl border border-border bg-accent-soft text-accent sm:w-full">
                {draft.avatar ? <img src={draft.avatar} className="size-full object-contain" alt={`Portrait of ${name}`} />
                  : <PortraitCover id={initial.id} kind="persona" />}
              </div>
              <div className="min-w-0 space-y-2">
                <input type="file" hidden aria-label="Choose portrait file" ref={portrait} accept="image/png,image/jpeg,image/gif,image/webp"
                  onChange={event => {
                    const file = event.target.files?.[0];
                    event.target.value = '';
                    if (file) void run(async () => {
                      const avatar = await readPortrait(file);
                      setDraft(prev => ({ ...prev, avatar }));
                    });
                  }} />
                <button type="button" className={`${button} w-full border border-border-strong`} onClick={() => portrait.current?.click()}>
                  <ImagePlus aria-hidden="true" className="size-4" /> {draft.avatar ? 'Change portrait' : 'Add portrait'}
                </button>
                {draft.avatar && (
                  <button type="button" className={`${button} w-full text-danger`} onClick={() => setDraft({ ...draft, avatar: undefined })}>
                    <Trash2 aria-hidden="true" className="size-4" /> Remove portrait
                  </button>
                )}
                {!isNew && initial.link && <p className="break-all text-xs text-fg-muted">SillyTavern · {initial.link.key}</p>}
              </div>
            </div>
            <div className="min-w-0 space-y-4">
              <label className="block space-y-2 text-sm font-medium">
                <span>Name</span>
                <input autoFocus className={field} placeholder="User" value={draft.name} onChange={e => setDraft({ ...draft, name: e.target.value })} />
              </label>
              <label className="block space-y-2 text-sm font-medium">
                <span>Title <span className="font-normal text-fg-muted">(optional, display only)</span></span>
                <input className={field} value={draft.title ?? ''}
                  onChange={e => setDraft({ ...draft, title: e.target.value })} />
              </label>
              <div>
                <div className="flex items-center justify-between">
                  <div className="flex flex-wrap items-baseline gap-x-2">
                    <label htmlFor="persona-description" className="text-sm font-medium">Description</label>
                    <span className="text-xs tabular-nums text-fg-muted" title="Estimated description tokens">
                      ~{estimateTokens(draft.description).toLocaleString()} tokens
                    </span>
                  </div>
                  <button type="button" className={button} onClick={() => setPreview(!preview)}>
                    {preview ? <><Pencil className="size-4" aria-hidden="true" /> Edit</> : <><Eye className="size-4" aria-hidden="true" /> Preview</>}
                  </button>
                </div>
                {preview ? (
                  <div role="region" aria-label="Description preview" className={`${field} min-h-52 whitespace-pre-wrap break-words`}>
                    {applyChatMacros(draft.description, { user: name, char: 'Character' }) || 'No description'}
                  </div>
                ) : (
                  <textarea className={`${field} min-h-52 resize-y leading-relaxed`} id="persona-description" rows={expanded ? 8 : 9}
                    placeholder="Describe your persona’s background, appearance and personality…"
                    value={draft.description} onChange={e => setDraft({ ...draft, description: e.target.value })} />
                )}
                <p className="mt-1 text-xs text-fg-muted">{preview ? 'Preview uses “Character” for {{char}}.' : 'Use {{user}} for your name and {{char}} for your chat partner.'}</p>
              </div>
              {sources.length > 0 && (
                <div>
                  <button type="button" aria-expanded={inherit} className={`${button} text-accent`} onClick={() => setInherit(!inherit)}>
                    <Copy className="size-4" aria-hidden="true" /> Inherit from another persona
                  </button>
                  {inherit && <InheritFields items={sources} onApply={(patch, source) => {
                    const apply = (full = patch) => {
                      setDraft(prev => ({ ...prev, ...full }));
                      setInherit(false);
                      setPreview(false);
                    };
                    if (!patch.avatar || !loadPortrait) apply();
                    else void run(async () => apply({ ...patch, avatar: (await loadPortrait(source.id)) ?? patch.avatar }));
                  }} />}
                </div>
              )}
            </div>
          </fieldset>
        </div>
        {error && <p role="alert" className="px-5 pb-3 text-sm text-danger">{error}</p>}
        <footer className={`flex flex-wrap items-center justify-end gap-2 border-t border-border px-4 py-3 sm:px-6 ${expanded ? 'min-h-[5.5rem]' : ''}`}>
          {discard ? (
            <>
              <p role="alert" className="mr-auto text-sm">Discard unsaved changes?{agentBusy ? ` ${AGENT_NAME} keeps working.` : ''}</p>
              <button type="button" className={button} autoFocus onClick={() => setDiscard(false)}>Keep editing</button>
              {isNew && <button type="button" className={button} onClick={keepAndFinish}>Keep draft</button>}
              <button type="button" className={`${button} bg-danger text-danger-fg hover:bg-danger`} onClick={abandon}>Discard</button>
            </>
          ) : (
            <>
              {active ? <span className="mr-auto text-sm text-accent">Active in all chats</span> : (
                <label className="mr-auto flex items-center gap-2 text-sm">
                  <input type="checkbox" className="size-4 accent-accent" disabled={busy} checked={makeActive}
                    onChange={e => setMakeActive(e.target.checked)} /> Use in all chats
                </label>
              )}
              <span role="status" className={`inline-flex items-center gap-1.5 text-sm font-semibold ${dirty ? 'text-warning' : 'text-success'}`}>
                {dirty && <><CircleAlert className="size-4 shrink-0" aria-hidden="true" />Unsaved changes</>}
                {!dirty && notice && <><CircleCheck className="size-4 shrink-0" aria-hidden="true" />{notice}</>}
              </span>
              <button type="button" className={button} disabled={busy} onClick={() => close()}>{isNew || dirty ? 'Cancel' : 'Close'}</button>
              <button type="button" className={onSaveToTavern && !isNew ? `${button} border border-border-strong` : primary} disabled={!canSave}
                onClick={() => void save(onSave, 'Saved')}>
                {isNew ? 'Create persona' : 'Save changes'}
              </button>
              {onSaveToTavern && !isNew && (
                <button type="button" className={primary} disabled={!canSave} onClick={() => void save(onSaveToTavern, 'Saved and updated in SillyTavern')}>
                  Save &amp; update SillyTavern
                </button>
              )}
            </>
          )}
        </footer>
      </div>
      <aside aria-label={AGENT_NAME} inert={!expanded}
        className={`persona-agent-drawer min-w-0 ${expanded ? 'max-lg:flex-1' : 'max-lg:hidden'}`}>
        {agent !== 'closed' && portalTarget && (
          <div className="h-full">
            <PortalTarget value={portalTarget}>
              <PersonaAgentChat draft={draft} library={library} isNew={isNew} visible={expanded}
                onSettings={() => setSettingsOpen(true)} onApply={setDraft} onBusy={setAgentBusy} onReviewWaiting={setReviewWaiting} onLeave={close} onClose={() => setAgent('hidden')} />
            </PortalTarget>
          </div>
        )}
      </aside>
      {settingsOpen && (
        <PortalTarget value={portalTarget}>
          <CharacterSettingsPanel isOpen initialTab="agent" initialGroup="agent-persona" onClose={() => setSettingsOpen(false)} />
        </PortalTarget>
      )}
    </dialog>
  );
}
