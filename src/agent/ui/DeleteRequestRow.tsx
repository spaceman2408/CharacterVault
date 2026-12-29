import { useLiveQuery } from 'dexie-react-hooks';
import { Trash2 } from 'lucide-react';
import { vaultItemExists } from '../hosts/vault/source';
import type { VaultItemTarget } from './types';

/** Shows whether the item is still there, whoever deleted it. */
export function DeleteRequestRow({ text, target, onDelete }: {
  text: string;
  target: VaultItemTarget;
  onDelete?: (target: VaultItemTarget) => void;
}) {
  const { itemType, id } = target;
  const exists = useLiveQuery(() => vaultItemExists(itemType, id), [itemType, id]);
  return (
    <li className={`flex items-center gap-1.5 rounded-md border px-2 py-1 text-xs leading-5 ${
      exists ? 'border-danger/40 text-fg' : 'border-border text-fg-muted'
    }`}>
      <Trash2 className="h-3 w-3 shrink-0" aria-hidden />
      <span className="min-w-0 flex-1 break-words">{exists === false ? text.replace(/^Asked to delete/, 'Deleted') : text}</span>
      {exists && onDelete && (
        <button
          type="button"
          onClick={() => onDelete(target)}
          aria-label={`Delete ${text.replace(/^Asked to delete /, '')}`}
          className="shrink-0 rounded-md bg-danger px-2 font-medium text-danger-fg hover:opacity-90"
        >
          Delete
        </button>
      )}
    </li>
  );
}
