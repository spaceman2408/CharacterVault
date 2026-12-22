import React, { useEffect, useRef } from 'react';
import type { VaultChatNode } from '../../db/characterTypes';
import type { MacroNames } from '../../services/chat';
import { messageSnippet } from '../../services/chat/macros';
import { ChatSidePanel } from './ChatSidePanel';

interface ChatGreetingsPanelProps {
  /** The opening message; its swipes are the greetings. */
  greeting: VaultChatNode;
  names: MacroNames;
  onPick: (index: number) => void;
  onClose: () => void;
}

export function ChatGreetingsPanel({ greeting, names, onPick, onClose }: ChatGreetingsPanelProps): React.ReactElement {
  const currentRef = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    currentRef.current?.scrollIntoView({ block: 'nearest' });
  }, []);

  return (
    <ChatSidePanel title="Greetings" onClose={onClose}>
      <ol className="flex-1 space-y-2 overflow-y-auto px-4 py-4">
        {greeting.swipes.map((_, index) => {
          const current = index === greeting.activeSwipe;
          return (
            <li key={index}>
              <button
                ref={current ? currentRef : undefined}
                type="button"
                onClick={() => onPick(index)}
                aria-current={current ? 'true' : undefined}
                className={`flex w-full gap-3 rounded-xl border px-3 py-2.5 text-left text-sm transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent ${
                  current ? 'border-accent/60 bg-accent-soft' : 'border-border bg-bg hover:bg-hover'
                }`}
              >
                <span className={`w-5 shrink-0 font-semibold tabular-nums ${current ? 'text-accent' : 'text-fg-muted'}`}>{index + 1}</span>
                <span className="line-clamp-4 min-w-0 flex-1 leading-relaxed text-fg wrap-anywhere">
                  {messageSnippet({ ...greeting, activeSwipe: index }, names)}
                </span>
              </button>
            </li>
          );
        })}
      </ol>
    </ChatSidePanel>
  );
}
