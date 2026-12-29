import React, { memo, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { CornerUpLeft, LocateFixed, Maximize, Minus, PanelRight, Plus, X } from 'lucide-react';
import { PortalTarget } from '../../components/ui/PortalTarget';
import type { VaultChat, VaultChatNode } from '../../db/characterTypes';
import { countMessages, type ChatBranch, type ChatTree, type MacroNames } from '../../services/chat';
import { branchLayout, branchLine, type BoxSize, type BranchLayout } from './branchLayout';
import { centerOn, fitAll, keepOnScreen, showArea, zoomAt, type Area, type CanvasView, type Size } from './canvasView';
import { ChatBranchCard, type ChatBranchActions } from './ChatBranchCard';
import { ChatDeletedBar } from './ChatDeletedBar';
import { useChatBranches } from './useChatBranches';

const BOX: BoxSize = { width: 248, height: 116, gapX: 24, gapY: 48 };
/** How far a press has to move before it drags the canvas instead of clicking. */
const DRAG_START = 6;
const ZOOM_STEP = 1.25;
/** Kept clear at the bottom for the buttons there. */
const CONTROLS = 56;

const clear = (screen: Size): Size => ({ ...screen, height: Math.max(1, screen.height - CONTROLS) });

interface ChatBranchCanvasProps extends ChatBranchActions {
  tree: ChatTree;
  path: readonly VaultChatNode[];
  chat: VaultChat | null;
  names: MacroNames;
  /** The message whose branches to open at; null for the opening, undefined for the current branch. */
  focusParentId?: string | null;
  busy: boolean;
  /** Messages the last delete removed, while it can be undone. */
  deletedCount: number;
  onUndo: () => void;
  onDismissDeleted: () => void;
  onBack: () => void;
  onShowPanel: () => void;
  onClose: () => void;
}

const headerButton = 'rounded-lg p-2 text-fg-muted transition-colors hover:bg-hover hover:text-fg';
const mapButton = 'flex h-10 items-center justify-center gap-1.5 px-3 text-sm font-medium text-fg-muted transition-colors hover:bg-hover hover:text-fg';

function areaOf(ids: readonly string[], layout: BranchLayout, size: BoxSize): Area | null {
  const boxes = ids.flatMap((id) => layout.byId.get(id) ?? []);
  if (boxes.length === 0) return null;
  const x = Math.min(...boxes.map((box) => box.x));
  const y = Math.min(...boxes.map((box) => box.y));
  return {
    x,
    y,
    width: Math.max(...boxes.map((box) => box.x)) - x + size.width,
    height: Math.max(...boxes.map((box) => box.y)) - y + size.height,
  };
}

/** Memoized: typing and streaming re-render the page. Keep its props stable. */
export const ChatBranchCanvas = memo(function ChatBranchCanvas({
  tree,
  path,
  chat,
  names,
  focusParentId,
  busy,
  deletedCount,
  onUndo,
  onDismissDeleted,
  onBack,
  onShowPanel,
  onClose,
  ...actions
}: ChatBranchCanvasProps): React.ReactElement {
  const { list, current, canGoBack, starting } = useChatBranches(tree, path, chat);
  const [size] = useState<BoxSize>(() => {
    // Boxes grow with the browser's text size, or larger text wouldn't fit.
    const unit = (parseFloat(getComputedStyle(document.documentElement).fontSize) || 16) / 16;
    return { width: BOX.width * unit, height: BOX.height * unit, gapX: BOX.gapX * unit, gapY: BOX.gapY * unit };
  });
  const layout = useMemo(() => branchLayout(list, size), [list, size]);
  const active = useMemo(() => {
    const result = new Set<ChatBranch>();
    for (let branch = current; branch; branch = branch.parent ?? undefined) result.add(branch);
    return result;
  }, [current]);
  const dialogRef = useRef<HTMLDialogElement>(null);
  const [portal, setPortal] = useState<HTMLElement | null>(null);
  const screenRef = useRef<HTMLDivElement>(null);
  const worldRef = useRef<HTMLDivElement>(null);
  /** Kept out of state: moving the canvas must not draw every box again. */
  const viewRef = useRef<CanvasView | null>(null);
  const layoutRef = useRef(layout);
  const currentRef = useRef(current?.id);
  const hasBranches = list.length > 1;

  const move = useCallback((change: (view: CanvasView, screen: Size) => CanvasView) => {
    const screen = screenRef.current;
    const world = worldRef.current;
    if (!screen || !world) return;
    const room = { width: screen.clientWidth, height: screen.clientHeight };
    const view = keepOnScreen(change(viewRef.current ?? { x: 0, y: 0, scale: 1 }, room), room, layoutRef.current);
    viewRef.current = view;
    world.style.transform = `translate(${view.x}px, ${view.y}px) scale(${view.scale})`;
  }, []);

  useLayoutEffect(() => {
    const dialog = dialogRef.current;
    dialog?.showModal();
    return () => dialog?.close();
  }, []);

  const goHere = () => {
    const area = current && areaOf([current.id], layout, size);
    if (area) move((_, screen) => centerOn(area, clear(screen), 1));
  };

  useLayoutEffect(() => {
    const before = layoutRef.current;
    layoutRef.current = layout;
    const moved = currentRef.current !== current?.id;
    currentRef.current = current?.id;
    if (viewRef.current) {
      if (before === layout) return;
      // Boxes shift when a branch comes or goes, so the one nearest the middle holds its place.
      move((view, screen) => {
        const x = (screen.width / 2 - view.x) / view.scale - size.width / 2;
        const y = (screen.height / 2 - view.y) / view.scale - size.height / 2;
        let nearest = { distance: Infinity, dx: 0, dy: 0 };
        for (const box of before.boxes) {
          const now = layout.byId.get(box.branch.id);
          const distance = Math.hypot(box.x - x, box.y - y);
          if (now && distance < nearest.distance) nearest = { distance, dx: box.x - now.x, dy: box.y - now.y };
        }
        const held = { ...view, x: view.x + nearest.dx * view.scale, y: view.y + nearest.dy * view.scale };
        const area = moved && current && areaOf([current.id], layout, size);
        return area ? showArea(held, area, clear(screen)) : held;
      });
      return;
    }
    const split = focusParentId === undefined ? [] : list.filter((branch) => branch.parent && branch.splitId === focusParentId);
    const wanted = split.length > 0 ? split : current ? [current] : list.slice(0, 1);
    move((_, screen) => {
      const all = fitAll(clear(screen), layout);
      if (all.scale === 1) return all;
      const area = areaOf(wanted.map((branch) => branch.id), layout, size);
      if (area && area.width <= screen.width) return centerOn(area, clear(screen), 1);
      return centerOn(areaOf([wanted[0].id], layout, size) ?? { x: 0, y: 0, ...size }, clear(screen), 1);
    });
  }, [layout, list, current, focusParentId, size, move]);

  useEffect(() => {
    const screen = screenRef.current;
    if (!screen) return;
    let room = { width: screen.clientWidth, height: screen.clientHeight };
    const observer = new ResizeObserver(() => {
      const last = room;
      room = { width: screen.clientWidth, height: screen.clientHeight };
      move((view) => ({ ...view, x: view.x + (room.width - last.width) / 2, y: view.y + (room.height - last.height) / 2 }));
    });
    observer.observe(screen);
    return () => observer.disconnect();
  }, [move, hasBranches]);

  // Native listeners: React's would also hear the delete dialog, and its wheel can't stop the page zooming.
  useEffect(() => {
    const screen = screenRef.current;
    if (!screen) return;
    const pointers = new Map<number, { x: number; y: number }>();
    let start = { x: 0, y: 0 };
    let dragging = false;
    const spot = (event: MouseEvent) => {
      const rect = screen.getBoundingClientRect();
      return { x: event.clientX - rect.left, y: event.clientY - rect.top };
    };
    const grip = () => {
      const [a, b = a] = pointers.values();
      return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, spread: Math.hypot(a.x - b.x, a.y - b.y) };
    };
    const onDown = (event: PointerEvent) => {
      if (event.button !== 0 || (event.target as Element).closest('input')) return;
      if (pointers.size === 0) {
        dragging = false;
        start = spot(event);
      }
      pointers.set(event.pointerId, spot(event));
    };
    const onMove = (event: PointerEvent) => {
      if (!pointers.has(event.pointerId)) return;
      const at = spot(event);
      if (!dragging) {
        if (pointers.size < 2 && Math.hypot(at.x - start.x, at.y - start.y) < DRAG_START) return;
        dragging = true;
        for (const id of pointers.keys()) screen.setPointerCapture(id);
      }
      const from = grip();
      pointers.set(event.pointerId, at);
      const to = grip();
      const factor = from.spread > 0 && to.spread > 0 ? to.spread / from.spread : 1;
      move((view, room) => zoomAt({ ...view, x: view.x + to.x - from.x, y: view.y + to.y - from.y }, to.x, to.y, factor, room, layoutRef.current));
    };
    const onEnd = (event: PointerEvent) => {
      pointers.delete(event.pointerId);
    };
    const onClick = (event: MouseEvent) => {
      if (!dragging || event.detail === 0) return;
      dragging = false;
      event.preventDefault();
      event.stopPropagation();
    };
    const onWheel = (event: WheelEvent) => {
      event.preventDefault();
      const pixels = event.deltaY * (event.deltaMode === 1 ? 33 : event.deltaMode === 2 ? 100 : 1);
      // A touchpad pinch arrives as a wheel with ctrl held, in much smaller steps.
      const factor = Math.exp(-Math.max(-150, Math.min(150, pixels)) * (event.ctrlKey ? 0.01 : 0.0015));
      const { x, y } = spot(event);
      move((view, room) => zoomAt(view, x, y, factor, room, layoutRef.current));
    };
    screen.addEventListener('pointerdown', onDown);
    screen.addEventListener('pointermove', onMove);
    screen.addEventListener('pointerup', onEnd);
    screen.addEventListener('pointercancel', onEnd);
    screen.addEventListener('click', onClick, true);
    screen.addEventListener('wheel', onWheel, { passive: false });
    return () => {
      screen.removeEventListener('pointerdown', onDown);
      screen.removeEventListener('pointermove', onMove);
      screen.removeEventListener('pointerup', onEnd);
      screen.removeEventListener('pointercancel', onEnd);
      screen.removeEventListener('click', onClick, true);
      screen.removeEventListener('wheel', onWheel);
    };
  }, [move, hasBranches]);

  const zoomBy = (factor: number) =>
    move((view, screen) => zoomAt(view, screen.width / 2, screen.height / 2, factor, screen, layout));

  const lines = layout.boxes.flatMap((box) => {
    const parent = box.branch.parent && layout.byId.get(box.branch.parent.id);
    return parent ? [{ id: box.branch.id, active: active.has(box.branch), d: branchLine(parent, box, size) }] : [];
  });

  return (
    <dialog
      ref={dialogRef}
      aria-label="Branches"
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
      onClose={(event) => {
        // The browser can close it by itself, as with a second press of Android's Back.
        if (event.target === event.currentTarget && !event.currentTarget.open) onClose();
      }}
      className="m-0 h-dvh max-h-none w-screen max-w-none bg-bg p-0 text-fg"
    >
      <div ref={setPortal} />
      <div className="flex h-full flex-col">
        <header className="flex h-16 shrink-0 items-center gap-1 border-b border-border bg-surface px-4">
          <h2 className="text-sm font-semibold">Branches</h2>
          {canGoBack && (
            <button
              type="button"
              onClick={onBack}
              disabled={busy}
              className="ml-3 inline-flex min-w-0 items-center gap-1.5 text-sm font-medium underline hover:opacity-80 disabled:opacity-60"
            >
              <CornerUpLeft className="size-4 shrink-0" />
              <span className="truncate">Back to previous branch</span>
            </button>
          )}
          <button type="button" onClick={onShowPanel} className={`ml-auto ${headerButton}`} title="Show in side panel" aria-label="Show in side panel">
            <PanelRight className="size-4" />
          </button>
          <button type="button" onClick={onClose} className={`-mr-2 ${headerButton}`} title="Close" aria-label="Close branches">
            <X className="size-4" />
          </button>
        </header>
        <div className="relative min-h-0 flex-1">
          {hasBranches ? (
            <>
              <div
                ref={screenRef}
                onFocus={(event) => {
                  const id = event.target.closest('[data-branch]')?.getAttribute('data-branch');
                  const area = id && event.target.matches(':focus-visible') && areaOf([id], layout, size);
                  if (area) move((view, screen) => showArea(view, area, clear(screen)));
                }}
                className="absolute inset-0 cursor-grab touch-none overflow-clip select-none active:cursor-grabbing"
              >
                <div ref={worldRef} className="absolute top-0 left-0 origin-top-left" style={{ width: layout.width, height: layout.height }}>
                  <svg aria-hidden="true" width={layout.width} height={layout.height} className="pointer-events-none absolute inset-0 overflow-visible">
                    {[false, true].map((lit) =>
                      lines.filter((line) => line.active === lit).map((line) => (
                        <path key={line.id} d={line.d} fill="none" strokeWidth={2} className={lit ? 'stroke-accent' : 'stroke-fg-subtle/60'} />
                      )),
                    )}
                  </svg>
                  <PortalTarget value={portal}>
                    <ol>
                      {layout.boxes.map(({ branch, x, y }) => (
                        <li
                          key={branch.id}
                          data-branch={branch.id}
                          className={`absolute rounded-lg border bg-surface shadow-sm ${active.has(branch) ? 'border-accent' : 'border-border'}`}
                          style={{ left: x, top: y, width: size.width, height: size.height }}
                        >
                          <ChatBranchCard
                            branch={branch}
                            names={names}
                            active={active.has(branch)}
                            here={branch === current}
                            busy={busy}
                            {...actions}
                          />
                        </li>
                      ))}
                    </ol>
                  </PortalTarget>
                </div>
              </div>
              <div className="pointer-events-none absolute inset-x-0 bottom-0 flex flex-col items-center gap-2 p-4 pb-[max(1rem,env(safe-area-inset-bottom))] *:pointer-events-auto">
                {deletedCount > 0 && !busy && (
                  <div className="w-full max-w-md">
                    <ChatDeletedBar label={`Deleted ${countMessages(deletedCount)}`} onUndo={onUndo} onDismiss={onDismissDeleted} />
                  </div>
                )}
                <div className="flex overflow-hidden rounded-xl border border-border bg-surface shadow-lg">
                  <button type="button" onClick={() => zoomBy(1 / ZOOM_STEP)} className={mapButton} title="Zoom out" aria-label="Zoom out">
                    <Minus className="size-4" />
                  </button>
                  <button type="button" onClick={() => zoomBy(ZOOM_STEP)} className={mapButton} title="Zoom in" aria-label="Zoom in">
                    <Plus className="size-4" />
                  </button>
                  <button type="button" onClick={goHere} className={mapButton} title="Go to the current branch">
                    <LocateFixed className="size-4" />
                    Here
                  </button>
                  <button type="button" onClick={() => move((_, screen) => fitAll(clear(screen), layout))} className={mapButton}>
                    <Maximize className="size-4" />
                    Fit all
                  </button>
                </div>
              </div>
            </>
          ) : (
            <p className="px-4 py-4 text-sm text-fg-muted">
              {starting ? 'Your new branch shows up here once it has a message.' : 'No branches yet. Use Branch from here on a message to start one.'}
            </p>
          )}
        </div>
      </div>
    </dialog>
  );
});
