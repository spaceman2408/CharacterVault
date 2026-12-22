export interface CoverPalette {
  top: string;
  low: string;
  glow: string;
  far: string;
  mid: string;
  near: string;
  light: string;
  cover: string;
}

const PALETTES: CoverPalette[] = [
  { top: '#1b1747', low: '#6d4bd1', glow: '#f6dfb0', far: '#5a3fb0', mid: '#3d2c86', near: '#271c5c', light: '#ffd98a', cover: '#e0a03a' },
  { top: '#06283a', low: '#1f8a8a', glow: '#d9f7e8', far: '#1d7577', mid: '#115457', near: '#0a3a40', light: '#ffe08a', cover: '#d9694c' },
  { top: '#2e1026', low: '#d0563f', glow: '#ffe2a8', far: '#a63d42', mid: '#752a3c', near: '#471a2e', light: '#ffd27a', cover: '#2f73b5' },
  { top: '#0d2a20', low: '#5c9b5a', glow: '#f4efb8', far: '#3f7d4e', mid: '#285c3e', near: '#163d2b', light: '#ffe28a', cover: '#a8503a' },
  { top: '#0a1836', low: '#2f6fc4', glow: '#e4efff', far: '#2b5da3', mid: '#1d4178', near: '#122a52', light: '#ffd98a', cover: '#8257e0' },
  { top: '#35123f', low: '#d46a9a', glow: '#ffe6dc', far: '#a84c85', mid: '#74346a', near: '#481f4a', light: '#ffe08a', cover: '#2a8f86' },
];

function hash(text: string): number {
  let value = 2166136261;
  for (let i = 0; i < text.length; i++) value = Math.imul(value ^ text.charCodeAt(i), 16777619);
  return (value ^ (value >>> 15)) >>> 0;
}

/** Picks a scene and palette from an id, so an item keeps its cover for life. */
export function pickCover<T>(id: string, scenes: readonly T[]): { Scene: T; palette: CoverPalette; skyId: string } {
  const pick = hash(id) % (scenes.length * PALETTES.length);
  const index = Math.floor(pick / scenes.length);
  return { Scene: scenes[pick % scenes.length], palette: PALETTES[index], skyId: `cover-sky-${index}` };
}
