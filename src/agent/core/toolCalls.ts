import type { NativeToolCall, ParsedAction } from './types';

export function isValidToolName(name: string): boolean {
  return /^[A-Za-z][A-Za-z0-9_]*$/.test(name);
}

/** Kept as JSON, because their items hold commas or fields. */
const JSON_LISTS = new Set(['alternate_greetings', 'entries']);

function headerValue(key: string, value: unknown): string | null {
  if (value == null) return null;
  if (typeof value === 'string' || typeof value === 'number' || typeof value === 'boolean') {
    return String(value);
  }
  if (Array.isArray(value)) {
    if (JSON_LISTS.has(key)) return JSON.stringify(value);
    return value.map((item) => String(item)).join(', ');
  }
  return null;
}

export function repairJsonDetailed(raw: string): { text: string; truncatedString: boolean } | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;
  try {
    JSON.parse(trimmed);
    return { text: trimmed, truncatedString: false };
  } catch {
    // repair truncated objects / strings
  }

  const stack: string[] = [];
  let inString = false;
  let escape = false;
  for (const char of trimmed) {
    if (inString) {
      if (escape) {
        escape = false;
        continue;
      }
      if (char === '\\') {
        escape = true;
        continue;
      }
      if (char === '"') inString = false;
      continue;
    }
    if (char === '"') {
      inString = true;
      continue;
    }
    if (char === '{') stack.push('}');
    else if (char === '[') stack.push(']');
    else if (char === '}' || char === ']') stack.pop();
  }

  const truncatedString = inString || escape;
  let repaired = trimmed;
  if (inString) repaired += '"';
  while (stack.length > 0) repaired += stack.pop();

  try {
    JSON.parse(repaired);
    return { text: repaired, truncatedString };
  } catch {
    return null;
  }
}

export function repairJson(raw: string): string | null {
  return repairJsonDetailed(raw)?.text ?? null;
}

export function parsedActionFromArguments(name: string, rawArgs: string): ParsedAction | null {
  const repaired = repairJsonDetailed(rawArgs);
  if (!repaired || repaired.truncatedString) return null;
  let parsed: unknown;
  try {
    parsed = JSON.parse(repaired.text);
  } catch {
    return null;
  }
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    return rawArgs.trim() ? null : { name, headers: {}, body: '' };
  }
  const record = parsed as Record<string, unknown>;
  const headers: Record<string, string> = {};
  let body = '';
  for (const [key, value] of Object.entries(record)) {
    if (key === 'content' || key === 'body') {
      body = value == null ? '' : String(value);
      continue;
    }
    const asHeader = headerValue(key, value);
    if (asHeader != null) headers[key] = asHeader;
  }
  return { name, headers, body };
}

export function parsedActionFromToolCall(call: NativeToolCall): ParsedAction | null {
  const name = call.name.trim();
  if (!name || !isValidToolName(name)) return null;
  const raw = call.arguments ?? '';
  if (!raw.trim()) return { name, headers: {}, body: '' };
  return parsedActionFromArguments(name, raw);
}

export interface MappedToolCalls {
  actions: ParsedAction[];
  ids: string[];
  /** Unreadable calls before the last one: malformed, not cut off. */
  invalid: NativeToolCall[];
  /** An unreadable last call: the reply was cut off mid-call. */
  incomplete: NativeToolCall | null;
}

export function mapNativeToolCalls(calls: NativeToolCall[]): MappedToolCalls {
  const actions: ParsedAction[] = [];
  const ids: string[] = [];
  const invalid: NativeToolCall[] = [];
  let incomplete: NativeToolCall | null = null;
  for (let index = 0; index < calls.length; index += 1) {
    const call = calls[index];
    const action = parsedActionFromToolCall(call);
    if (action) {
      actions.push(action);
      ids.push(call.id);
    } else if (index === calls.length - 1) {
      incomplete = call;
    } else {
      invalid.push(call);
    }
  }
  return { actions, ids, invalid, incomplete };
}
