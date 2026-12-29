import { Upload, User } from 'lucide-react';

export function ImportCard({ onImport }: { onImport: () => void }) {
  return (
    <button type="button" onClick={onImport}
      className="group flex flex-col overflow-hidden rounded-2xl border border-dashed border-border-strong bg-surface text-left shadow-xs transition-all duration-300 hover:border-accent hover:shadow-xl focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent">
      <span className="flex aspect-3/4 w-full items-center justify-center bg-muted text-fg-subtle">
        <User className="size-16 opacity-60 transition-transform duration-500 ease-out group-hover:scale-105 sm:size-20" />
      </span>
      <span className="flex w-full flex-1 flex-col gap-0.5 p-2.5 sm:gap-2.5 sm:p-4">
        <span className="text-sm font-semibold leading-snug text-fg sm:text-[15px]">Your first character</span>
        <span className="text-[11px] leading-snug text-fg-muted sm:text-xs sm:leading-relaxed">
          <span className="sm:hidden">Import a card</span>
          <span className="hidden sm:inline">Import a PNG or JSON card, or create a new one above.</span>
        </span>
        <span className="mt-auto hidden items-center gap-1.5 self-start rounded-full border border-border-strong px-3 py-1.5 text-xs font-semibold text-fg group-hover:border-accent group-hover:text-accent sm:inline-flex">
          Import card<Upload className="size-3.5" />
        </span>
      </span>
    </button>
  );
}
