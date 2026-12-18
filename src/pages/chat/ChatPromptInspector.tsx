import React, { useEffect, useState } from 'react';
import { ChevronRight, X } from 'lucide-react';
import {
  CHAT_BLOCK_LABELS,
  type AssembledChatPrompt,
  type ChatGenerationMode,
  type ChatPromptSection,
} from '../../services/chat';
import type { SentPrompt } from './useChatSession';

const SECTION_LABELS: Record<ChatPromptSection, string> = {
  ...CHAT_BLOCK_LABELS,
  worldInfoExamples: 'World info (examples)',
  worldInfoDepth: 'World info (at depth)',
  nudge: 'Continue / impersonate prompt',
};

const MODE_LABELS: Record<ChatGenerationMode, string> = {
  reply: 'Reply',
  swipe: 'Swipe',
  continue: 'Continue',
  impersonate: 'Impersonate',
};

const number = new Intl.NumberFormat();

function usageTone(used: number, budget: number): string {
  const share = budget > 0 ? used / budget : 1;
  if (share >= 1) return 'bg-danger';
  if (share >= 0.85) return 'bg-warning';
  return 'bg-accent';
}

function sectionTotals(prompt: AssembledChatPrompt): { section: ChatPromptSection; tokens: number; count: number }[] {
  const totals = new Map<ChatPromptSection, { tokens: number; count: number }>();
  for (const part of prompt.parts) {
    const current = totals.get(part.section) ?? { tokens: 0, count: 0 };
    totals.set(part.section, { tokens: current.tokens + part.tokens, count: current.count + 1 });
  }
  return [...totals].map(([section, value]) => ({ section, ...value }));
}

function Heading({ children }: { children: React.ReactNode }): React.ReactElement {
  return <h3 className="text-xs font-semibold uppercase tracking-wide text-fg-subtle mb-2">{children}</h3>;
}

function PromptView({ prompt }: { prompt: AssembledChatPrompt }): React.ReactElement {
  const sections = sectionTotals(prompt);
  const wi = prompt.worldInfo;
  const share = Math.min(100, (prompt.tokens / Math.max(1, prompt.inputBudget)) * 100);

  return (
    <div className="space-y-6">
      <section>
        <div className="flex items-baseline justify-between text-sm">
          <span className="font-medium text-fg">~{number.format(prompt.tokens)} tokens</span>
          <span className="text-fg-muted">of {number.format(prompt.inputBudget)}</span>
        </div>
        <div className="mt-2 h-1.5 rounded-full bg-muted overflow-hidden">
          <div className={`h-full ${usageTone(prompt.tokens, prompt.inputBudget)}`} style={{ width: `${share}%` }} />
        </div>
        <p className="mt-2 text-xs text-fg-subtle">
          Context {number.format(prompt.contextLength)} − reply {number.format(prompt.maxTokens)} − safety margin.
          Estimated.
        </p>
      </section>

      <section>
        <Heading>Sections</Heading>
        <table className="w-full text-sm">
          <tbody>
            {sections.map(({ section, tokens, count }) => (
              <tr key={section} className="border-b border-border last:border-0">
                <td className="py-1.5 text-fg">
                  {SECTION_LABELS[section]}
                  {section === 'history' && (
                    <span className="text-fg-subtle">
                      {' '}
                      · {prompt.history.included} of {prompt.history.total} messages
                    </span>
                  )}
                  {section === 'examples' && (
                    <span className="text-fg-subtle">
                      {' '}
                      · {prompt.examples.included} of {prompt.examples.total}
                    </span>
                  )}
                  {section !== 'history' && section !== 'examples' && count > 1 && (
                    <span className="text-fg-subtle"> · {count}</span>
                  )}
                </td>
                <td className="py-1.5 text-right tabular-nums text-fg-muted">{number.format(tokens)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>

      {wi && (
        <section>
          <Heading>
            World info · {wi.scan.activated.length} active · ~{number.format(wi.scan.tokens)} of{' '}
            {number.format(wi.scan.budget)}
          </Heading>
          {wi.scan.activated.length === 0 && <p className="text-sm text-fg-muted">None active.</p>}
          <ul className="space-y-1 text-sm">
            {wi.scan.activated.map((activation) => (
              <li key={activation.entry.key} className="flex gap-2">
                <span className="flex-1 min-w-0 truncate text-fg" title={activation.entry.label}>
                  {activation.entry.label}
                </span>
                <span className="shrink-0 text-fg-muted">{activation.reason}</span>
                <span className="shrink-0 w-12 text-right tabular-nums text-fg-subtle">
                  {number.format(activation.tokens)}
                </span>
              </li>
            ))}
          </ul>
          {wi.scan.skipped.length > 0 && (
            <>
              <h4 className="mt-3 mb-1 text-xs font-medium text-fg-subtle">Skipped</h4>
              <ul className="space-y-1 text-sm">
                {wi.scan.skipped.map((skip) => (
                  <li key={skip.entry.key} className="flex gap-2 text-fg-muted">
                    <span className="flex-1 min-w-0 truncate" title={skip.entry.label}>
                      {skip.entry.label}
                    </span>
                    <span className="shrink-0">{skip.reason}</span>
                  </li>
                ))}
              </ul>
            </>
          )}
        </section>
      )}

      <section>
        <Heading>Messages · {prompt.parts.length}</Heading>
        <ol className="space-y-1.5">
          {prompt.parts.map((part, index) => (
            <li key={index}>
              <details className="group rounded-lg border border-border bg-bg">
                <summary className="flex cursor-pointer list-none items-center gap-2 px-3 py-2 text-sm">
                  <ChevronRight className="w-3.5 h-3.5 shrink-0 text-fg-subtle transition-transform group-open:rotate-90" />
                  <span className="shrink-0 rounded bg-muted px-1.5 py-0.5 text-[11px] font-medium text-fg-muted">
                    {part.message.role}
                  </span>
                  <span className="flex-1 min-w-0 truncate text-fg-muted">{SECTION_LABELS[part.section]}</span>
                  <span className="shrink-0 tabular-nums text-xs text-fg-subtle">{number.format(part.tokens)}</span>
                </summary>
                <pre className="max-h-80 overflow-y-auto whitespace-pre-wrap break-words border-t border-border px-3 py-2 font-sans text-sm text-fg">
                  {part.message.content}
                </pre>
              </details>
            </li>
          ))}
        </ol>
      </section>
    </div>
  );
}

interface ChatPromptInspectorProps {
  preview: AssembledChatPrompt | null;
  lastSent: SentPrompt | null;
  onClose: () => void;
}

export function ChatPromptInspector({ preview, lastSent, onClose }: ChatPromptInspectorProps): React.ReactElement {
  const [view, setView] = useState<'next' | 'last'>('next');
  const showing = view === 'last' && lastSent ? lastSent : preview;

  useEffect(() => {
    const handleKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !event.defaultPrevented) onClose();
    };
    document.addEventListener('keydown', handleKey);
    return () => document.removeEventListener('keydown', handleKey);
  }, [onClose]);

  const tabClass = (active: boolean) =>
    `flex-1 rounded-md px-3 py-1.5 text-sm font-medium transition-colors disabled:opacity-40 ${
      active ? 'bg-surface text-fg shadow-sm' : 'text-fg-muted hover:text-fg'
    }`;

  return (
    <aside
      className="fixed inset-0 z-40 flex flex-col bg-surface lg:static lg:z-auto lg:w-[28rem] lg:shrink-0 lg:border-l lg:border-border"
      aria-label="Prompt inspector"
    >
      <div className="flex items-center gap-2 border-b border-border px-4 py-3">
        <h2 className="flex-1 text-sm font-semibold text-fg">Prompt</h2>
        <button
          onClick={onClose}
          className="p-1.5 rounded-lg text-fg-muted hover:text-fg hover:bg-hover transition-colors"
          aria-label="Close prompt inspector"
        >
          <X className="w-4 h-4" />
        </button>
      </div>
      <div className="px-4 pt-3">
        <div className="flex gap-1 rounded-lg bg-muted p-1">
          <button className={tabClass(view === 'next' || !lastSent)} onClick={() => setView('next')}>
            Next reply
          </button>
          <button className={tabClass(view === 'last' && !!lastSent)} onClick={() => setView('last')} disabled={!lastSent}>
            Last sent{lastSent ? ` · ${MODE_LABELS[lastSent.mode]}` : ''}
          </button>
        </div>
      </div>
      <div className="flex-1 overflow-y-auto px-4 py-4">
        {showing ? <PromptView prompt={showing} /> : <p className="text-sm text-fg-muted">Nothing to show yet.</p>}
      </div>
    </aside>
  );
}

interface ChatTokenMeterProps {
  prompt: AssembledChatPrompt | null;
  active: boolean;
  onClick: () => void;
}

export function ChatTokenMeter({ prompt, active, onClick }: ChatTokenMeterProps): React.ReactElement | null {
  if (!prompt) return null;
  const share = Math.min(100, (prompt.tokens / Math.max(1, prompt.inputBudget)) * 100);
  const trimmed = prompt.history.included < prompt.history.total;
  return (
    <button
      onClick={onClick}
      aria-pressed={active}
      title={trimmed ? `${prompt.history.total - prompt.history.included} older messages left out` : 'Prompt inspector'}
      className={`flex items-center gap-2 rounded-lg px-2 py-1 text-xs tabular-nums transition-colors ${
        active ? 'bg-accent-soft text-accent' : 'text-fg-subtle hover:text-fg-muted hover:bg-hover'
      }`}
    >
      <span className="h-1 w-16 rounded-full bg-muted overflow-hidden">
        <span className={`block h-full ${usageTone(prompt.tokens, prompt.inputBudget)}`} style={{ width: `${share}%` }} />
      </span>
      ~{number.format(prompt.tokens)} / {number.format(prompt.inputBudget)}
      {trimmed && <span className="text-warning">· trimmed</span>}
    </button>
  );
}
