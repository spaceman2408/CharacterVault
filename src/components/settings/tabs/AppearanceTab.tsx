import React from 'react';
import { Check } from 'lucide-react';
import { setMascotShown, useMascotShown } from '../../../utils/mascotShown';
import { setTheme, THEMES, useTheme, type AppTheme, type ThemeMode } from '../../../utils/theme';
import { SettingsGroup } from '../components/SettingsGroup';
import { SettingsToggle } from '../components/SettingsToggle';
import { AGENT_NAME } from '../../../utils/agentName';

const MODES: Array<{ mode: ThemeMode; title: string }> = [
  { mode: 'light', title: 'Light themes' },
  { mode: 'dark', title: 'Dark themes' },
];

const ThemeTile: React.FC<{ theme: AppTheme; active: boolean }> = ({ theme, active }) => (
  <button
    type="button"
    aria-pressed={active}
    onClick={() => setTheme(theme.id)}
    className={`overflow-hidden rounded-lg border bg-surface text-left outline-none! transition-colors focus-visible:ring-2 focus-visible:ring-accent ${
      active ? 'border-accent ring-1 ring-accent' : 'border-border-strong hover:border-accent'
    }`}
  >
    {/* data-theme gives the preview that theme's variables; bg-surface and friends resolve on the root. */}
    <span data-theme={theme.id} aria-hidden className="flex h-24 gap-2 bg-(--bg) p-2.5">
      <span className="flex w-1/4 flex-col gap-1.5 rounded border border-(--border) bg-(--surface) p-1.5">
        <span className="h-1.5 rounded-full bg-(--accent)" />
        <span className="h-1.5 rounded-full bg-(--fg-subtle)" />
        <span className="h-1.5 w-2/3 rounded-full bg-(--fg-subtle)" />
      </span>
      <span className="flex min-w-0 flex-1 flex-col gap-1.5 rounded border border-(--border) bg-(--surface) p-2">
        <span className="h-2 w-1/2 rounded-full bg-(--fg)" />
        <span className="h-1.5 rounded-full bg-(--fg-muted)" />
        <span className="h-1.5 w-3/4 rounded-full bg-(--rp-dialogue)" />
        <span className="mt-auto flex h-4 w-12 items-center justify-center self-end rounded bg-(--accent)">
          <span className="h-1 w-6 rounded-full bg-(--accent-fg)" />
        </span>
      </span>
    </span>
    <span className="flex min-h-11 items-center justify-between gap-2 border-t border-border px-3 text-sm font-medium text-fg md:min-h-9">
      {theme.label}
      {active && <Check className="size-4 shrink-0 text-accent" aria-hidden />}
    </span>
  </button>
);

export const AppearanceTab: React.FC = () => {
  const state = useTheme();
  const mascotShown = useMascotShown();
  const current = state[state.mode];

  return (
    <div className="space-y-6">
      {MODES.map(({ mode, title }) => (
        <SettingsGroup key={mode} id={`appearance-${mode}`} title={title} plain>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
            {THEMES.filter((theme) => theme.mode === mode).map((theme) => (
              <ThemeTile key={theme.id} theme={theme} active={theme.id === current} />
            ))}
          </div>
        </SettingsGroup>
      ))}
      <p className="px-1 text-xs text-fg-muted">
        The sun and moon button switches between your last light and dark theme.
      </p>
      <SettingsGroup id="appearance-mascot" title="Mascot">
        <SettingsToggle
          trailing
          id="mascot-shown"
          checked={mascotShown}
          onChange={setMascotShown}
          label="Show the mascot in the corner"
          description={`When off, he still appears while ${AGENT_NAME} is busy or waiting somewhere else.`}
        />
      </SettingsGroup>
    </div>
  );
};
