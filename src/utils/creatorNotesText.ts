import { parse as parseCss, stringify as stringifyCss } from '@adobe/css-tools';
import showdown from 'showdown';

// No DOM in this file: it runs in a worker, see creatorNotesWorker.ts.

export const SILLYTAVERN_NOTES_ID = 'creator_notes_spoiler';
const SCOPE_PREFIX = `#${SILLYTAVERN_NOTES_ID} `;
const PAGE_SELECTOR = /(?:^|[\s>+~,(])(?::root|html|body)(?![\w-])/i;

interface StyleTally {
  removedCssUrls: number;
  removedImports: number;
  pageSelectors: boolean;
  cssError: boolean;
  commentInRule: boolean;
}

let converter: showdown.Converter | null = null;

function underscoreItalicsExtension(): showdown.ShowdownExtension[] {
  return [{
    type: 'output',
    regex: /(<code(?:\s+[^>]*)?>[\s\S]*?<\/code>|<style(?:\s+[^>]*)?>[\s\S]*?<\/style>)|\b(?<!_)_(?!_)(.*?)(?<!_)_(?!_)\b/gi,
    replace: (match: string, tagContent?: string, italicContent?: string) => {
      if (tagContent) return match;
      if (italicContent) return `<em>${italicContent}</em>`;
      return match;
    },
  }];
}

function getConverter(): showdown.Converter {
  converter ??= new showdown.Converter({
    emoji: true,
    literalMidWordUnderscores: true,
    parseImgDimensions: true,
    tables: true,
    underline: true,
    simpleLineBreaks: true,
    strikethrough: true,
    disableForced4SpacesIndentedSublists: true,
    extensions: [underscoreItalicsExtension()],
  });
  return converter;
}

function substituteMacros(text: string, charName: string, userName: string): string {
  return text
    .replace(/<USER>/gi, () => userName)
    .replace(/<BOT>/gi, () => charName)
    .replace(/<CHAR>/gi, () => charName)
    .replace(/{{user}}/gi, () => userName)
    .replace(/{{char}}/gi, () => charName);
}

function encodeStyleTags(text: string): string {
  return text.replaceAll(/<style>(.+?)<\/style>/gims, (_, match: string) =>
    `<custom-style>${encodeURIComponent(match)}</custom-style>`,
  );
}

type CssNode = {
  type?: string;
  selectors?: string[];
  declarations?: Array<{ type?: string; value?: string }>;
  rules?: CssNode[];
};

function sanitizeSimpleSelector(selector: string): string {
  return selector
    .split(/\s+/)
    .map((part) => part.replace(/\.([\w-]+)/g, (match, className: string) =>
      className.startsWith('custom-') ? match : `.custom-${className}`,
    ))
    .join(' ');
}

function sanitizeSelector(selector: string): string {
  const pseudoRegex = /:(has|not|where|is|matches|any)\(([^)]+)\)/g;
  const nested = selector.replace(pseudoRegex, (_match, pseudoClass: string, content: string) =>
    `:${pseudoClass}(${sanitizeSimpleSelector(content)})`,
  );
  return sanitizeSimpleSelector(nested);
}

function sanitizeRule(rule: CssNode, allowExternalMedia: boolean, tally: StyleTally): void {
  if (Array.isArray(rule.selectors)) {
    for (let i = 0; i < rule.selectors.length; i++) {
      const selector = rule.selectors[i];
      if (!selector) continue;
      if (PAGE_SELECTOR.test(selector)) tally.pageSelectors = true;
      rule.selectors[i] = SCOPE_PREFIX + sanitizeSelector(selector);
    }
  }
  if (!allowExternalMedia && Array.isArray(rule.declarations) && rule.declarations.length > 0) {
    const before = rule.declarations.length;
    if (rule.declarations.some((d) => d.value === undefined)) tally.commentInRule = true;
    // ST calls value.includes on every node, so a comment inside a rule throws and the
    // whole block renders as "CSS ERROR". Reproduced on purpose.
    rule.declarations = rule.declarations.filter((d) => !(d.value as string).includes('://'));
    tally.removedCssUrls += before - rule.declarations.length;
  }
}

function sanitizeRuleSet(ruleSet: CssNode, allowExternalMedia: boolean, tally: StyleTally): void {
  if (Array.isArray(ruleSet.selectors) || Array.isArray(ruleSet.declarations)) {
    sanitizeRule(ruleSet, allowExternalMedia, tally);
  }
  if (Array.isArray(ruleSet.rules)) {
    const before = ruleSet.rules.length;
    ruleSet.rules = ruleSet.rules.filter((rule) => rule.type !== 'import');
    tally.removedImports += before - ruleSet.rules.length;
    for (const child of ruleSet.rules) sanitizeRuleSet(child, allowExternalMedia, tally);
  }
}

/** Scopes the style blocks `notesToHtml` encoded, which had to get past DOMPurify first. */
export function scopeStyles(text: string, allowExternalMedia: boolean): { html: string; tally: StyleTally } {
  const tally: StyleTally = { removedCssUrls: 0, removedImports: 0, pageSelectors: false, cssError: false, commentInRule: false };
  const html = text.replaceAll(/<custom-style>(.+?)<\/custom-style>/gms, (_, style: string) => {
    try {
      const cleaned = decodeURIComponent(style).replaceAll(/<br\/>/g, '');
      const ast = parseCss(cleaned);
      if (ast?.stylesheet) sanitizeRuleSet(ast.stylesheet as unknown as CssNode, allowExternalMedia, tally);
      return `<style>${stringifyCss(ast)}</style>`;
    } catch (error) {
      tally.cssError = true;
      return `CSS ERROR: ${String(error)}`;
    }
  });
  return { html, tally };
}

export function notesToHtml(text: string, charName: string, userName: string): string {
  return encodeStyleTags(getConverter().makeHtml(substituteMacros(text, charName, userName)));
}
