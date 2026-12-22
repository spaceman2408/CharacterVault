import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { readThemeState, THEMES, withTheme } from '../../src/utils/theme';

const storage = (values: Record<string, string>) => ({ getItem: (key: string) => values[key] ?? null });

function luminance(hex: string): number {
  const [r, g, b] = [1, 3, 5].map((i) => {
    const c = parseInt(hex.slice(i, i + 2), 16) / 255;
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function contrast(a: string, b: string): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

describe('theme state', () => {
  it('keeps the light or dark choice saved before themes existed', () => {
    expect(readThemeState(storage({ theme: 'light' }))).toEqual({ mode: 'light', light: 'light', dark: 'dark' });
    expect(readThemeState(storage({}))).toEqual({ mode: 'dark', light: 'light', dark: 'dark' });
  });

  it('ignores unknown themes and themes of the other mode', () => {
    expect(readThemeState(storage({ 'theme-light': 'forest', 'theme-dark': 'gone' }))).toEqual({
      mode: 'dark', light: 'light', dark: 'dark',
    });
  });

  it('switches mode with the theme and remembers the other one', () => {
    const forest = withTheme({ mode: 'light', light: 'paper', dark: 'dark' }, 'forest');
    expect(forest).toEqual({ mode: 'dark', light: 'paper', dark: 'forest' });
    expect(withTheme(forest, 'gone')).toBe(forest);
  });
});

describe('theme colors', () => {
  const added = THEMES.filter(({ id }) => id !== 'light' && id !== 'dark');
  const index = readFileSync('src/themes/index.css', 'utf8');

  it.each(['light', 'dark'])('%s keeps its hint and roleplay text readable', (id) => {
    const css = readFileSync(`src/themes/${id}.css`, 'utf8');
    const color = (name: string) => css.match(new RegExp(`--${name}: (#[0-9a-f]{6});`))![1];
    for (const bg of ['bg', 'surface', 'muted', 'hover']) {
      expect(contrast(color('fg-subtle'), color(bg)), bg).toBeGreaterThanOrEqual(4.5);
    }
    for (const fg of ['rp-dialogue', 'rp-action']) {
      for (const bg of ['bg', 'surface']) {
        expect(contrast(color(fg), color(bg)), `${fg} on ${bg}`).toBeGreaterThanOrEqual(4.5);
      }
    }
  });

  it.each(added)('$label is readable', ({ id }) => {
    expect(index).toContain(`@import "./${id}.css";`);
    const css = readFileSync(`src/themes/${id}.css`, 'utf8');
    expect(css).toContain(`[data-theme="${id}"]`);
    const colors = Object.fromEntries([...css.matchAll(/--([\w-]+): (#[0-9a-f]{6});/g)].map((m) => [m[1], m[2]]));
    const atLeast = (min: number, fg: string, bg: string) =>
      expect(contrast(colors[fg], colors[bg]), `${fg} on ${bg}`).toBeGreaterThanOrEqual(min);

    for (const bg of ['bg', 'surface', 'muted', 'hover']) {
      atLeast(4.5, 'fg', bg);
      atLeast(4.5, 'fg-muted', bg);
    }
    for (const bg of ['bg', 'surface']) {
      atLeast(4.5, 'fg-subtle', bg);
      for (const fg of ['accent', 'success', 'warning', 'danger', 'rp-dialogue', 'rp-action']) atLeast(4.5, fg, bg);
      for (const fg of Object.keys(colors).filter((key) => key.startsWith('syntax-'))) atLeast(4.5, fg, bg);
    }
    for (const fill of ['accent', 'success', 'warning', 'danger']) atLeast(4.5, `${fill}-fg`, fill);
  });
});
