import React, { memo, useEffect, useMemo, useRef } from 'react';
import { CornerUpLeft, Maximize2 } from 'lucide-react';
import type { VaultChat, VaultChatNode } from '../../db/characterTypes';
import type { ChatTree, MacroNames } from '../../services/chat';
import { branchGraph, type BranchGraphRow } from './branchGraph';
import { ChatBranchCard, type ChatBranchActions } from './ChatBranchCard';
import { ChatSidePanel } from './ChatSidePanel';
import { useChatBranches } from './useChatBranches';

/** Distance between two lines of the graph, squeezed so a deep tree still leaves room for text. */
const LANE = 18;
const GRAPH_WIDTH = 110;
/** Where a row's dot sits, level with its name. */
const DOT_Y = 21;

interface ChatBranchesPanelProps extends ChatBranchActions {
  tree: ChatTree;
  path: readonly VaultChatNode[];
  chat: VaultChat | null;
  names: MacroNames;
  /** The message whose branches to scroll to; null for the opening, undefined for none. */
  focusParentId?: string | null;
  busy: boolean;
  onBack: () => void;
  onExpand: () => void;
  onClose: () => void;
}

function scrollWithinList(list: HTMLElement | null, target: HTMLElement | null | undefined, align: 'center' | 'start') {
  if (!list || !target) return;
  const viewport = list.getBoundingClientRect();
  const rect = target.getBoundingClientRect();
  if (align === 'center' && rect.top >= viewport.top && rect.bottom <= viewport.bottom) return;
  const inset = align === 'center' ? Math.max(0, (viewport.height - rect.height) / 2) : 0;
  list.scrollTop += rect.top - viewport.top - inset;
}

function GraphLines({ row, step, here }: { row: BranchGraphRow; step: number; here: boolean }): React.ReactElement {
  const x = (lane: number) => (lane + 0.5) * step;
  const line = (active: boolean) => (active ? 'z-1 border-accent' : 'border-fg-subtle/50');
  return (
    <>
      {row.through.map(({ lane, active }) => (
        <span key={lane} className={`absolute inset-y-0 -ml-px border-l-2 ${line(active)}`} style={{ left: x(lane) }} />
      ))}
      {row.lane > 0 && (
        <span
          className={`absolute top-0 -ml-px rounded-bl-lg border-b-2 border-l-2 ${line(row.active)}`}
          style={{ left: x(row.lane - 1), width: step, height: DOT_Y + 1 }}
        />
      )}
      {row.below && (
        <span className={`absolute bottom-0 -ml-px border-l-2 ${line(row.below.active)}`} style={{ left: x(row.lane), top: DOT_Y }} />
      )}
      <span
        className={`absolute z-2 size-3 -translate-1/2 rounded-full border-2 ${
          row.active ? 'border-accent' : 'border-fg-subtle'
        } ${here ? 'bg-accent' : 'bg-surface'}`}
        style={{ left: x(row.lane), top: DOT_Y }}
      />
    </>
  );
}

/** Memoized: typing and streaming re-render the page. Keep its props stable. */
export const ChatBranchesPanel = memo(function ChatBranchesPanel({
  tree,
  path,
  chat,
  names,
  focusParentId,
  busy,
  onOpen,
  onShowSplit,
  onRename,
  onDelete,
  onBack,
  onExpand,
  onClose,
}: ChatBranchesPanelProps): React.ReactElement {
  const { list, current, canGoBack, starting } = useChatBranches(tree, path, chat);
  const rows = useMemo(() => branchGraph(list, current), [list, current]);
  const step = Math.min(LANE, GRAPH_WIDTH / (Math.max(0, ...rows.map((row) => row.lane)) + 1));
  const graphWidth = rows.reduce((widest, row) => Math.max(widest, row.lane + 1), 1) * step;
  const listRef = useRef<HTMLOListElement>(null);

  const currentBranch = current?.id;
  useEffect(() => {
    scrollWithinList(listRef.current, listRef.current?.querySelector<HTMLElement>('[data-here]'), 'center');
  }, [currentBranch]);

  useEffect(() => {
    if (focusParentId === undefined) return;
    const rowsAtSplit = listRef.current?.querySelector<HTMLElement>(`[data-split="${CSS.escape(focusParentId ?? '')}"]`);
    scrollWithinList(listRef.current, rowsAtSplit, 'start');
  }, [focusParentId]);

  return (
    <ChatSidePanel
      title="Branches"
      onClose={onClose}
      actions={
        <button
          type="button"
          onClick={onExpand}
          className="rounded-lg p-1.5 text-fg-muted transition-colors hover:bg-hover hover:text-fg"
          title="Show as a tree"
          aria-label="Show as a tree"
        >
          <Maximize2 className="size-4" />
        </button>
      }
    >
      {canGoBack && (
        <div className="border-b border-border px-4 py-2">
          <button
            type="button"
            onClick={onBack}
            disabled={busy}
            className="inline-flex items-center gap-1.5 text-sm font-medium text-fg underline hover:opacity-80 disabled:opacity-60"
          >
            <CornerUpLeft className="w-4 h-4" />
            Back to previous branch
          </button>
        </div>
      )}
      {starting && <p className="px-4 py-4 text-sm text-fg-muted">Your new branch shows up here once it has a message.</p>}
      {rows.length > 1 ? (
        <ol ref={listRef} className="relative flex-1 overflow-y-auto px-3 py-3">
          {rows.map((row) => {
            const { branch } = row;
            const { splitId } = branch;
            const here = branch === current;
            return (
              <li
                key={branch.id}
                data-here={here || undefined}
                data-split={branch.parent ? (splitId ?? '') : undefined}
                className="flex"
              >
                <div aria-hidden="true" className="relative mr-1 shrink-0" style={{ width: graphWidth }}>
                  <GraphLines row={row} step={step} here={here} />
                </div>
                <div className="mb-1 min-w-0 flex-1">
                  <ChatBranchCard
                    branch={branch}
                    names={names}
                    active={row.active}
                    here={here}
                    busy={busy}
                    onOpen={onOpen}
                    onShowSplit={onShowSplit}
                    onRename={onRename}
                    onDelete={onDelete}
                  />
                </div>
              </li>
            );
          })}
        </ol>
      ) : (
        !starting && <p className="px-4 py-4 text-sm text-fg-muted">No branches yet. Use Branch from here on a message to start one.</p>
      )}
    </ChatSidePanel>
  );
});
