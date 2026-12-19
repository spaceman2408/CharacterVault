/**
 * @fileoverview Character section tab visibility & order settings.
 * @module components/settings/tabs/SectionsTab
 */

import React from 'react';
import { ArrowDown, ArrowUp, Eye, EyeOff, RotateCcw } from 'lucide-react';
import {
  CHARACTER_SECTIONS,
  DEFAULT_SECTION_ORDER,
  type CharacterSection,
} from '../../../db/characterTypes';
import { SettingsGroup } from '../components/SettingsGroup';
import { SettingsRow } from '../components/SettingsRow';

const iconButtonClass =
  'inline-flex min-h-11 min-w-11 items-center justify-center rounded-md text-fg-muted transition-colors hover:bg-hover hover:text-fg focus:outline-none focus-visible:ring-2 focus-visible:ring-accent/50 disabled:cursor-default disabled:opacity-25 disabled:hover:bg-transparent md:min-h-8 md:min-w-8';
import type { SettingsTabProps } from '../types';

export const SectionsTab: React.FC<SettingsTabProps> = ({ draft, setDraft }) => {
  const { sectionOrder: localSectionOrder, hiddenSections: localHiddenSections } = draft;

  const setLocalSectionOrder = (next: CharacterSection[] | ((prev: CharacterSection[]) => CharacterSection[])) => {
    setDraft((prev) => ({
      ...prev,
      sectionOrder: typeof next === 'function' ? next(prev.sectionOrder) : next,
    }));
  };

  const setLocalHiddenSections = (
    next: CharacterSection[] | ((prev: CharacterSection[]) => CharacterSection[])
  ) => {
    setDraft((prev) => ({
      ...prev,
      hiddenSections: typeof next === 'function' ? next(prev.hiddenSections) : next,
    }));
  };

  const visibleIds = localSectionOrder.filter((id) => !localHiddenSections.includes(id));
  const hiddenIds = localSectionOrder.filter((id) => localHiddenSections.includes(id));

  const swap = (a: number, b: number) => {
    if (a < 0 || b < 0) return;
    const next = [...localSectionOrder];
    [next[a], next[b]] = [next[b], next[a]];
    setLocalSectionOrder(next);
  };

  return (
    <div className="space-y-6">
      <SettingsGroup
        id="sections-order"
        title="Shown in the editor"
        scope={
          <button
            type="button"
            onClick={() => {
              setLocalSectionOrder([...DEFAULT_SECTION_ORDER]);
              setLocalHiddenSections([]);
            }}
            className="inline-flex min-h-11 items-center gap-1.5 rounded-lg px-2 text-xs font-medium text-fg-muted transition-colors hover:bg-accent-soft hover:text-accent md:min-h-7"
          >
            <RotateCcw className="h-3.5 w-3.5" aria-hidden />
            Reset to defaults
          </button>
        }
      >
        {visibleIds.map((sectionId, visIdx) => {
          const meta = CHARACTER_SECTIONS.find((s) => s.id === sectionId);
          if (!meta) return null;
          const realIdx = localSectionOrder.indexOf(sectionId);
          const prevRealIdx = visIdx > 0 ? localSectionOrder.indexOf(visibleIds[visIdx - 1]) : -1;
          const nextRealIdx =
            visIdx < visibleIds.length - 1 ? localSectionOrder.indexOf(visibleIds[visIdx + 1]) : -1;
          return (
            <SettingsRow key={sectionId} label={meta.label} description={meta.description}>
              <button
                type="button"
                onClick={() => swap(realIdx, prevRealIdx)}
                disabled={visIdx === 0}
                className={iconButtonClass}
                aria-label={`Move ${meta.label} up`}
              >
                <ArrowUp className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={() => swap(realIdx, nextRealIdx)}
                disabled={visIdx >= visibleIds.length - 1}
                className={iconButtonClass}
                aria-label={`Move ${meta.label} down`}
              >
                <ArrowDown className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={() => setLocalHiddenSections((prev) => [...prev, sectionId])}
                className={iconButtonClass}
                aria-label={`Hide ${meta.label}`}
                title="Hide tab"
              >
                <Eye className="h-4 w-4" />
              </button>
            </SettingsRow>
          );
        })}
      </SettingsGroup>

      {hiddenIds.length > 0 && (
        <SettingsGroup id="sections-hidden" title="Hidden">
          {hiddenIds.map((sectionId) => {
            const meta = CHARACTER_SECTIONS.find((s) => s.id === sectionId);
            if (!meta) return null;
            return (
              <SettingsRow key={sectionId} label={meta.label} description={meta.description}>
                <button
                  type="button"
                  onClick={() =>
                    setLocalHiddenSections((prev) => prev.filter((id) => id !== sectionId))
                  }
                  className={iconButtonClass}
                  aria-label={`Show ${meta.label}`}
                  title="Show tab"
                >
                  <EyeOff className="h-4 w-4" />
                </button>
              </SettingsRow>
            );
          })}
        </SettingsGroup>
      )}
    </div>
  );
};
