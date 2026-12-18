import React from 'react';
import {
  DEFAULT_CHAT_AUTHORS_NOTE,
  type ChatAuthorsNote,
  type ChatAuthorsNotePosition,
  type LorebookDepthRole,
} from '../../db/characterTypes';
import { ChatSidePanel } from './ChatSidePanel';

const POSITIONS: { value: ChatAuthorsNotePosition; label: string }[] = [
  { value: 'chat', label: 'In chat, at depth' },
  { value: 'after', label: 'After the system prompt' },
  { value: 'before', label: 'Before the system prompt' },
];

const ROLES: { value: LorebookDepthRole; label: string }[] = [
  { value: 0, label: 'System' },
  { value: 1, label: 'User' },
  { value: 2, label: 'Assistant' },
];

const inputClass =
  'w-full px-3 py-2 border border-border-strong rounded-lg bg-bg text-fg text-sm focus:outline-none focus:ring-2 focus:ring-accent/50';
const labelClass = 'block text-sm font-medium text-fg-muted mb-1.5';

interface ChatAuthorsNotePanelProps {
  note: ChatAuthorsNote | undefined;
  onChange: (note: ChatAuthorsNote) => void;
  onClose: () => void;
}

export function ChatAuthorsNotePanel({ note, onChange, onClose }: ChatAuthorsNotePanelProps): React.ReactElement {
  const value = note ?? DEFAULT_CHAT_AUTHORS_NOTE;
  const update = (patch: Partial<ChatAuthorsNote>) => onChange({ ...value, ...patch });
  const inChat = value.position === 'chat';

  return (
    <ChatSidePanel title="Author's note" onClose={onClose}>
      <div className="flex-1 overflow-y-auto px-4 py-4 space-y-4">
        <textarea
          value={value.text}
          onChange={(e) => update({ text: e.target.value })}
          rows={8}
          placeholder="Written into every reply's prompt for this chat"
          className={`${inputClass} resize-y`}
          aria-label="Author's note"
        />
        <div>
          <label className={labelClass} htmlFor="an-position">
            Position
          </label>
          <select
            id="an-position"
            value={value.position}
            onChange={(e) => update({ position: e.target.value as ChatAuthorsNotePosition })}
            className={inputClass}
          >
            {POSITIONS.map((p) => (
              <option key={p.value} value={p.value}>
                {p.label}
              </option>
            ))}
          </select>
        </div>
        {inChat && (
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className={labelClass} htmlFor="an-depth">
                Depth
              </label>
              <input
                id="an-depth"
                type="number"
                min={0}
                max={1000}
                value={value.depth}
                onChange={(e) => {
                  const depth = Number(e.target.value);
                  if (Number.isFinite(depth)) update({ depth: Math.min(1000, Math.max(0, Math.round(depth))) });
                }}
                className={inputClass}
              />
            </div>
            <div>
              <label className={labelClass} htmlFor="an-role">
                Role
              </label>
              <select
                id="an-role"
                value={value.role}
                onChange={(e) => update({ role: Number(e.target.value) as LorebookDepthRole })}
                className={inputClass}
              >
                {ROLES.map((r) => (
                  <option key={r.value} value={r.value}>
                    {r.label}
                  </option>
                ))}
              </select>
            </div>
          </div>
        )}
        {inChat && <p className="text-xs text-fg-subtle">Depth 0 = after the last message.</p>}
      </div>
    </ChatSidePanel>
  );
}
