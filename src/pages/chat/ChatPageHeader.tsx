import React from 'react';
import { ArrowLeft, User } from 'lucide-react';

interface ChatPageHeaderProps {
  title: string;
  subtitle?: string;
  thumbnail?: string;
  backLabel: string;
  onBack: () => void;
  children?: React.ReactNode;
}

export function ChatPageHeader({
  title,
  subtitle,
  thumbnail,
  backLabel,
  onBack,
  children,
}: ChatPageHeaderProps): React.ReactElement {
  return (
    <header className="shrink-0 w-full backdrop-blur-xl bg-surface/80 border-b border-border">
      <div className="max-w-4xl mx-auto px-4 sm:px-6 h-16 flex items-center gap-3">
        <button
          onClick={onBack}
          className="p-2 rounded-lg transition-all duration-200 active:scale-95 text-fg-muted hover:text-accent hover:bg-accent-soft"
          title={backLabel}
          aria-label={backLabel}
        >
          <ArrowLeft className="w-4 h-4" />
        </button>
        <div className="w-9 h-9 rounded-full overflow-hidden bg-muted shrink-0 flex items-center justify-center">
          {thumbnail ? (
            <img src={thumbnail} alt="" className="w-full h-full object-cover object-top" />
          ) : (
            <User className="w-4 h-4 text-fg-muted" />
          )}
        </div>
        <div className="min-w-0 flex-1">
          <h1 className="text-sm font-semibold truncate">{title}</h1>
          {subtitle && <p className="text-xs text-fg-muted truncate">{subtitle}</p>}
        </div>
        {children}
      </div>
    </header>
  );
}
