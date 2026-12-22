import { useState } from 'react';
import { Book, Check, ContactRound, ExternalLink, Users, X, type LucideIcon } from 'lucide-react';
import { SettingsGroup } from '../settings/components/SettingsGroup';
import { hideCompanionIntro, isCompanionIntroHidden } from './introPreference';

const FEATURES: [LucideIcon, string][] = [
  [ContactRound, 'Send personas both ways'],
  [Users, 'Send character cards both ways'],
  [Book, 'Send lorebooks both ways'],
  [ExternalLink, 'Open the Vault from SillyTavern'],
];

const STEPS = ['Install the extension in SillyTavern.', 'Pair it with this Vault.'];

export function CompanionIntro({ connected, onContinue }: { connected: boolean; onContinue: () => void }) {
  const [hide, setHide] = useState(isCompanionIntroHidden);

  return (
    <div className="space-y-4 sm:space-y-6">
      <div className="px-1">
        <h2 className="text-xl font-semibold">Pair SillyTavern with your Vault</h2>
        <p className="mt-1 leading-relaxed text-fg-muted">
          Companion is a SillyTavern extension that sends things to CharacterVault and back. Your data stays local.
        </p>
      </div>
      <SettingsGroup title="What you can do">
        {FEATURES.map(([Icon, text]) => (
          <p key={text} className="flex items-center gap-3 px-4 py-3"><Icon className="size-4 shrink-0 text-accent" />{text}</p>
        ))}
      </SettingsGroup>
      <SettingsGroup title="Is it for you?">
        <p className="flex gap-3 px-4 py-3"><Check className="mt-0.5 size-4 shrink-0 text-success" />Yes, if you use SillyTavern and CharacterVault together.</p>
        <p className="flex gap-3 px-4 py-3"><X className="mt-0.5 size-4 shrink-0 text-fg-muted" />No, if you only use CharacterVault or prefer moving files by hand.</p>
      </SettingsGroup>
      {!connected && (
        <SettingsGroup title="Get started">
          <ol>
            {STEPS.map((step, index) => (
              <li key={step} className="flex items-center gap-3 px-4 py-2.5">
                <span className="flex size-6 shrink-0 items-center justify-center rounded-full bg-accent-soft text-xs font-semibold text-accent" aria-hidden="true">{index + 1}</span>
                {step}
              </li>
            ))}
          </ol>
        </SettingsGroup>
      )}
      <div className="flex flex-col gap-3 sm:flex-row-reverse sm:items-center sm:justify-between">
        <button
          type="button"
          className="inline-flex min-h-10 items-center justify-center rounded-lg bg-accent px-5 py-2 text-sm font-medium text-accent-fg hover:opacity-90"
          onClick={() => {
            if (!connected) hideCompanionIntro(hide);
            onContinue();
          }}
        >
          {connected ? 'Back' : 'Continue to setup'}
        </button>
        {!connected && (
          <label className="flex min-h-10 cursor-pointer items-center justify-center gap-2 px-1 text-fg-muted">
            <input type="checkbox" className="size-4 accent-accent" checked={hide} onChange={event => setHide(event.target.checked)} />
            Don't show this again
          </label>
        )}
      </div>
    </div>
  );
}
