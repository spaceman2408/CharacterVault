import React from 'react';
import { highlightParts, type SettingEntry, type SettingHit } from '../settingsIndex';
import type { SettingsTabModule } from '../types';

interface SettingsSearchResultsProps {
  query: string;
  hits: SettingHit[];
  tabs: SettingsTabModule[];
  onOpen: (entry: SettingEntry) => void;
}

const Highlighted: React.FC<{ text: string; query: string }> = ({ text, query }) => (
  <>
    {highlightParts(text, query).map((part, i) =>
      part.hit ? (
        <mark key={i} className="rounded-sm bg-accent-soft text-accent">
          {part.text}
        </mark>
      ) : (
        <React.Fragment key={i}>{part.text}</React.Fragment>
      )
    )}
  </>
);

export const SettingsSearchResults: React.FC<SettingsSearchResultsProps> = ({
  query,
  hits,
  tabs,
  onOpen,
}) => {
  if (hits.length === 0) {
    return (
      <p className="py-12 text-center text-sm text-fg-muted">
        No settings match “{query.trim()}”.
      </p>
    );
  }

  return (
    <div className="space-y-6">
      {tabs.map((tab) => {
        const sectionHits = hits.filter((hit) => hit.entry.section === tab.id);
        if (sectionHits.length === 0) return null;
        const groups = [...new Set(sectionHits.map((hit) => hit.entry.groupId))];
        return (
          <section key={tab.id} aria-label={tab.label}>
            <h3 className="px-1 pb-2 text-sm font-semibold text-fg">{tab.label}</h3>
            <div className="space-y-3">
              {groups.map((groupId) => {
                const groupHits = sectionHits.filter((hit) => hit.entry.groupId === groupId);
                return (
                  <div key={groupId}>
                    <p className="px-1 pb-1 text-xs text-fg-muted">{groupHits[0].entry.group}</p>
                    <ul className="overflow-hidden rounded-lg border border-border bg-surface [&>*+*]:border-t [&>*+*]:border-border">
                      {groupHits.map(({ entry, visibility }) => (
                        <li key={entry.id}>
                          <button
                            type="button"
                            onClick={() => onOpen(entry)}
                            className={`block min-h-12 w-full px-4 py-2.5 text-left transition-colors hover:bg-hover focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-accent/50 ${
                              visibility.shown ? '' : 'opacity-60'
                            }`}
                          >
                            <span className="block text-sm text-fg">
                              <Highlighted text={entry.label} query={query} />
                            </span>
                            {entry.desc && (
                              <span className="mt-0.5 block text-xs leading-relaxed text-fg-muted">
                                <Highlighted text={entry.desc} query={query} />
                              </span>
                            )}
                            {!visibility.shown && visibility.why && (
                              <span className="mt-0.5 block text-xs italic text-fg-muted">
                                {visibility.why}
                              </span>
                            )}
                          </button>
                        </li>
                      ))}
                    </ul>
                  </div>
                );
              })}
            </div>
          </section>
        );
      })}
    </div>
  );
};
