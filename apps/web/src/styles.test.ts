import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { CategoryColor } from '@notes/shared';
import { describe, expect, it } from 'vite-plus/test';

const css = readFileSync(join(import.meta.dirname, 'styles.css'), 'utf8');
const darkStart = css.indexOf('prefers-color-scheme: dark');
const themes = { light: css.slice(0, darkStart), dark: css.slice(darkStart) };

function token(theme: string, name: string): string {
  const m = new RegExp(`--${name}:\\s*(#[0-9a-fA-F]{6})`).exec(theme);
  if (!m?.[1]) throw new Error(`missing token --${name}`);
  return m[1];
}
function luminance(hex: string): number {
  const [r = 0, g = 0, b = 0] = [1, 3, 5].map((i) => {
    const c = parseInt(hex.slice(i, i + 2), 16) / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}
function contrast(a: string, b: string): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return ((hi ?? 0) + 0.05) / ((lo ?? 0) + 0.05);
}

describe.each(Object.entries(themes))('category colors, %s theme', (_name, theme) => {
  it.each(CategoryColor.options)('%s: ink on tint ≥ 4.5:1, ink edge on surface ≥ 3:1', (key) => {
    const tint = token(theme, `cat-${key}-tint`);
    const ink = token(theme, `cat-${key}-ink`);
    expect(contrast(ink, tint)).toBeGreaterThanOrEqual(4.5);
    expect(contrast(ink, token(theme, 'surface'))).toBeGreaterThanOrEqual(3);
  });
});

const SURFACES = ['bg', 'surface', 'surface-2', 'surface-hover'];
const on = (inks: string[], fills: string[]) =>
  inks.flatMap((ink) => fills.map((fill): [string, string] => [ink, fill]));

const TEXT_PAIRS: [string, string][] = [
  ...on(['fg', 'muted', 'accent-ink'], SURFACES),
  ...on(['fg', 'accent-ink'], ['accent-soft']),
  ...on(['accent-fg'], ['accent', 'accent-hover']),
  ...on(['marker-fg'], ['marker']),
  ...on(['danger'], ['surface', 'danger-soft']),
];
/** Field edges and focus rings. */
const EDGE_PAIRS = on(['line-strong', 'accent-ink'], ['bg', 'surface', 'surface-2']);

describe.each(Object.entries(themes))('token contrast, %s theme', (_name, theme) => {
  it.each(TEXT_PAIRS)('text --%s on --%s ≥ 4.5:1', (ink, fill) => {
    expect(contrast(token(theme, ink), token(theme, fill))).toBeGreaterThanOrEqual(4.5);
  });

  it.each(EDGE_PAIRS)('edge --%s on --%s ≥ 3:1', (edge, fill) => {
    expect(contrast(token(theme, edge), token(theme, fill))).toBeGreaterThanOrEqual(3);
  });
});

it('loads no font from Google', () => {
  for (const file of ['../index.html', '../vite.config.ts', './styles.css']) {
    const source = readFileSync(join(import.meta.dirname, file), 'utf8');
    expect(source).not.toMatch(/fonts\.(googleapis|gstatic)/);
  }
});
