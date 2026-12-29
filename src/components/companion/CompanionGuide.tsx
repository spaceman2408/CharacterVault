import { useEffect, useState, type ReactNode } from 'react';
import { Check, ChevronRight, Copy } from 'lucide-react';
import { SettingsGroup } from '../settings/components/SettingsGroup';
import { MIN_COMPANION_VERSION } from '../../services/companion/connection';
import openShot from '../../assets/companion/open.webp';
import pasteShot from '../../assets/companion/paste.webp';
import connectShot from '../../assets/companion/connect.webp';
import approveShot from '../../assets/companion/approve.webp';
import characterShot from '../../assets/companion/character.webp';
import personaShot from '../../assets/companion/persona.webp';
import lorebookShot from '../../assets/companion/lorebook.webp';

const EXTENSION_URL = 'https://github.com/spaceman2408/SillyTavern-CharacterVaultCompanion';
const DEFAULT_VAULT_ORIGIN = 'https://vault.charactervault.app';

function CopyField({ value, label }: { value: string; label: string }) {
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!copied) return;
    const timer = setTimeout(() => setCopied(false), 2000);
    return () => clearTimeout(timer);
  }, [copied]);

  return (
    <div className="flex items-center gap-2 rounded-lg bg-bg py-1.5 pr-1.5 pl-3">
      <span className="min-w-0 flex-1 font-mono text-xs break-all select-all sm:text-sm">{value}</span>
      <button type="button" aria-label={copied ? 'Copied' : label}
        className="inline-flex min-h-9 shrink-0 items-center gap-2 rounded-lg border border-border-strong px-3 text-sm font-medium hover:bg-hover"
        onClick={() => void navigator.clipboard?.writeText(value).then(() => setCopied(true), () => setCopied(false))}>
        {copied ? <Check className="size-4 text-success" /> : <Copy className="size-4" />}
        <span>{copied ? 'Copied' : 'Copy'}</span>
      </button>
    </div>
  );
}

function Shot({ src, alt, width, height }: { src: string; alt: string; width: number; height: number }) {
  return (
    <img src={src} alt={alt} width={width} height={height} style={{ maxWidth: Math.min(width, 560) }}
      className="block h-auto w-full rounded-lg border border-border" />
  );
}

function Step({ number, title, children }: { number: number; title: string; children: ReactNode }) {
  return (
    <li className="flex flex-col gap-3 p-4 sm:flex-row">
      <span className="flex size-7 shrink-0 items-center justify-center rounded-full bg-accent-soft text-sm font-semibold text-accent" aria-hidden="true">{number}</span>
      <div className="min-w-0 flex-1 space-y-3 leading-relaxed">
        <h4 className="font-semibold sm:pt-0.5">{title}</h4>
        {children}
      </div>
    </li>
  );
}

function PhoneNote() {
  return (
    <p className="px-1 leading-relaxed text-fg-muted">
      <b className="font-medium text-fg">On phones:</b> works, with limits. Phones put background tabs to sleep, so if a transfer doesn't go through, open the other tab for a moment and try again. For regular use, a computer is more reliable.
    </p>
  );
}

export function CompanionGuide() {
  const hosted = location.origin === DEFAULT_VAULT_ORIGIN;
  return (
    <>
      <SettingsGroup title="How to connect">
        <ol className="divide-y divide-border">
          <Step number={1} title="Copy the extension link">
            <CopyField value={EXTENSION_URL} label="Copy extension link" />
          </Step>
          <Step number={2} title="Install it in SillyTavern">
            <p>Open <b>Extensions</b> and choose <b>Install extension</b>.</p>
            <Shot src={openShot} width={1280} height={380} alt="SillyTavern's top bar with the Extensions icon and the Install extension button highlighted" />
            <p>Paste the link and choose <b>Install just for me</b>. If SillyTavern asks about third-party extensions, choose <b>Yes, install it</b>.</p>
            <Shot src={pasteShot} width={1000} height={464} alt="SillyTavern's install window with the link pasted and Install just for me highlighted" />
          </Step>
          <Step number={3} title="Connect to CharacterVault">
            <p>Still in <b>Extensions</b>, open <b>CharacterVault Companion</b>.</p>
            <details className="group rounded-lg border border-border">
              <summary className="flex min-h-11 cursor-pointer list-none items-center gap-2 rounded-lg px-3 font-medium hover:bg-hover [&::-webkit-details-marker]:hidden">
                <ChevronRight className="size-4 shrink-0 text-fg-muted transition-transform group-open:rotate-90" />
                If you're self-hosting CharacterVault, click here
              </summary>
              <div className="space-y-3 border-t border-border p-3">
                {hosted
                  ? <p>Paste your own Vault's address into <b>CharacterVault URL</b>, for example http://localhost:3000/.</p>
                  : <>
                    <p>Paste this address into <b>CharacterVault URL</b>:</p>
                    <CopyField value={location.origin + location.pathname} label="Copy Vault address" />
                  </>}
              </div>
            </details>
            <p>Choose <b>Connect to CharacterVault</b>.</p>
            <Shot src={connectShot} width={646} height={480} alt="The CharacterVault Companion panel with Connect to CharacterVault highlighted" />
          </Step>
          <Step number={4} title="Approve it in the Vault">
            <p>A new Vault tab opens. Choose <b>Connect</b>. If it shows a code, check that SillyTavern shows the same one.</p>
            <Shot src={approveShot} width={1080} height={450} alt="The Vault asking to connect to SillyTavern, with the Connect button highlighted" />
          </Step>
        </ol>
      </SettingsGroup>
      <PhoneNote />
      <SettingsGroup title="Having trouble?" collapsible defaultOpen={false}>
        <Problem title="No Vault tab opened">Allow pop-ups for SillyTavern in your browser, then connect again.</Problem>
        <Problem title="The codes don't match">Don't connect. Close the Vault tab and start again from SillyTavern.</Problem>
        <Problem title="The connection timed out">Approve within two minutes. Choose Connect to CharacterVault again for a new try.</Problem>
        <Problem title="The Vault asks for a newer Companion">In SillyTavern, open Extensions → Manage extensions, update CharacterVault Companion to {MIN_COMPANION_VERSION} or newer and reload.</Problem>
        <Problem title="It was connected, now it isn't">Open SillyTavern at the address you paired with. localhost:8000 and 127.0.0.1:8000 each need their own pairing.</Problem>
        {!hosted && <Problem title="Could not reach the Companion relay">Restart your self-hosted Vault. If it sits behind a proxy, let WebSockets through on /companion-room/.</Problem>}
        <Problem title="SillyTavern asks for HTTPS or localhost">Its address must start with https://, or be localhost or 127.0.0.1. An address like http://192.168.1.5:8000 can't connect.</Problem>
      </SettingsGroup>
    </>
  );
}

function Problem({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="px-4 py-3 leading-relaxed">
      <h4 className="font-medium">{title}</h4>
      <p className="text-fg-muted">{children}</p>
    </div>
  );
}

const SENDS = [
  { title: 'Character', text: 'Open a character, then Export → Send to CharacterVault.', src: characterShot, width: 640, height: 300, alt: "SillyTavern's character export menu with Send to CharacterVault highlighted" },
  { title: 'Persona', text: 'Open Persona Management and choose Send to CharacterVault.', src: personaShot, width: 1280, height: 260, alt: "SillyTavern's Persona Management with Send to CharacterVault highlighted" },
  { title: 'Lorebook', text: 'Open a lorebook in World Info and choose the paper plane.', src: lorebookShot, width: 1280, height: 368, alt: "SillyTavern's World Info with the paper plane button highlighted" },
];

export function CompanionSendGuide() {
  return (
    <>
      <SettingsGroup title="Send from SillyTavern">
        {SENDS.map(({ title, text, ...shot }) => (
          <div key={title} className="space-y-3 p-4 leading-relaxed">
            <div>
              <h4 className="font-semibold">{title}</h4>
              <p className="text-fg-muted">{text}</p>
            </div>
            <Shot {...shot} />
          </div>
        ))}
      </SettingsGroup>
      <PhoneNote />
    </>
  );
}
