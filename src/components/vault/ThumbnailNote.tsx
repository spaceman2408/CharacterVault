import { useEffect, useRef, useState } from 'react';
import { Info } from 'lucide-react';

const MESSAGE = 'Thumbnails are blurry to save memory. Exports keep full images.';

export function ThumbnailNote(): React.ReactElement {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const handleOutside = (event: MouseEvent | TouchEvent) => {
      if (!ref.current?.contains(event.target as Node)) setOpen(false);
    };
    const handleKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', handleOutside);
    document.addEventListener('touchstart', handleOutside, { passive: true });
    document.addEventListener('keydown', handleKey);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('touchstart', handleOutside);
      document.removeEventListener('keydown', handleKey);
    };
  }, [open]);

  return (
    <div ref={ref} className="relative ml-auto">
      <p className="hidden items-center gap-1.5 text-xs text-fg-subtle md:flex">
        <Info className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
        {MESSAGE}
      </p>
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        aria-expanded={open}
        aria-label="About thumbnails"
        className="rounded-lg p-2 text-fg-subtle transition-colors hover:bg-hover hover:text-fg md:hidden"
      >
        <Info className="h-4 w-4" />
      </button>
      {open && (
        <div
          role="tooltip"
          className="absolute right-0 top-full z-30 mt-1 w-60 rounded-xl border border-border bg-surface px-3 py-2 text-xs text-fg-muted shadow-xl md:hidden"
        >
          {MESSAGE}
        </div>
      )}
    </div>
  );
}
