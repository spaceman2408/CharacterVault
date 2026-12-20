import React, { useEffect, useId, useMemo, useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import { ChevronDown, ChevronRight, CornerUpLeft } from 'lucide-react';
import type { VaultChat, VaultChatNode } from '../../db/characterTypes';
import {
  activeText,
  applyChatMacros,
  branchOutline,
  messageContext,
  resolveActivePath,
  subtreeIds,
  type BranchRun,
  type ChatTree,
  type MacroNames,
} from '../../services/chat';
import { formatRelativeTime } from '../../components/vault/utils';
import { ChatSidePanel } from './ChatSidePanel';

const maxIndent = 3;

interface ChatBranchesPanelProps {
  tree: ChatTree;
  path: readonly VaultChatNode[];
  chat: VaultChat | null;
  names: MacroNames;
  /** The message whose replies to scroll to; null for the opening, undefined for none. */
  focusParentId?: string | null;
  busy: boolean;
  onJump: (nodeId: string) => void;
  onBack: () => void;
  onClose: () => void;
}

function snippet(node: VaultChatNode | undefined, names: MacroNames): string {
  if (!node) return '';
  return applyChatMacros(activeText(node), messageContext(node, names)).replace(/[*_]+/g, '').replace(/\s+/g, ' ').trim();
}

function scrollWithinList(list: HTMLElement | null, target: HTMLElement | null, align: 'center' | 'start') {
  if (!list || !target) return;
  const viewport = list.getBoundingClientRect();
  const rect = target.getBoundingClientRect();
  if (align === 'center' && rect.top >= viewport.top && rect.bottom <= viewport.bottom) return;
  const inset = align === 'center' ? Math.max(0, (viewport.height - rect.height) / 2) : 0;
  list.scrollTop += rect.top - viewport.top - inset;
}

export function ChatBranchesPanel({
  tree,
  path,
  chat,
  names,
  focusParentId,
  busy,
  onJump,
  onBack,
  onClose,
}: ChatBranchesPanelProps): React.ReactElement {
  const outline = useMemo(() => branchOutline(tree), [tree]);
  const onPath = useMemo(() => new Set(path.map((n) => n.id)), [path]);
  const currentId = path.at(-1)?.id;
  const prefix = useId();
  const breadcrumb = useRef<HTMLOListElement>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const [collapsed, setCollapsed] = useState(() => new Set<string>());
  const [lastTarget, setLastTarget] = useState({ focusParentId, currentId });
  if (lastTarget.focusParentId !== focusParentId || lastTarget.currentId !== currentId) {
    setLastTarget({ focusParentId, currentId });
    const target = lastTarget.focusParentId !== focusParentId ? focusParentId : currentId;
    if (target && collapsed.size) {
      const next = new Set(collapsed);
      for (const node of resolveActivePath(tree, target)) next.delete(node.id);
      setCollapsed(next);
    }
  }
  const numbers = useMemo(() => {
    const result = new Map<string, number>();
    const visit = (run: BranchRun) => {
      result.set(run.startId, result.size + 1);
      run.children.forEach(visit);
    };
    outline.forEach(visit);
    return result;
  }, [outline]);
  const trail = path.filter(node => numbers.has(node.id));
  const currentRun = trail.at(-1)?.id;
  const hasBranches = outline.length > 1 || outline.some((run) => run.children.length > 0);
  const previous = chat?.previousLeafId;
  const canGoBack = !!previous && previous !== currentId && tree.byId.has(previous);

  useEffect(() => {
    const list = breadcrumb.current;
    if (list) list.scrollLeft = list.scrollWidth;
  }, [currentRun]);

  const reveal = (id: string) => {
    const ancestors = resolveActivePath(tree, id).slice(0, -1);
    flushSync(() => setCollapsed(previous => {
      const next = new Set(previous);
      for (const node of ancestors) next.delete(node.id);
      return next;
    }));
    const card = document.getElementById(`${prefix}-card-${id}`);
    card?.focus({ preventScroll: true });
    scrollWithinList(listRef.current, card, 'center');
  };

  useEffect(() => {
    if (focusParentId === undefined) return;
    const split = document.getElementById(`${prefix}-split-${focusParentId ?? 'start'}`);
    scrollWithinList(listRef.current, split, 'start');
  }, [focusParentId, prefix]);

  const lastActive = (run: BranchRun): string | undefined => {
    let latest: string | undefined;
    for (const id of subtreeIds(tree, run.startId)) {
      const at = chat?.leafVisits?.[id] ?? tree.byId.get(id)?.createdAt;
      if (at && (!latest || at > latest)) latest = at;
    }
    return latest;
  };

  const nameOf = (node: VaultChatNode | undefined) => (node?.role === 'user' ? messageContext(node, names).user : names.char);

  const renderRuns = (runs: BranchRun[], depth: number, parent?: BranchRun): React.ReactNode => (
    <div
      id={`${prefix}-split-${parent?.endId ?? 'start'}`}
      className={depth > 0 && depth <= maxIndent ? 'ml-3 border-l-2 border-accent/50 pl-2 space-y-3' : 'space-y-2'}
    >
      {runs.map((run) => {
        const start = tree.byId.get(run.startId);
        const end = tree.byId.get(run.endId);
        const isEnding = run.children.length === 0;
        const active = onPath.has(run.startId);
        const here = run.startId === currentRun;
        const number = numbers.get(run.startId);
        const folded = collapsed.has(run.endId);
        const when = lastActive(run);
        return (
          <div key={run.startId} className="space-y-2">
            {parent && depth > maxIndent && (
              <button
                type="button"
                onClick={() => reveal(parent.startId)}
                className="inline-flex items-center gap-1 rounded text-sm text-fg underline focus-visible:ring-2 focus-visible:ring-accent"
              >
                <CornerUpLeft aria-hidden="true" className="size-4" />
                Parent #{numbers.get(parent.startId)}
              </button>
            )}
            <button
              id={`${prefix}-card-${run.startId}`}
              type="button"
              aria-disabled={busy}
              onClick={() => !busy && onJump(isEnding ? run.endId : run.startId)}
              aria-current={here ? 'true' : undefined}
              className={`w-full rounded-xl border px-3 py-2.5 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent aria-disabled:cursor-wait aria-disabled:opacity-60 ${
                active ? 'border-accent/60 bg-accent-soft' : 'border-border bg-bg hover:bg-hover'
              }`}
            >
              <div className="flex items-center gap-2 text-sm text-fg">
                <span className="shrink-0"><span className="sr-only">Branch </span>#{number}</span>
                <span className="max-w-1/3 truncate font-semibold text-fg">{nameOf(start)}</span>
                <span className="flex-1 truncate">
                  {run.length} {run.length === 1 ? 'message' : 'messages'}
                  {when ? ` · ${formatRelativeTime(when)}` : ''}
                </span>
                {here && <span className="rounded-full bg-accent px-1.5 py-px text-xs font-semibold text-accent-fg">Here</span>}
              </div>
              <p className="mt-1 line-clamp-3 text-sm leading-relaxed text-fg">{snippet(start, names)}</p>
              {run.length > 1 && (
                <p className="mt-1 line-clamp-2 text-sm text-fg">
                  … {nameOf(end)}: {snippet(end, names)}
                </p>
              )}
              <span className="mt-2 block text-sm font-medium text-fg underline">View messages →</span>
            </button>
            {!isEnding && (
              <button
                type="button"
                aria-expanded={!folded}
                aria-controls={folded ? undefined : `${prefix}-split-${run.endId}`}
                onClick={() => setCollapsed(previous => {
                  const next = new Set(previous);
                  if (folded) next.delete(run.endId);
                  else next.add(run.endId);
                  return next;
                })}
                className="flex items-center gap-1 rounded py-1 text-sm font-medium text-fg hover:underline focus-visible:ring-2 focus-visible:ring-accent"
              >
                {folded ? <ChevronRight aria-hidden="true" className="size-4" /> : <ChevronDown aria-hidden="true" className="size-4" />}
                <span>
                  {folded ? 'Show' : 'Hide'} {run.children.length} replies{' '}
                  <span className="sr-only">to branch #{number}</span>
                </span>
                {folded && active && !here && <span>· Current path</span>}
              </button>
            )}
            {!folded && !isEnding && renderRuns(run.children, depth + 1, run)}
          </div>
        );
      })}
    </div>
  );

  return (
    <ChatSidePanel title="Branches" onClose={onClose}>
      {hasBranches && trail.length > 0 && (
        <nav aria-label="Current path" className="flex min-w-0 shrink-0 items-center gap-2 border-b border-border px-4 py-2 text-sm text-fg">
          <span className="shrink-0 font-medium">Current path</span>
          <ol ref={breadcrumb} className="flex items-center overflow-x-auto p-1">
            {trail.map((node, index) => (
              <li key={node.id} className="flex shrink-0 items-center">
                {index > 0 && <ChevronRight aria-hidden="true" className="size-4" />}
                <button
                  type="button"
                  aria-current={node.id === currentRun ? 'location' : undefined}
                  aria-label={`Locate branch #${numbers.get(node.id)}: ${snippet(node, names).slice(0, 60)}`}
                  title={snippet(node, names).slice(0, 60)}
                  onClick={() => reveal(node.id)}
                  className="rounded px-1.5 py-1 underline focus-visible:ring-2 focus-visible:ring-accent aria-[current=location]:bg-accent aria-[current=location]:text-accent-fg"
                >
                  #{numbers.get(node.id)}
                </button>
              </li>
            ))}
          </ol>
        </nav>
      )}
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
      <div ref={listRef} className="relative flex-1 overflow-y-auto px-4 py-4">
        <p className="mb-4 text-sm leading-relaxed text-fg">Branches are alternate conversation paths. Indented cards continue from their parent; earlier messages are shared. Select a card to view its messages. Highlighted cards form your current path; Here marks your position. Use a path number or Parent link to locate a card.</p>
        {hasBranches ? (
          renderRuns(outline, 0)
        ) : (
          <p className="text-sm text-fg-muted">No branches yet. Use Branch on a message to start one.</p>
        )}
      </div>
    </ChatSidePanel>
  );
}
