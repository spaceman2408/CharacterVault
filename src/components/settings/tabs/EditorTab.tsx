/**
 * @fileoverview Editor preferences tab (default chat, editor links, Creator Notes warning, export check, colors, spellcheck).
 * @module components/settings/tabs/EditorTab
 */

import React, { useEffect, useState } from 'react';
import type {
  DefaultChatPanel,
  MacroHighlightSettings,
  RoleplayHighlightSettings,
} from '../../../db/characterTypes';
import {
  customRoleplayColor,
  DEFAULT_MACRO_HIGHLIGHT_SETTINGS,
  DEFAULT_ROLEPLAY_HIGHLIGHT_SETTINGS,
} from '../../../db/characterTypes';
import { SettingsGroup } from '../components/SettingsGroup';
import { SettingsRow } from '../components/SettingsRow';
import { SettingsToggle } from '../components/SettingsToggle';
import type { SettingsTabProps } from '../types';
import { AGENT_NAME } from '../../../utils/agentName';

const CHAT_PANEL_OPTIONS: Array<{ id: DefaultChatPanel; label: string; hint: string }> = [
  { id: 'orion', label: 'Orion', hint: 'Chat that does not write the card' },
  { id: 'agent', label: AGENT_NAME, hint: 'Agent that writes the open card or book' },
];

const linkButtonClass =
  'inline-flex min-h-11 items-center text-xs font-medium text-accent hover:underline md:min-h-0';

type RoleplayColorKey = 'dialogue' | 'narration' | 'action';

type MacroColorKey = 'macroChar' | 'macroUser';

type EditorColorKey = RoleplayColorKey | MacroColorKey;

const ROLEPLAY_COLOR_FIELDS: Array<{ key: RoleplayColorKey; label: string; hint: string }> = [
  { key: 'dialogue', label: 'Quoted dialogue', hint: '"spoken words" (blank = theme color)' },
  { key: 'narration', label: 'Narration', hint: 'plain prose (blank = editor text)' },
  { key: 'action', label: 'Asterisked actions', hint: '*emotes* (blank = theme color)' },
];

const MACRO_COLOR_FIELDS: Array<{
  key: MacroColorKey;
  setting: keyof MacroHighlightSettings;
  label: string;
  hint: string;
}> = [
  { key: 'macroChar', setting: 'char', label: '{{char}}', hint: 'character name placeholder' },
  { key: 'macroUser', setting: 'user', label: '{{user}}', hint: 'player name placeholder' },
];

function cssValueToHex(value: string): string | null {
  if (isHexColor(value)) return value.toLowerCase();
  const match = /^rgba?\(\s*(\d{1,3})\s*,\s*(\d{1,3})\s*,\s*(\d{1,3})(?:\s*,\s*[\d.]+)?\s*\)$/.exec(value);
  if (!match) return null;
  const channel = (n: number) => Math.max(0, Math.min(255, n)).toString(16).padStart(2, '0');
  return `#${channel(Number(match[1]))}${channel(Number(match[2]))}${channel(Number(match[3]))}`;
}

/** Display color for the narration picker when it follows the editor text. */
function editorTextHex(): string {
  if (typeof document === 'undefined') return '#6b7280';
  const raw = getComputedStyle(document.documentElement).getPropertyValue('--editor-text').trim();
  return cssValueToHex(raw) ?? '#6b7280';
}

/** Display color for a picker whose setting is blank (follow the theme). */
function themeVarHex(name: '--macro-char' | '--macro-user' | '--rp-dialogue' | '--rp-action'): string {
  if (typeof document === 'undefined') return '#6b7280';
  const raw = getComputedStyle(document.documentElement).getPropertyValue(name).trim();
  return cssValueToHex(raw) ?? '#6b7280';
}

/** Picker display value for a blank setting. */
function blankDisplayHex(colorKey: EditorColorKey): string {
  switch (colorKey) {
    case 'narration':
      return editorTextHex();
    case 'macroChar':
      return themeVarHex('--macro-char');
    case 'macroUser':
      return themeVarHex('--macro-user');
    case 'dialogue':
      return themeVarHex('--rp-dialogue');
    case 'action':
      return themeVarHex('--rp-action');
  }
}

function isHexColor(value: string): boolean {
  return /^#[0-9a-fA-F]{6}$/.test(value);
}

const EditorColorRow: React.FC<{
  id?: string;
  colorKey: EditorColorKey;
  label: string;
  hint: string;
  value: string;
  /** When true, clearing the field restores the theme default. */
  allowBlank: boolean;
  indent?: boolean;
  onChange: (hex: string) => void;
}> = ({ id, colorKey, label, hint, value, allowBlank, indent, onChange }) => {
  const [text, setText] = useState(value);

  useEffect(() => {
    setText(value);
  }, [value]);

  const pickerValue = isHexColor(value) ? value : blankDisplayHex(colorKey);

  return (
    <SettingsRow id={id} indent={indent} label={label} description={hint}>
      <input
        type="color"
        aria-label={`${label} color picker`}
        value={pickerValue}
        onChange={(e) => onChange(e.target.value)}
        className="h-9 w-12 shrink-0 cursor-pointer rounded-lg border border-border-strong bg-surface p-1 max-md:h-11"
      />
      <input
        type="text"
        aria-label={`${label} hex color`}
        value={text}
        spellCheck={false}
        maxLength={7}
        placeholder={allowBlank ? 'auto' : undefined}
        onChange={(e) => {
          setText(e.target.value);
          if (e.target.value === '' && allowBlank) onChange('');
          else if (isHexColor(e.target.value)) onChange(e.target.value.toLowerCase());
        }}
        onBlur={() => setText(value)}
        className="w-20 shrink-0 rounded-lg border border-border-strong bg-surface px-2 py-1.5 font-mono text-xs text-fg outline-none! focus:ring-2 focus:ring-accent/50 max-md:min-h-11"
      />
    </SettingsRow>
  );
};

export const EditorTab: React.FC<SettingsTabProps> = ({ draft, setDraft }) => {
  const roleplay: RoleplayHighlightSettings =
    draft.roleplayHighlight ?? { ...DEFAULT_ROLEPLAY_HIGHLIGHT_SETTINGS };

  const setRoleplay = (updates: Partial<RoleplayHighlightSettings>) =>
    setDraft((prev) => ({
      ...prev,
      roleplayHighlight: {
        ...(prev.roleplayHighlight ?? DEFAULT_ROLEPLAY_HIGHLIGHT_SETTINGS),
        ...updates,
      },
    }));

  const macro: MacroHighlightSettings =
    draft.macroHighlight ?? { ...DEFAULT_MACRO_HIGHLIGHT_SETTINGS };

  const setMacro = (updates: Partial<MacroHighlightSettings>) =>
    setDraft((prev) => ({
      ...prev,
      macroHighlight: {
        ...(prev.macroHighlight ?? DEFAULT_MACRO_HIGHLIGHT_SETTINGS),
        ...updates,
      },
    }));

  return (
    <div className="space-y-6">
      <SettingsGroup id="editor-chat" title="Chat panel">
        <SettingsRow
          id="editor-default-chat"
          label="Default chat"
          description="Ask AI opens on this chat. You can switch in its header."
        >
          <div
            role="radiogroup"
            aria-label="Default chat panel"
            className="inline-flex overflow-hidden rounded-lg border border-border-strong"
          >
            {CHAT_PANEL_OPTIONS.map(({ id, label, hint }) => {
              const selected = draft.defaultChatPanel === id;
              return (
                <button
                  key={id}
                  type="button"
                  role="radio"
                  aria-checked={selected}
                  title={hint}
                  onClick={() => setDraft((prev) => ({ ...prev, defaultChatPanel: id }))}
                  className={`min-h-11 px-4 text-sm font-medium transition-colors outline-none! focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-accent/50 md:min-h-9 [&+&]:border-l [&+&]:border-border-strong ${
                    selected ? 'bg-accent-soft text-accent' : 'text-fg-muted hover:bg-hover hover:text-fg'
                  }`}
                >
                  {label}
                </button>
              );
            })}
          </div>
        </SettingsRow>
      </SettingsGroup>

      <SettingsGroup id="editor-links" title="Links and previews">
        <SettingsToggle
          trailing
          id="editor-image-links"
          checked={draft.markdownImageOpenLinks}
          onChange={(checked) => setDraft((prev) => ({ ...prev, markdownImageOpenLinks: checked }))}
          label="Open Markdown image links with Ctrl+click"
          description={
            <>
              Ctrl+click (⌘+click on Mac) or tap <code className="text-xs">![](https://…)</code> to
              open it after a warning.
            </>
          }
        />
        <SettingsToggle
          trailing
          id="editor-remote-warning"
          checked={draft.creatorNotesRemoteWarning}
          onChange={(checked) => setDraft((prev) => ({ ...prev, creatorNotesRemoteWarning: checked }))}
          label="Warn about remote content in Creator Notes preview"
          description="Remote images, fonts and styles tell their site you opened the card."
        />
      </SettingsGroup>

      <SettingsGroup id="editor-export" title="Export">
        <SettingsToggle
          trailing
          id="editor-export-check"
          checked={draft.exportChecklist}
          onChange={(checked) => setDraft((prev) => ({ ...prev, exportChecklist: checked }))}
          label="Check cards before export"
          description="Lists likely mistakes, like an empty first message, before the download."
        />
      </SettingsGroup>

      <SettingsGroup id="editor-roleplay" title="Roleplay colors">
        <SettingsToggle
          trailing
          id="editor-roleplay-on"
          checked={roleplay.enabled}
          onChange={(checked) => setRoleplay({ enabled: checked })}
          label="Color dialogue, narration, and actions"
          description={
            <>
              <code className="text-xs">&quot;Quotes&quot;</code> use dialogue,{' '}
              <code className="text-xs">*asterisks*</code> use action, the rest narration.
            </>
          }
        />
        {roleplay.enabled && (
          <>
            {ROLEPLAY_COLOR_FIELDS.map(({ key, label, hint }, index) => (
              <EditorColorRow
                key={key}
                id={index === 0 ? 'editor-roleplay-colors' : undefined}
                indent
                colorKey={key}
                label={label}
                hint={hint}
                value={customRoleplayColor(roleplay, key)}
                allowBlank
                onChange={(hex) => setRoleplay({ [key]: hex || DEFAULT_ROLEPLAY_HIGHLIGHT_SETTINGS[key] })}
              />
            ))}
            <div className="border-t-0! space-y-2 py-2.5 pl-9 pr-4">
              <div
                aria-label="Roleplay color preview"
                className="rounded-lg border border-border bg-bg px-3 py-2.5 text-sm leading-relaxed"
              >
                <span style={{ color: customRoleplayColor(roleplay, 'action') || 'var(--rp-action)' }}>*He steps closer, rain dripping from his coat.* </span>
                <span style={{ color: customRoleplayColor(roleplay, 'dialogue') || 'var(--rp-dialogue)' }}>&quot;Stay with me.&quot; </span>
                <span style={{ color: roleplay.narration || undefined }}>The storm keeps falling outside.</span>
              </div>
              <button
                type="button"
                onClick={() => setRoleplay({ ...DEFAULT_ROLEPLAY_HIGHLIGHT_SETTINGS, enabled: true })}
                className={linkButtonClass}
              >
                Reset to default colors
              </button>
            </div>
          </>
        )}
      </SettingsGroup>

      <SettingsGroup id="editor-macros" title="Name macros">
        <SettingsToggle
          trailing
          id="editor-macro-convert"
          checked={draft.macroAutoConvert}
          onChange={(checked) => setDraft((prev) => ({ ...prev, macroAutoConvert: checked }))}
          label="Turn typed char and user into macros"
          description={
            <>
              <code className="text-xs">char</code> + space becomes{' '}
              <code className="text-xs">{'{{char}}'}</code>. Backspace right after keeps the word.
            </>
          }
        />
        {MACRO_COLOR_FIELDS.map(({ key, setting, label, hint }, index) => (
          <EditorColorRow
            key={key}
            id={index === 0 ? 'editor-macro-colors' : undefined}
            colorKey={key}
            label={label}
            hint={`${hint}. Clear to follow the theme.`}
            value={macro[setting]}
            allowBlank
            onChange={(hex) => setMacro({ [setting]: hex })}
          />
        ))}
        <div className="space-y-2 px-4 py-2.5">
          <div
            aria-label="Name macro color preview"
            className="rounded-lg border border-border bg-bg px-3 py-2.5 text-sm leading-relaxed"
          >
            <span style={{ color: macro.char || 'var(--macro-char)' }}>{'{{char}}'}</span>
            {' greets '}
            <span style={{ color: macro.user || 'var(--macro-user)' }}>{'{{user}}'}</span>
            {' with a smile.'}
          </div>
          <button
            type="button"
            onClick={() => setMacro({ ...DEFAULT_MACRO_HIGHLIGHT_SETTINGS })}
            className={linkButtonClass}
          >
            Reset to automatic colors
          </button>
        </div>
      </SettingsGroup>

      <SettingsGroup id="editor-spellcheck" title="Spellcheck">
        <SettingsToggle
          trailing
          id="editor-spellcheck-on"
          checked={draft.spellcheckEnabled}
          onChange={(checked) => setDraft((prev) => ({ ...prev, spellcheckEnabled: checked }))}
          label="Enable in-editor spellcheck"
          description="The dictionary downloads on first use, then works offline."
        />
        {draft.spellcheckEnabled && (
          <SettingsRow
            id="editor-spellcheck-language"
            indent
            label="Language"
            htmlFor="editor-spellcheck-language-select"
          >
            <select
              id="editor-spellcheck-language-select"
              value={draft.spellcheckLanguage}
              onChange={(e) => setDraft((prev) => ({ ...prev, spellcheckLanguage: e.target.value }))}
              className="min-h-11 rounded-lg border border-border-strong bg-surface px-3 text-sm font-medium text-fg outline-none! focus:ring-2 focus:ring-accent/50 md:min-h-9"
            >
              <option value="en">English (en-US)</option>
            </select>
          </SettingsRow>
        )}
      </SettingsGroup>
    </div>
  );
};
