import React, { useState } from 'react';
import { ChevronRight } from 'lucide-react';
import type { StoredChatPromptSummary } from '../../db/characterTypes';
import {
  CHAT_BLOCK_LABELS,
  summarizePrompt,
  type AssembledChatPrompt,
  type ChatGenerationMode,
  type ChatPromptPart,
  type ChatPromptSection,
} from '../../services/chat';
import { ChatSidePanel } from './ChatSidePanel';
import type { SentPrompt } from './useChatSession';

const SECTION_LABELS: Record<ChatPromptSection, string> = {
  ...CHAT_BLOCK_LABELS,
  worldInfoExamples: 'World info (examples)',
  worldInfoDepth: 'World info (at depth)',
  authorsNote: "Author's note",
  characterNote: "Character's note",
  summary: 'Summaries',
  nudge: 'Continue / impersonate prompt',
  guide: 'Guide',
};

const MODE_LABELS: Record<ChatGenerationMode, string> = {
  reply: 'Reply',
  swipe: 'Swipe',
  continue: 'Continue',
  impersonate: 'Impersonate',
};

interface Group {
  label: string;
  dot: string;
  edge: string;
  sections: ChatPromptSection[];
}

const GROUPS: Group[] = [
  { label: 'System & instructions', dot: 'bg-slate-400', edge: 'border-l-slate-400', sections: ['main', 'postHistory', 'nudge', 'guide'] },
  { label: 'Character card', dot: 'bg-rose-500', edge: 'border-l-rose-500', sections: ['description', 'personality', 'scenario', 'characterNote'] },
  { label: 'Example messages', dot: 'bg-orange-400', edge: 'border-l-orange-400', sections: ['examples'] },
  { label: 'Persona', dot: 'bg-fuchsia-500', edge: 'border-l-fuchsia-500', sections: ['persona'] },
  {
    label: 'World info',
    dot: 'bg-amber-400',
    edge: 'border-l-amber-400',
    sections: ['worldInfoBefore', 'worldInfoAfter', 'worldInfoExamples', 'worldInfoDepth'],
  },
  { label: 'Summaries', dot: 'bg-teal-400', edge: 'border-l-teal-400', sections: ['summary'] },
  { label: 'Chat history', dot: 'bg-emerald-500', edge: 'border-l-emerald-500', sections: ['history'] },
  { label: "Author's note", dot: 'bg-sky-500', edge: 'border-l-sky-500', sections: ['authorsNote'] },
];

const OTHER: Group = { label: 'Other', dot: 'bg-fg-subtle', edge: 'border-l-border', sections: [] };

function groupOf(section: string): Group {
  return GROUPS.find((group) => group.sections.includes(section as ChatPromptSection)) ?? OTHER;
}

const DETAIL_KEY = 'cv.chat.inspectorDetail';
const number = new Intl.NumberFormat();
const percent = new Intl.NumberFormat(undefined, { style: 'percent', maximumFractionDigits: 0 });

function usageTone(used: number, budget: number): string {
  const share = budget > 0 ? used / budget : 1;
  if (share >= 1) return 'bg-danger';
  if (share >= 0.85) return 'bg-warning';
  return 'bg-accent';
}

function Heading({ children }: { children: React.ReactNode }): React.ReactElement {
  return <h3 className="text-xs font-semibold uppercase tracking-wide text-fg-subtle mb-2">{children}</h3>;
}

function groupTotals(summary: StoredChatPromptSummary): { group: Group; tokens: number }[] {
  return [...GROUPS, OTHER]
    .map((group) => ({
      group,
      tokens: summary.sections
        .filter((entry) => groupOf(entry.section) === group)
        .reduce((sum, entry) => sum + entry.tokens, 0),
    }))
    .filter((entry) => entry.tokens > 0);
}

function Overview({ summary }: { summary: StoredChatPromptSummary }): React.ReactElement {
  const groups = groupTotals(summary);
  const used = Math.min(100, (summary.tokens / Math.max(1, summary.inputBudget)) * 100);
  const free = Math.max(0, summary.inputBudget - summary.tokens);
  return (
    <section>
      <div className="flex items-baseline justify-between text-sm">
        <span className="font-medium text-fg">~{number.format(summary.tokens)} tokens</span>
        <span className={summary.tokens > summary.inputBudget ? 'text-danger' : 'text-fg-muted'}>
          of {number.format(summary.inputBudget)}
        </span>
      </div>
      <div className="mt-2 flex h-3 overflow-hidden rounded-full bg-muted" role="img" aria-label="Prompt makeup">
        {groups.map(({ group, tokens }) => (
          <div
            key={group.label}
            className={`${group.dot} h-full border-r border-surface last:border-r-0`}
            style={{ width: `${(tokens / Math.max(1, summary.tokens)) * 100}%` }}
            title={`${group.label}: ~${number.format(tokens)}`}
          />
        ))}
      </div>
      <div className="mt-1.5 h-1 overflow-hidden rounded-full bg-muted" title={`${percent.format(used / 100)} of the context`}>
        <div className={`h-full ${usageTone(summary.tokens, summary.inputBudget)}`} style={{ width: `${used}%` }} />
      </div>
      <ul className="mt-3 space-y-1 text-sm">
        {groups.map(({ group, tokens }) => (
          <li key={group.label} className="flex items-center gap-2">
            <span className={`h-2.5 w-2.5 shrink-0 rounded-sm ${group.dot}`} />
            <span className="flex-1 min-w-0 truncate text-fg">{group.label}</span>
            <span className="w-10 text-right tabular-nums text-xs text-fg-subtle">
              {percent.format(tokens / Math.max(1, summary.tokens))}
            </span>
            <span className="w-14 text-right tabular-nums text-fg-muted">{number.format(tokens)}</span>
          </li>
        ))}
        <li className="flex items-center gap-2 text-fg-subtle">
          <span className="h-2.5 w-2.5 shrink-0 rounded-sm bg-muted ring-1 ring-inset ring-border" />
          <span className="flex-1">Free · {percent.format(1 - used / 100)} of the context</span>
          <span className="w-14 text-right tabular-nums">{number.format(free)}</span>
        </li>
      </ul>
      <p className="mt-3 text-xs text-fg-subtle">
        Chat history: {summary.history.included} of {summary.history.total} messages
        {summary.examples.total > 0 && ` · Examples: ${summary.examples.included} of ${summary.examples.total}`}
        {summary.worldInfo && ` · World info: ${summary.worldInfo.entries.length} active`}
      </p>
    </section>
  );
}

function Sections({ summary }: { summary: StoredChatPromptSummary }): React.ReactElement {
  return (
    <section>
      <Heading>Sections</Heading>
      <table className="w-full text-sm">
        <tbody>
          {summary.sections.map(({ section, label, tokens, count }) => (
            <tr key={section} className="border-b border-border last:border-0">
              <td className="py-1.5 text-fg">
                <span className={`mr-2 inline-block h-2 w-2 rounded-sm align-middle ${groupOf(section).dot}`} />
                {label ?? SECTION_LABELS[section as ChatPromptSection] ?? section}
                {section === 'history' && (
                  <span className="text-fg-subtle"> · {summary.history.included} of {summary.history.total} messages</span>
                )}
                {section === 'examples' && (
                  <span className="text-fg-subtle"> · {summary.examples.included} of {summary.examples.total}</span>
                )}
                {section === 'summary' && summary.summaries && (
                  <span className="text-fg-subtle"> · {summary.summaries.included} of {summary.summaries.total}</span>
                )}
                {section !== 'history' && section !== 'examples' && section !== 'summary' && count > 1 && (
                  <span className="text-fg-subtle"> · {count}</span>
                )}
              </td>
              <td className="py-1.5 text-right tabular-nums text-fg-muted">{number.format(tokens)}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <p className="mt-2 text-xs text-fg-subtle">
        Context {number.format(summary.contextLength)} − reply {number.format(summary.maxTokens)} − safety margin.
        Estimated.
      </p>
    </section>
  );
}

function WorldInfo({
  summary,
  skipped,
}: {
  summary: StoredChatPromptSummary;
  skipped?: NonNullable<AssembledChatPrompt['worldInfo']>['scan']['skipped'];
}): React.ReactElement | null {
  const [showSkipped, setShowSkipped] = useState(false);
  const wi = summary.worldInfo;
  if (!wi) return null;
  return (
    <section>
      <Heading>
        World info · {wi.entries.length} active · ~{number.format(wi.tokens)} of {number.format(wi.budget)}
      </Heading>
      {wi.entries.length === 0 && <p className="text-sm text-fg-muted">None active.</p>}
      <ul className="space-y-1 text-sm">
        {wi.entries.map((entry, index) => (
          <li key={index} className="flex items-start gap-2 border-l-2 border-l-amber-400 pl-2">
            <div className="min-w-0 flex-1">
              <div className="flex items-baseline justify-between gap-2">
                <span className="truncate text-fg" title={entry.label}>{entry.label}</span>
                <span className="max-w-[55%] text-right text-fg-muted wrap-anywhere">{entry.reason}</span>
              </div>
              {entry.source && (
                <div className="text-xs text-fg-muted wrap-anywhere">
                  {entry.recursionLevel && (
                    <span className="mr-1.5 font-medium text-warning-soft-fg">↳ Recursion {entry.recursionLevel}</span>
                  )}
                  {entry.source}
                </div>
              )}
            </div>
            <span className="shrink-0 w-12 text-right tabular-nums text-fg-subtle">{number.format(entry.tokens)}</span>
          </li>
        ))}
      </ul>
      {!!skipped?.length && (
        <>
          <button
            type="button"
            aria-expanded={showSkipped}
            onClick={() => setShowSkipped((open) => !open)}
            className="mt-2 flex w-full items-center gap-1 py-1 text-xs font-medium text-fg-muted hover:text-fg"
          >
            <ChevronRight className={`size-3.5 transition-transform ${showSkipped ? 'rotate-90' : ''}`} />
            Skipped ({number.format(skipped.length)})
          </button>
          {showSkipped && (
            <ul className="space-y-1 text-sm">
              {skipped.map(({ entry, reason }) => (
                <li key={entry.key} className="flex gap-2 text-fg-muted">
                  <span className="flex-1 min-w-0 truncate" title={entry.label}>{entry.label}</span>
                  <span className="max-w-[60%] text-right wrap-anywhere">{reason}</span>
                </li>
              ))}
            </ul>
          )}
        </>
      )}
    </section>
  );
}

function Messages({ parts, note }: { parts: ChatPromptPart[]; note?: React.ReactNode }): React.ReactElement {
  return (
    <section>
      <Heading>Messages · {parts.length}</Heading>
      {note}
      <ol className="space-y-1.5">
        {parts.map((part, index) => (
          <li key={index}>
            <details className={`group rounded-lg border border-border border-l-4 ${groupOf(part.section).edge} bg-bg`}>
              <summary className="flex cursor-pointer list-none items-center gap-2 px-3 py-2 text-sm">
                <ChevronRight className="w-3.5 h-3.5 shrink-0 text-fg-subtle transition-transform group-open:rotate-90" />
                <span className="shrink-0 rounded bg-muted px-1.5 py-0.5 text-[11px] font-medium text-fg-muted">
                  {part.message.role}
                </span>
                <span className="flex-1 min-w-0 truncate text-fg-muted">{part.label ?? SECTION_LABELS[part.section] ?? part.section}</span>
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
  );
}

function PromptView({ prompt, detailed }: { prompt: AssembledChatPrompt; detailed: boolean }): React.ReactElement {
  const summary = summarizePrompt(prompt);
  return (
    <div className="space-y-6">
      <Overview summary={summary} />
      {detailed && (
        <>
          <Sections summary={summary} />
          <WorldInfo summary={summary} skipped={prompt.worldInfo?.scan.skipped} />
          <Messages parts={prompt.parts} />
        </>
      )}
    </div>
  );
}

export interface InspectedMessage {
  key: string;
  name: string;
  sent?: StoredChatPromptSummary;
  rebuilt: AssembledChatPrompt | null;
}

function MessageView({ message, detailed }: { message: InspectedMessage; detailed: boolean }): React.ReactElement {
  const { sent, rebuilt } = message;
  const summary = sent ?? (rebuilt ? summarizePrompt(rebuilt) : null);
  if (!summary) return <p className="text-sm text-fg-muted">Nothing to show for this message.</p>;
  const drift = sent && rebuilt ? rebuilt.tokens - sent.tokens : 0;
  const changed = Math.abs(drift) > Math.max(20, sent ? sent.tokens * 0.01 : 0);
  return (
    <div className="space-y-6">
      <p className="text-xs text-fg-subtle">
        {sent
          ? `What was sent for ${message.name}'s ${MODE_LABELS[sent.mode].toLowerCase()}.`
          : 'Sent before prompts were recorded. Rebuilt with the current card and settings.'}
      </p>
      <Overview summary={summary} />
      {detailed && (
        <>
          <Sections summary={summary} />
          <WorldInfo summary={summary} />
          {rebuilt && (
            <Messages
              parts={rebuilt.parts}
              note={
                sent && (
                  <p className={`mb-2 text-xs ${changed ? 'text-warning' : 'text-fg-subtle'}`}>
                    {changed
                      ? `Rebuilt with the current card and settings: ~${number.format(rebuilt.tokens)} tokens now, ~${number.format(sent.tokens)} when sent.`
                      : 'Rebuilt with the current card and settings.'}
                  </p>
                )
              }
            />
          )}
        </>
      )}
    </div>
  );
}

interface ChatPromptInspectorProps {
  preview: AssembledChatPrompt | null;
  lastSent: SentPrompt | null;
  message: InspectedMessage | null;
  onClose: () => void;
}

type View = 'next' | 'last' | 'message';

export function ChatPromptInspector({ preview, lastSent, message, onClose }: ChatPromptInspectorProps): React.ReactElement {
  const [view, setView] = useState<View>(message ? 'message' : 'next');
  const [seenMessage, setSeenMessage] = useState(message?.key);
  if (message?.key !== seenMessage) {
    setSeenMessage(message?.key);
    if (message) setView('message');
    else if (view === 'message') setView('next');
  }
  const [detailed, setDetailed] = useState(() => localStorage.getItem(DETAIL_KEY) !== 'simple');
  const toggleDetail = (next: boolean) => {
    setDetailed(next);
    localStorage.setItem(DETAIL_KEY, next ? 'detailed' : 'simple');
  };

  const current: View = view === 'message' && !message ? 'next' : view === 'last' && !lastSent ? 'next' : view;
  const prompt = current === 'last' ? lastSent : preview;

  const tabClass = (active: boolean) =>
    `flex-1 min-w-0 truncate rounded-md px-2 py-1.5 text-sm font-medium transition-colors disabled:opacity-40 ${
      active ? 'bg-surface text-fg shadow-sm' : 'text-fg-muted hover:text-fg'
    }`;
  const detailClass = (active: boolean) =>
    `rounded px-2 py-0.5 text-xs font-medium transition-colors ${active ? 'bg-muted text-fg' : 'text-fg-subtle hover:text-fg'}`;

  return (
    <ChatSidePanel title="Prompt" onClose={onClose}>
      <div className="px-4 pt-3 space-y-2">
        <div className="flex gap-1 rounded-lg bg-muted p-1">
          <button className={tabClass(current === 'next')} onClick={() => setView('next')}>
            Next reply
          </button>
          <button className={tabClass(current === 'last')} onClick={() => setView('last')} disabled={!lastSent}>
            Last sent{lastSent ? ` · ${MODE_LABELS[lastSent.mode]}` : ''}
          </button>
          {message && (
            <button className={tabClass(current === 'message')} onClick={() => setView('message')}>
              Message
            </button>
          )}
        </div>
        <div className="flex justify-end gap-1" role="group" aria-label="Detail">
          <button className={detailClass(!detailed)} aria-pressed={!detailed} onClick={() => toggleDetail(false)}>
            Simple
          </button>
          <button className={detailClass(detailed)} aria-pressed={detailed} onClick={() => toggleDetail(true)}>
            Detailed
          </button>
        </div>
      </div>
      <div className="flex-1 overflow-y-auto px-4 py-4">
        {current === 'message' && message ? (
          <MessageView message={message} detailed={detailed} />
        ) : prompt ? (
          <PromptView key={current} prompt={prompt} detailed={detailed} />
        ) : (
          <p className="text-sm text-fg-muted">Nothing to show yet.</p>
        )}
      </div>
    </ChatSidePanel>
  );
}

interface ChatTokenMeterProps {
  prompt: AssembledChatPrompt | null;
  active: boolean;
  /** On phones, show only the tokens used. */
  compact?: boolean;
  onClick: () => void;
}

export function ChatTokenMeter({ prompt, active, compact, onClick }: ChatTokenMeterProps): React.ReactElement | null {
  if (!prompt) return null;
  const share = Math.min(100, (prompt.tokens / Math.max(1, prompt.inputBudget)) * 100);
  const olderMessages = prompt.history.total - prompt.history.included;
  const olderSummaries = prompt.summaries.total - prompt.summaries.included;
  const leftOut = [
    olderMessages > 0 && `${olderMessages} older messages`,
    olderSummaries > 0 && `${olderSummaries} older ${olderSummaries === 1 ? 'summary' : 'summaries'}`,
  ].filter(Boolean).join(' and ');
  return (
    <button
      onClick={onClick}
      aria-pressed={active}
      title={leftOut ? `${leftOut} left out` : 'Prompt inspector'}
      className={`flex items-center gap-2 rounded-lg px-2 py-1 text-xs tabular-nums transition-colors ${
        active ? 'bg-accent-soft text-accent' : 'text-fg-subtle hover:text-fg-muted hover:bg-hover'
      }`}
    >
      <span className={`h-1 w-16 rounded-full bg-muted overflow-hidden ${compact ? 'max-sm:hidden' : ''}`}>
        <span className={`block h-full ${usageTone(prompt.tokens, prompt.inputBudget)}`} style={{ width: `${share}%` }} />
      </span>
      <span>
        ~{number.format(prompt.tokens)}
        <span className={compact ? 'max-sm:hidden' : undefined}> / {number.format(prompt.inputBudget)}</span>
      </span>
      {leftOut && <span className="text-warning">· trimmed</span>}
    </button>
  );
}
