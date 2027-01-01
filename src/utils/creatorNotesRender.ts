import createDOMPurify, { type Config, type DOMPurify } from 'dompurify';
import { NotesTooComplexError, runNotesJobHere, type RunNotesJob } from './creatorNotesJobs';
import { SILLYTAVERN_NOTES_ID } from './creatorNotesText';

/** Up to a second of work. One wrapper around megabytes of embedded images stays well under it. */
const MAX_UNWRAP_COST = 30_000_000;

export interface SillyTavernRenderOptions {
  charName: string;
  userName?: string;
  allowExternalMedia?: boolean;
}

export interface SillyTavernRenderResult {
  /** Wrapped in `<div id="creator_notes_spoiler">`, the element ST scopes styles to. */
  bodyContent: string;
  notices: string[];
}

let purifier: DOMPurify | null = null;

let removedMedia = 0;
let unwrapCost = 0;
let externalMediaAllowed = false;

function isExternalUrl(url: string): boolean {
  return (url.indexOf('://') > 0 || url.indexOf('//') === 0) && !url.startsWith(window.location.origin);
}

function getPurifier(): DOMPurify {
  if (purifier) return purifier;
  const instance = createDOMPurify(window);

  instance.addHook('afterSanitizeAttributes', (node) => {
    if ('target' in node) {
      node.setAttribute('target', '_blank');
      node.setAttribute('rel', 'noopener');
    }
  });

  instance.addHook('uponSanitizeAttribute', (_node, data) => {
    if (data.attrName !== 'class' || !data.attrValue) return;
    data.attrValue = data.attrValue
      .split(' ')
      .map((v) => (v.startsWith('fa-') || v.startsWith('note-') || v === 'monospace' ? v : `custom-${v}`))
      .join(' ');
  });

  instance.addHook('uponSanitizeElement', (node, data) => {
    // DOMPurify copies everything inside each tag it removes, so nesting them multiplies the work.
    if (node instanceof Element && !data.allowedTags[data.tagName]) {
      unwrapCost += node.innerHTML.length + node.getElementsByTagName('*').length * 100;
      if (unwrapCost > MAX_UNWRAP_COST) throw new NotesTooComplexError();
    }

    if (node instanceof HTMLUnknownElement) {
      node.innerHTML = node.innerHTML.trim();
      const candidates: Text[] = [];
      const walker = node.ownerDocument.createTreeWalker(node, NodeFilter.SHOW_TEXT);
      while (walker.nextNode()) {
        const textNode = walker.currentNode as Text;
        if (!textNode.data.includes('\n')) continue;
        if (textNode.parentElement?.closest('pre')) continue;
        candidates.push(textNode);
      }
      for (const textNode of candidates) {
        const parts = textNode.data.split('\n');
        const frag = node.ownerDocument.createDocumentFragment();
        parts.forEach((part, idx) => {
          if (part.length) frag.appendChild(node.ownerDocument.createTextNode(part));
          if (idx < parts.length - 1) frag.appendChild(node.ownerDocument.createElement('br'));
        });
        textNode.replaceWith(frag);
      }
    }

    if (externalMediaAllowed || !(node instanceof Element)) return;

    switch (node.tagName) {
      case 'AUDIO':
      case 'VIDEO':
      case 'SOURCE':
      case 'TRACK':
      case 'EMBED':
      case 'OBJECT':
      case 'IMG': {
        const src = node.getAttribute('src');
        const data = node.getAttribute('data');
        const srcset = node.getAttribute('srcset');
        let blocked = false;
        if (srcset) {
          blocked = srcset.split(',').some((entry) => isExternalUrl(entry.trim().split(' ')[0]));
        }
        if (!blocked && src && isExternalUrl(src)) blocked = true;
        if (!blocked && data && isExternalUrl(data)) blocked = true;
        if (blocked) {
          node.remove();
          removedMedia++;
        }
        break;
      }
    }
  });

  purifier = instance;
  return instance;
}

function describeRemoved(removed: DOMPurify['removed']): string | null {
  const names = new Set<string>();
  for (const item of removed) {
    if ('attribute' in item && item.attribute) {
      names.add(item.attribute.name);
    } else if ('element' in item && item.element instanceof Element) {
      names.add(`<${item.element.tagName.toLowerCase()}>`);
    }
  }
  return names.size > 0 ? `Removed: ${[...names].join(', ')}` : null;
}

const BLANK_EDGE_TAGS = new Set(['BR', 'TITLE', 'META', 'LINK']);

function isBlankEdge(el: Element): boolean {
  if (el.tagName === 'BR') return true;
  if (el.tagName !== 'P') return false;
  return [...el.childNodes].every((node) =>
    node instanceof Element ? BLANK_EDGE_TAGS.has(node.tagName) : !node.textContent?.trim(),
  );
}

/**
 * ST turns each line of a full-page wrapper (`<!DOCTYPE>`, `<html>`, `<head>`, `<body>`)
 * into a `<br>`, leaving blank lines above and below the notes. The preview hides them on
 * purpose (the user's call), even though ST shows them.
 */
function trimBlankEdges(html: string): string {
  const template = document.createElement('template');
  template.innerHTML = html;
  const blocks = () => [...template.content.children].filter((el) => el.tagName !== 'STYLE');
  for (const el of blocks()) {
    if (!isBlankEdge(el)) break;
    el.remove();
  }
  for (const el of blocks().reverse()) {
    if (!isBlankEdge(el)) break;
    el.remove();
  }
  return template.innerHTML;
}

/**
 * Mirrors SillyTavern's `formatCreatorNotes` (public/scripts/chats.js): macros, showdown,
 * DOMPurify with ST's hooks, then `<style>` selectors scoped to `#creator_notes_spoiler`
 * with classes renamed to `custom-*`. Keep its quirks; matching ST is the point.
 */
export async function renderCreatorNotesLikeSillyTavern(
  text: string,
  { charName, userName = 'User', allowExternalMedia = false }: SillyTavernRenderOptions,
  run: RunNotesJob = runNotesJobHere,
): Promise<SillyTavernRenderResult> {
  if (!text) return { bodyContent: '', notices: [] };

  const dirty = await run('toHtml', text, charName, userName);

  removedMedia = 0;
  unwrapCost = 0;
  externalMediaAllowed = allowExternalMedia;
  const purify = getPurifier();
  const config: Config = {
    RETURN_DOM: false,
    RETURN_DOM_FRAGMENT: false,
    RETURN_TRUSTED_TYPE: false,
    ADD_TAGS: ['custom-style'],
  };
  const clean = purify.sanitize(dirty, config) as string;
  const removed = describeRemoved(purify.removed);
  const mediaHidden = removedMedia > 0;

  const { html, tally } = await run('scopeStyles', clean, allowExternalMedia);

  const notices: string[] = [];
  if (tally.pageSelectors) notices.push(':root, html, and body styles won’t apply');
  if (tally.removedImports > 0) notices.push('@import removed');
  if (mediaHidden) notices.push('Remote images and media hidden');
  if (tally.removedCssUrls > 0) notices.push('Styles with remote URLs removed');
  if (tally.commentInRule) notices.push('Comments inside CSS rules break the style block');
  else if (tally.cssError) notices.push('CSS error: a style block shows as text');
  if (removed) notices.push(removed);
  return { bodyContent: `<div id="${SILLYTAVERN_NOTES_ID}">${trimBlankEdges(html)}</div>`, notices };
}
