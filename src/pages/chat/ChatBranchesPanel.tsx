import React, { memo, useEffect, useMemo, useRef } from 'react';
import { CornerUpLeft } from 'lucide-react';
import type { VaultChat, VaultChatNode } from '../../db/characterTypes';
import { chatBranches, countMessages, type ChatBranch, type ChatTree, type MacroNames } from '../../services/chat';
import { messageSnippet } from '../../services/chat/macros';
import { formatRelativeTime } from '../../components/vault/utils';
import { branchGraph, type BranchGraphRow } from './branchGraph';
import { ChatSidePanel } from './ChatSidePanel';

/** Distance between two lines of the graph, squeezed so a deep tree still leaves room for text. */
const LANE = 18;
const GRAPH_WIDTH = 110;
/** Where a row's dot sits, level with its name. */
const DOT_Y = 21;

interface ChatBranchesPanelProps {
  tree: ChatTree;
  path: readonly VaultChatNode[];
  chat: VaultChat | null;
  names: MacroNames;
  /** The message whose branches to scroll to; null for the opening, undefined for none. */
  focusParentId?: string | null;
  busy: boolean;
  onOpen: (nodeId: string) => void;
  /** Goes to the message a branch split off after. */
  onShowSplit: (nodeId: string) => void;
  onBack: () => void;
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
  onBack,
  onClose,
}: ChatBranchesPanelProps): React.ReactElement {
  const { list, byMessage } = useMemo(() => chatBranches(tree, chat?.leafVisits), [tree, chat?.leafVisits]);
  const currentId = path.at(-1)?.id;
  const current = currentId === undefined ? undefined : byMessage.get(currentId);
  const rows = useMemo(() => branchGraph(list, current), [list, current]);
  const step = Math.min(LANE, GRAPH_WIDTH / (Math.max(0, ...rows.map((row) => row.lane)) + 1));
  const graphWidth = rows.reduce((widest, row) => Math.max(widest, row.lane + 1), 1) * step;
  const listRef = useRef<HTMLOListElement>(null);
  const previous = chat?.previousLeafId;
  const canGoBack = !!previous && previous !== currentId && tree.byId.has(previous);

  const currentBranch = current?.id;
  useEffect(() => {
    scrollWithinList(listRef.current, listRef.current?.querySelector<HTMLElement>('[data-here]'), 'center');
  }, [currentBranch]);

  useEffect(() => {
    if (focusParentId === undefined) return;
    const rowsAtSplit = listRef.current?.querySelector<HTMLElement>(`[data-split="${CSS.escape(focusParentId ?? '')}"]`);
    scrollWithinList(listRef.current, rowsAtSplit, 'start');
  }, [focusParentId]);

  const firstLine = (branch: ChatBranch) => messageSnippet(branch.nodes[0], names) || 'Empty message';
  const titleOf = (branch: ChatBranch) => (branch.parent ? (branch.name ?? firstLine(branch)) : 'Main');

  return (
    <ChatSidePanel title="Branches" onClose={onClose}>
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
                <div className={`mb-1 min-w-0 flex-1 rounded-lg ${here ? 'bg-accent-soft' : ''}`}>
                  <button
                    type="button"
                    aria-disabled={busy}
                    aria-current={here ? 'true' : undefined}
                    onClick={() => !busy && onOpen(branch.id)}
                    className="block w-full rounded-lg px-2.5 pt-2.5 pb-1 text-left transition-colors hover:bg-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent aria-disabled:cursor-wait aria-disabled:opacity-60"
                  >
                    <span className="flex items-center gap-2 text-sm">
                      <span className={`min-w-0 flex-1 truncate ${row.active ? 'font-semibold text-fg' : 'font-medium text-fg-muted'}`}>
                        {titleOf(branch)}
                      </span>
                      {here && <span className="rounded-full bg-accent px-1.5 py-px text-xs font-semibold text-accent-fg">Here</span>}
                    </span>
                    {(branch.name || !branch.parent) && (
                      <span className="mt-0.5 block truncate text-sm text-fg-muted">{firstLine(branch)}</span>
                    )}
                    <span className="mt-0.5 block text-xs text-fg-muted">
                      {countMessages(branch.nodes.length)} · {formatRelativeTime(branch.lastUsed)}
                    </span>
                  </button>
                  {branch.parent && splitId && (
                    <button
                      type="button"
                      aria-disabled={busy}
                      onClick={() => !busy && onShowSplit(splitId)}
                      className="mx-1.5 mb-1.5 rounded px-1 py-0.5 text-xs text-fg-muted underline decoration-fg-subtle/60 underline-offset-2 hover:text-fg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent aria-disabled:cursor-wait aria-disabled:opacity-60"
                    >
                      Branched at message {branch.splitNumber}{' '}
                      <span className="sr-only">of {titleOf(branch.parent)}</span>
                    </button>
                  )}
                </div>
              </li>
            );
          })}
        </ol>
      ) : (
        <p className="px-4 py-4 text-sm text-fg-muted">No branches yet. Use Branch on a message to start one.</p>
      )}
    </ChatSidePanel>
  );
});
