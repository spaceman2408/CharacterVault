import { Download } from 'lucide-react';

export function TavernImportButton({ onClick }: { onClick: () => void }): React.ReactElement {
  return (
    <div className="mb-4 flex justify-end">
      <button
        type="button"
        onClick={onClick}
        className="inline-flex items-center gap-2 rounded-xl bg-accent px-4 py-2.5 text-sm font-medium text-accent-fg shadow-sm hover:opacity-90"
      >
        <Download className="size-4" />
        Import from SillyTavern
      </button>
    </div>
  );
}
