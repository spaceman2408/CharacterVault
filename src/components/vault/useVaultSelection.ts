import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { CharacterListItem } from '../../db';

export function useVaultSelection(orderedItems: CharacterListItem[], allItems: CharacterListItem[]) {
  const [isSelecting, setIsSelecting] = useState(false);
  const [rawSelectedIds, setSelectedIds] = useState<Set<string>>(() => new Set());
  const anchorIdRef = useRef<string | null>(null);

  const selectedIds = useMemo(() => {
    const existing = new Set(allItems.map((item) => item.id));
    const pruned = new Set([...rawSelectedIds].filter((id) => existing.has(id)));
    return pruned.size === rawSelectedIds.size ? rawSelectedIds : pruned;
  }, [allItems, rawSelectedIds]);

  const start = useCallback(() => setIsSelecting(true), []);

  const exit = useCallback(() => {
    setIsSelecting(false);
    setSelectedIds(new Set());
    anchorIdRef.current = null;
  }, []);

  const toggle = useCallback(
    (id: string, extendRange = false) => {
      setSelectedIds((prev) => {
        const next = new Set(prev);
        const anchor = anchorIdRef.current;
        if (extendRange && anchor && anchor !== id) {
          const ids = orderedItems.map((item) => item.id);
          const from = ids.indexOf(anchor);
          const to = ids.indexOf(id);
          if (from !== -1 && to !== -1) {
            const [lo, hi] = from < to ? [from, to] : [to, from];
            for (const rangeId of ids.slice(lo, hi + 1)) next.add(rangeId);
            return next;
          }
        }
        if (next.has(id)) next.delete(id);
        else next.add(id);
        return next;
      });
      anchorIdRef.current = id;
    },
    [orderedItems],
  );

  const selectAll = useCallback(() => {
    setSelectedIds(new Set(orderedItems.map((item) => item.id)));
  }, [orderedItems]);

  const clear = useCallback(() => {
    setSelectedIds(new Set());
    anchorIdRef.current = null;
  }, []);

  useEffect(() => {
    if (!isSelecting) return;
    const handleKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') exit();
    };
    document.addEventListener('keydown', handleKey);
    return () => document.removeEventListener('keydown', handleKey);
  }, [isSelecting, exit]);

  const selectedItems = useMemo(
    () => allItems.filter((item) => selectedIds.has(item.id)),
    [allItems, selectedIds],
  );

  const allVisibleSelected =
    orderedItems.length > 0 && orderedItems.every((item) => selectedIds.has(item.id));

  return {
    isSelecting,
    selectedIds,
    selectedItems,
    allVisibleSelected,
    start,
    exit,
    toggle,
    selectAll,
    clear,
  };
}
