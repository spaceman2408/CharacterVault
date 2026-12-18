import React from 'react';
import { ArrowLeft } from 'lucide-react';
import { ChatAvatar } from './ChatAvatar';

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
        <ChatAvatar name={title} src={thumbnail} tone="character" className="w-10 h-10 rounded-xl" />
        <div className="min-w-0 flex-1">
          <h1 className="text-sm font-semibold truncate">{title}</h1>
          {subtitle && <p className="text-xs text-fg-muted truncate">{subtitle}</p>}
        </div>
        {children}
      </div>
    </header>
  );
}
