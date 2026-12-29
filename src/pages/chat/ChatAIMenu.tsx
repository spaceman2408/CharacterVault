import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Bot, Check, Settings } from 'lucide-react';
import type { AIConfig, CustomBaseUrlPreset, SamplerSettings } from '../../db/characterTypes';
import {
  aiConfigLabel,
  applySavedPreset,
  describeAISettings,
  findSavedPreset,
} from '../../components/settings/config/aiBaseUrlPresets';
import { characterSettingsService } from '../../services/CharacterSettingsService';

/** Matches `w-72` below, and the space kept at the screen's edges. */
const MENU_WIDTH = 288;
const EDGE = 8;

interface ChatAIMenuProps {
  ai: AIConfig | null;
  sampler: SamplerSettings;
  buttonClassName: string;
  onOpenSettings: () => void;
}

/** Quick switch between the saved AI presets; it changes the app's AI settings, not just this chat. */
export function ChatAIMenu({ ai, sampler, buttonClassName, onOpenSettings }: ChatAIMenuProps): React.ReactElement {
  const [position, setPosition] = useState<{ top: number; right: number } | null>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const open = position !== null;

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (event: MouseEvent) => {
      const target = event.target as Node;
      if (buttonRef.current?.contains(target) || menuRef.current?.contains(target)) return;
      setPosition(null);
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      event.preventDefault();
      setPosition(null);
      buttonRef.current?.focus();
    };
    document.addEventListener('mousedown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [open]);

  const toggle = () => {
    if (open) {
      setPosition(null);
      return;
    }
    const rect = buttonRef.current?.getBoundingClientRect();
    if (rect) setPosition({ top: rect.bottom + 4, right: Math.max(EDGE, Math.min(window.innerWidth - rect.right, window.innerWidth - MENU_WIDTH - EDGE)) });
  };

  const choose = async (preset: CustomBaseUrlPreset) => {
    setPosition(null);
    const current = await characterSettingsService.getAISettings();
    await characterSettingsService.saveAISettings(applySavedPreset(current, preset));
  };

  const presets = ai?.customBaseUrlPresets ?? [];
  const current = ai ? findSavedPreset(presets, ai.baseUrl, ai.modelId) : undefined;
  const info = ai ? describeAISettings(ai, sampler) : null;

  return (
    <>
      <button
        ref={buttonRef}
        type="button"
        onClick={toggle}
        className={buttonClassName}
        title={ai ? `AI: ${aiConfigLabel(ai)}` : 'AI'}
        aria-label="AI preset"
        aria-expanded={open}
        aria-haspopup="menu"
      >
        <Bot className="w-4 h-4" />
      </button>
      {open &&
        createPortal(
          <div
            ref={menuRef}
            role="menu"
            aria-label="AI preset"
            className="fixed z-9999 w-72 max-w-[calc(100vw-1rem)] overflow-hidden rounded-xl border border-border bg-surface shadow-xl"
            style={{ top: position.top, right: position.right }}
          >
            {ai && info && (
              <div className="border-b border-border px-3 py-2">
                <p className="text-xs font-semibold text-fg truncate">{aiConfigLabel(ai)}</p>
                <p className="mt-0.5 text-[11px] text-fg-muted break-all">{info.model}</p>
                <p className="text-[11px] text-fg-muted">Thinking: {info.thinking}</p>
              </div>
            )}
            {presets.length > 0 && (
              <div className="max-h-72 overflow-y-auto p-1">
                {presets.map((preset) => {
                  const selected = preset === current;
                  return (
                    <button
                      key={`${preset.baseUrl}|${preset.modelId ?? ''}`}
                      type="button"
                      role="menuitemradio"
                      aria-checked={selected}
                      onClick={() => void choose(preset)}
                      className="flex w-full items-center gap-2 rounded-lg px-2 py-2 text-left text-sm text-fg transition-colors hover:bg-hover"
                    >
                      <span className="min-w-0 flex-1 truncate">{preset.label}</span>
                      {selected && <Check className="w-4 h-4 shrink-0 text-accent" />}
                    </button>
                  );
                })}
              </div>
            )}
            <div className={presets.length > 0 ? 'border-t border-border p-1' : 'p-1'}>
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  setPosition(null);
                  onOpenSettings();
                }}
                className="flex w-full items-center gap-2 rounded-lg px-2 py-2 text-left text-sm text-fg-muted transition-colors hover:bg-hover hover:text-fg"
              >
                <Settings className="w-4 h-4 shrink-0" />
                AI settings
              </button>
            </div>
          </div>,
          document.body,
        )}
    </>
  );
}
