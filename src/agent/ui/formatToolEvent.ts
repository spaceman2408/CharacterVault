import type { AgentToolEvent } from './types';

/** The notes after the name are written by `noteEntryState` / `noteUnknownFields` in hosts/lorebook/tools.ts. */
function parseOkEntry(
  message: string,
): { id: string; name: string; replaced?: number; noChange?: boolean } | null {
  const match = /^ok #(\d+)\s+(.+?)(?: — (now |no change|warning: |ignored unknown fields: ).*)?$/.exec(message);
  if (!match) return null;
  const replaced = /^(.*) — replaced (\d+)$/.exec(match[2]);
  if (replaced) {
    return { id: match[1], name: replaced[1], replaced: Number(replaced[2]) };
  }
  return { id: match[1], name: match[2], noChange: match[3] === 'no change' };
}

/** A write whose result says it changed nothing (written by hosts/lorebook/tools.ts). */
export function isNoChangeWrite(event: AgentToolEvent): boolean {
  return event.ok && (event.toolName === 'update_item' ? event.message.startsWith('No change') : / — no change(?:,| —|$)/.test(event.message));
}

function parseOkField(
  message: string,
): { label: string; tokens?: number; replaced?: number } | null {
  const replaced = /^ok \S+ \((.+)\) — replaced (\d+)(?: \((\d+) tokens\))?$/.exec(
    message,
  );
  if (replaced) {
    return {
      label: replaced[1],
      replaced: Number(replaced[2]),
      tokens: replaced[3] != null ? Number(replaced[3]) : undefined,
    };
  }
  const updated = /^ok \S+ \((.+)\) — (\d+) tokens$/.exec(message);
  if (!updated) return null;
  return { label: updated[1], tokens: Number(updated[2]) };
}

function parseOkGreeting(
  message: string,
): { index: number; total: number; replaced?: number } | null {
  const match = /^ok greeting (\d+)\/(\d+)(?: — replaced (\d+))?$/.exec(message);
  if (!match) return null;
  return {
    index: Number(match[1]),
    total: Number(match[2]),
    replaced: match[3] != null ? Number(match[3]) : undefined,
  };
}

function greetingSlot(index: number, total: number): string {
  return `greeting ${index} of ${total}`;
}

function failedToolLabel(toolName: string): string {
  if (toolName === 'incomplete_action') return 'Incomplete action';
  if (toolName === 'unknown_action') return 'Unknown action';
  return `Couldn't ${toolName.replace(/_/g, ' ')}`;
}

function escapeRegExp(text: string): string {
  return text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function failedToolDetail(message: string, toolName: string): string {
  let detail = (['create_item', 'update_item', 'delete_item'].includes(toolName) ? message.split('\n', 1)[0] : message).trim();
  detail = detail.replace(/^(error|limit|exists):\s*/i, '');
  detail = detail.replace(new RegExp(`^${escapeRegExp(toolName)}:\\s*`, 'i'), '');
  return detail.trim();
}

export function formatToolEvent(event: AgentToolEvent): string {
  if (!event.ok) {
    const label = failedToolLabel(event.toolName);
    const detail = failedToolDetail(event.message, event.toolName);
    if (!detail || detail === label) return label;
    return `${label}: ${detail}`;
  }

  if (['list_personas', 'read_persona', 'search_personas', 'search_characters', 'read_character', 'read_lorebook',
    'create_persona', 'update_persona', 'find_items', 'read_item', 'create_item', 'update_item', 'delete_item'].includes(event.toolName)) return event.message.split('\n', 1)[0];

  if (event.toolName === 'replace_in_field') {
    const parsed = parseOkField(event.message);
    if (parsed?.replaced != null) return `Replaced ${parsed.replaced} in ${parsed.label}`;
  }

  if (event.toolName === 'update_field' || event.toolName === 'append_to_field') {
    const parsed = parseOkField(event.message);
    if (parsed) {
      const verb = event.toolName === 'append_to_field' ? 'Appended to' : 'Updated';
      return parsed.tokens != null
        ? `${verb} ${parsed.label} (${parsed.tokens} tokens)`
        : `${verb} ${parsed.label}`;
    }
  }

  if (event.toolName === 'replace_across') {
    const match = /^ok replaced (\d+) in (\d+) place/.exec(event.message);
    if (match) {
      const hits = match[1];
      const places = match[2];
      return `Replaced ${hits} in ${places} ${places === '1' ? 'place' : 'places'}`;
    }
  }

  if (event.toolName === 'update_book_settings') {
    return isNoChangeWrite(event) ? 'No change to book settings' : 'Updated book settings';
  }

  if (event.toolName === 'move_greeting') {
    const match = /^ok moved greeting (\d+) → (\d+)/.exec(event.message);
    if (match) return `Moved greeting ${match[1]} to ${match[2]}`;
  }

  if (
    event.toolName === 'add_entry' ||
    event.toolName === 'update_entry' ||
    event.toolName === 'delete_entry' ||
    event.toolName === 'replace_in_entry'
  ) {
    const parsed = parseOkEntry(event.message);
    if (parsed) {
      if (event.toolName === 'replace_in_entry' || parsed.replaced != null) {
        return parsed.replaced != null
          ? `Replaced ${parsed.replaced} in “${parsed.name}” (#${parsed.id})`
          : `Replaced in “${parsed.name}” (#${parsed.id})`;
      }
      if (parsed.noChange) return `No change to “${parsed.name}” (#${parsed.id})`;
      const verb =
        event.toolName === 'update_entry'
          ? 'Updated'
          : event.toolName === 'delete_entry'
            ? 'Deleted'
            : 'Added';
      return `${verb} “${parsed.name}” (#${parsed.id})`;
    }
  }

  if (event.toolName === 'replace_in_greeting') {
    const parsed = parseOkGreeting(event.message);
    if (parsed?.replaced != null) {
      return `Replaced ${parsed.replaced} in ${greetingSlot(parsed.index, parsed.total)}`;
    }
  }

  if (event.toolName === 'add_greeting' || event.toolName === 'update_greeting') {
    const parsed = parseOkGreeting(event.message);
    if (parsed) {
      const verb = event.toolName === 'add_greeting' ? 'Added' : 'Updated';
      return `${verb} ${greetingSlot(parsed.index, parsed.total)}`;
    }
  }

  if (event.toolName === 'delete_greeting') {
    const match = /^ok deleted greeting (\d+); (\d+) remaining$/.exec(event.message);
    if (match) {
      const index = Number(match[1]);
      const remaining = match[2];
      return `Deleted greeting ${index} (${remaining} remaining)`;
    }
  }

  return lookupLabel(event.toolName, event.message) ?? event.message;
}

function plural(count: string, one: string, many: string): string {
  return `${count} ${count === '1' ? one : many}`;
}

function searchLabel(message: string): string {
  const match = /^(\d+) match(?:es)?(?: in \d+ places?)? for (".*")$/.exec(message);
  if (!match) return 'Searched';
  let query: string;
  try {
    query = JSON.parse(match[2]) as string;
  } catch {
    return 'Searched';
  }
  const hits = match[1] === '0' ? 'no matches' : plural(match[1], 'match', 'matches');
  return `Searched “${query}” (${hits})`;
}

/** Lookup headers are the first line of each tool's result, as kept by `compactToolResultMessage`. */
function lookupLabel(toolName: string, message: string): string | null {
  switch (toolName) {
    case 'list_fields':
      return 'Listed fields';
    case 'read_field': {
      const match = /^\S+ \((.+?)\) — /.exec(message);
      return match ? `Read ${match[1]}` : 'Read a field';
    }
    case 'list_greetings': {
      const match = /^Alternate greetings \((\d+)\)/.exec(message);
      return match ? `Listed ${plural(match[1], 'alternate greeting', 'alternate greetings')}` : 'Listed alternate greetings';
    }
    case 'read_greeting': {
      const parsed = /^greeting (\d+)\/(\d+)/.exec(message);
      return parsed ? `Read ${greetingSlot(Number(parsed[1]), Number(parsed[2]))}` : 'Read a greeting';
    }
    case 'list_entries': {
      const match = /^(\d+)\s/.exec(message);
      return match ? `Listed ${plural(match[1], 'entry', 'entries')}` : 'Listed entries';
    }
    case 'read_entry': {
      const match = /^#(\d+)\s+(.+)$/.exec(message);
      return match ? `Read “${match[2]}” (#${match[1]})` : 'Read an entry';
    }
    case 'search':
      return searchLabel(message);
    case 'audit_card':
      return 'Checked the card';
    case 'audit_book':
      return 'Checked the book';
    case 'read_recursion':
      return 'Read the recursion map';
    case 'test_keys':
      return 'Tested keys';
    case 'suggest_names': {
      const match = /^suggest_names: (\d+) /.exec(message);
      return match ? `Suggested ${plural(match[1], 'name', 'names')}` : 'Suggested names';
    }
    case 'suggest_places': {
      const match = /^suggest_places: (\d+) /.exec(message);
      return match ? `Suggested ${plural(match[1], 'place', 'places')}` : 'Suggested places';
    }
    case 'read_skill': {
      const match = /^Skill: (.+)$/.exec(message);
      return match ? `Used skill “${match[1].trim()}”` : 'Used a skill';
    }
    default:
      return null;
  }
}
