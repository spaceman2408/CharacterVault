import { labeledName } from '../../../utils/vaultLabel';

const NAME_MAX = 80;

export function flat(text: string, max = NAME_MAX): string {
  const line = text.replace(/\s+/g, ' ').trim();
  return line.length > max ? `${line.slice(0, max - 1)}…` : line;
}

/** For matching: no case, no accents. */
export function fold(text: string): string {
  return text.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
}

export function sameName(a: string, b: string): boolean {
  return a.trim().toLowerCase() === b.trim().toLowerCase();
}

export function itemName(item: { name: string; vaultLabel?: string }): string {
  return flat(labeledName(item)) || '(unnamed)';
}
