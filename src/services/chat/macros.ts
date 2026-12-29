import type { ChatPersona, VaultChatNode } from '../../db/characterTypes';
import { findMarkdownImages } from '../../editor/markdownImage/findMarkdownImages';
import { activeText } from './chatTree';

export interface MacroNames {
  char: string;
  user: string;
}

export interface MacroContext extends MacroNames {
  description?: string;
  personality?: string;
  scenario?: string;
  persona?: string;
  mesExamples?: string;
  /** What `{{original}}` stands for in a card prompt that overrides a preset prompt. */
  original?: string;
}

export const DEFAULT_USER_NAME = 'User';

export function personaName(persona?: ChatPersona): string {
  return persona?.name.trim() || DEFAULT_USER_NAME;
}

export function messageContext(node: VaultChatNode, context: MacroContext): MacroContext {
  return node.userName ? { ...context, user: node.userName } : context;
}

export function messageSnippet(node: VaultChatNode | undefined, names: MacroNames): string {
  if (!node) return '';
  const text = applyChatMacros(activeText(node), messageContext(node, names));
  const withoutUrls = findMarkdownImages(text).reduceRight(
    (out, { from, to, alt }) => `${out.slice(0, from)}[${alt.trim() || 'Image'}]${out.slice(to)}`,
    text,
  );
  return withoutUrls.replace(/[*_]+/g, '').replace(/\s+/g, ' ').trim();
}

const FIELD_MACROS = ['description', 'personality', 'scenario', 'persona', 'mesExamples'] as const;

function escapeRegExp(text: string): string {
  return text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/** Fills SillyTavern macros. Card fields go in first so `{{char}}` inside them still resolves. */
export function applyChatMacros(text: string, ctx: MacroContext): string {
  let out = text.replace(/\{\{\/\/[\s\S]*?\}\}/g, '').replace(/\{\{noop\}\}/gi, '');
  if (ctx.original !== undefined) {
    const original = ctx.original;
    out = out.replace(/\{\{original\}\}/gi, () => original);
  }
  for (const key of FIELD_MACROS) {
    const value = ctx[key];
    if (value === undefined) continue;
    out = out.replace(new RegExp(`\\{\\{${escapeRegExp(key)}\\}\\}`, 'gi'), () => value);
  }
  return out
    .replace(/\{\{newline\}\}/gi, '\n')
    .replace(/\{\{char\}\}|<BOT>/gi, () => ctx.char)
    .replace(/\{\{user\}\}|<USER>/gi, () => ctx.user);
}
