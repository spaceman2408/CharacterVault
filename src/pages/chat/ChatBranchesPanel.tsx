import React, { useEffect, useMemo, useRef } from 'react';
import { CornerUpLeft } from 'lucide-react';
import type { VaultChat, VaultChatNode } from '../../db/characterTypes';
import {
  activeText,
  applyChatMacros,
  branchOutline,
  subtreeIds,
  type BranchRun,
  type ChatTree,
  type MacroNames,
} from '../../services/chat';
import { formatRelativeTime } from '../../components/vault/utils';
import { ChatSidePanel } from './ChatSidePanel';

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
  return applyChatMacros(activeText(node), names).replace(/[*_]+/g, '').replace(/\s+/g, ' ').trim();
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
  const listRef = useRef<HTMLDivElement>(null);
  const hasBranches = outline.length > 1 || outline.some((run) => run.children.length > 0);
  const previous = chat?.previousLeafId;
  const canGoBack = !!previous && previous !== currentId && tree.byId.has(previous);

  useEffect(() => {
    if (focusParentId === undefined) return;
    const key = focusParentId ?? 'start';
    listRef.current
      ?.querySelector<HTMLElement>(`[data-split="${CSS.escape(key)}"]`)
      ?.scrollIntoView({ block: 'start' });
  }, [focusParentId]);

  const lastActive = (run: BranchRun): string | undefined => {
    let latest: string | undefined;
    for (const id of subtreeIds(tree, run.startId)) {
      const at = chat?.leafVisits?.[id] ?? tree.byId.get(id)?.createdAt;
      if (at && (!latest || at > latest)) latest = at;
    }
    return latest;
  };

  const nameOf = (node: VaultChatNode | undefined) => (node?.role === 'user' ? names.user : names.char);

  const renderRuns = (runs: BranchRun[], splitKey: string, depth: number): React.ReactNode => (
    <div data-split={splitKey} className={depth > 0 ? 'ml-3 border-l border-border pl-3 space-y-2' : 'space-y-2'}>
      {runs.map((run) => {
        const start = tree.byId.get(run.startId);
        const end = tree.byId.get(run.endId);
        const isEnding = run.children.length === 0;
        const active = onPath.has(run.startId);
        const here = !!currentId && (run.endId === currentId || (active && !run.children.some((c) => onPath.has(c.startId))));
        const when = lastActive(run);
        return (
          <div key={run.startId} className="space-y-2">
            <button
              type="button"
              disabled={busy}
              onClick={() => onJump(isEnding ? run.endId : run.startId)}
              aria-current={here ? 'true' : undefined}
              className={`w-full rounded-xl border px-3 py-2.5 text-left transition-colors disabled:cursor-wait disabled:opacity-60 ${
                active ? 'border-accent/60 bg-accent-soft' : 'border-border bg-bg hover:bg-hover'
              }`}
            >
              <div className="flex items-center gap-2 text-[11px] text-fg-muted">
                <span className="font-semibold text-fg">{nameOf(start)}</span>
                <span className="flex-1 truncate">
                  {run.length} {run.length === 1 ? 'message' : 'messages'}
                  {when ? ` · ${formatRelativeTime(when)}` : ''}
                </span>
                {here && <span className="rounded-full bg-accent px-1.5 py-px text-[10px] font-semibold text-accent-fg">Here</span>}
              </div>
              <p className="mt-1 line-clamp-2 text-xs leading-relaxed text-fg">{snippet(start, names)}</p>
              {run.length > 1 && (
                <p className="mt-1 line-clamp-1 text-xs text-fg-muted">
                  … {nameOf(end)}: {snippet(end, names)}
                </p>
              )}
            </button>
            {run.children.length > 0 && renderRuns(run.children, run.endId, depth + 1)}
          </div>
        );
      })}
    </div>
  );

  return (
    <ChatSidePanel title="Branches" onClose={onClose}>
      {canGoBack && (
        <div className="border-b border-border px-4 py-2">
          <button
            type="button"
            onClick={onBack}
            disabled={busy}
            className="inline-flex items-center gap-1.5 text-sm font-medium text-accent hover:underline disabled:opacity-60"
          >
            <CornerUpLeft className="w-4 h-4" />
            Back to previous branch
          </button>
        </div>
      )}
      <div ref={listRef} className="flex-1 overflow-y-auto px-4 py-4">
        {hasBranches ? (
          renderRuns(outline, 'start', 0)
        ) : (
          <p className="text-sm text-fg-muted">No branches yet. Use Branch on a message to start one.</p>
        )}
      </div>
    </ChatSidePanel>
  );
}
