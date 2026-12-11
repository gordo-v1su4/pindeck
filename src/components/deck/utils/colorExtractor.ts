import { extractColorsFromImage } from '../../../lib/colorExtraction';
import type { ColorPalette } from '../types';

function rgbToHex(r: number, g: number, b: number): string {
  return '#' + [r, g, b].map(x => {
    const hex = x.toString(16);
    return hex.length === 1 ? '0' + hex : hex;
  }).join('');
}

function adjustBrightness(hex: string, percent: number): string {
  const num = parseInt(hex.replace('#', ''), 16);
  const amt = Math.round(2.55 * percent);
  const R = Math.min(255, Math.max(0, (num >> 16) + amt));
  const G = Math.min(255, Math.max(0, ((num >> 8) & 0x00FF) + amt));
  const B = Math.min(255, Math.max(0, (num & 0x0000FF) + amt));
  return rgbToHex(R, G, B);
}

function getLuminance(hex: string): number {
  const rgb = parseInt(hex.replace('#', ''), 16);
  const r = (rgb >> 16) & 0xff;
  const g = (rgb >> 8) & 0xff;
  const b = (rgb >> 0) & 0xff;
  return (0.299 * r + 0.587 * g + 0.114 * b) / 255;
}

function clampChannel(value: number): number {
  return Math.max(0, Math.min(255, value));
}

function mix(hexA: string, hexB: string, amount = 0.5): string {
  const a = parseInt(hexA.replace('#', ''), 16);
  const b = parseInt(hexB.replace('#', ''), 16);
  const channels = [16, 8, 0].map((shift) => {
    const start = (a >> shift) & 0xff;
    const end = (b >> shift) & 0xff;
    return clampChannel(Math.round(start + (end - start) * amount));
  });
  return rgbToHex(channels[0], channels[1], channels[2]);
}

function normalizeHex(hex: string): string {
  let h = hex.trim();
  if (!h.startsWith("#")) h = `#${h}`;
  if (h.length === 4 && /^#[0-9a-f]{3}$/i.test(h)) {
    const r = h[1];
    const g = h[2];
    const b = h[3];
    h = `#${r}${r}${g}${g}${b}${b}`;
  }
  return /^#[0-9a-f]{6}$/i.test(h) ? h : "#888888";
}

function toPalette(partial: Omit<ColorPalette, "dark" | "light">): ColorPalette {
  return {
    ...partial,
    dark: partial.background,
    light: partial.text,
  };
}

function hexToRgb(hex: string): [number, number, number] {
  const num = parseInt(hex.replace('#', ''), 16);
  return [(num >> 16) & 0xff, (num >> 8) & 0xff, num & 0xff];
}

/** WCAG relative luminance (0–1). */
function relativeLuminance(hex: string): number {
  const [r, g, b] = hexToRgb(hex).map((channel) => {
    const c = channel / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function contrastRatio(a: string, b: string): number {
  const la = relativeLuminance(a);
  const lb = relativeLuminance(b);
  return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05);
}

/** HSL saturation × a mid-lightness bonus: how "signature" a color reads. */
function vividness(hex: string): number {
  const [r, g, b] = hexToRgb(hex).map((c) => c / 255);
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const lightness = (max + min) / 2;
  if (max === min) return 0;
  const saturation =
    lightness > 0.5 ? (max - min) / (2 - max - min) : (max - min) / (max + min);
  return saturation * (1 - Math.abs(lightness - 0.55));
}

/** Push `fg` toward `toward` until it reaches `minRatio` against `bg`. */
function ensureContrast(
  fg: string,
  bg: string,
  minRatio: number,
  toward = '#ffffff',
): string {
  let color = fg;
  for (let step = 0; step < 12 && contrastRatio(color, bg) < minRatio; step += 1) {
    color = mix(color, toward, 0.18);
  }
  return color;
}

/** Darken until the color can sit behind light type as a slide background. */
function ensureDark(hex: string, maxLuminance: number): string {
  let color = hex;
  for (let step = 0; step < 16 && relativeLuminance(color) > maxLuminance; step += 1) {
    color = mix(color, '#000000', 0.2);
  }
  return color;
}

/**
 * Map dominance-ordered dominant hex swatches → full deck palette.
 *
 * Primary/secondary/tertiary keep the image's color mass. The accent is the
 * most vivid dominant (the still's "signature" color), lifted until it reads
 * on the slide background. Background and surface are tinted darks from the
 * image so slides feel graded to the reference instead of flat black.
 */
export function paletteFromDominantHexes(raw: string[]): ColorPalette {
  const hexColors = raw.map(normalizeHex).filter((h) => /^#[0-9a-f]{6}$/i.test(h));
  if (hexColors.length < 3) {
    throw new Error("paletteFromDominantHexes needs at least 3 colors");
  }

  const sortedByLuminance = [...hexColors].sort(
    (a, b) => getLuminance(a) - getLuminance(b),
  );

  /** Pad to five dominants — same order Pindeck stores on `images.colors`. */
  const slots = hexColors.slice(0, 5);
  while (slots.length < 5) {
    slots.push(slots[slots.length - 1]);
  }

  const [primary, secondary, tertiary] = [slots[0], slots[1], slots[3]];

  const background = ensureDark(
    mix(sortedByLuminance[0], '#050506', 0.55),
    0.012,
  );
  const surface = ensureDark(mix(background, secondary, 0.22), 0.035);

  const signature =
    [...hexColors].sort((a, b) => vividness(b) - vividness(a))[0] ?? slots[2];
  const accent = ensureContrast(
    vividness(signature) > 0.12 ? signature : slots[2],
    background,
    4.5,
  );

  const text = ensureContrast(
    mix(sortedByLuminance[sortedByLuminance.length - 1], '#f6f4ef', 0.7),
    background,
    12,
  );
  const muted = ensureContrast(mix(text, accent, 0.28), background, 6);
  const border = mix(secondary, text, 0.38);

  return toPalette({
    primary,
    secondary,
    accent,
    tertiary,
    background,
    surface,
    text,
    muted,
    border,
  });
}

export async function extractColors(imageUrl: string): Promise<ColorPalette> {
  const hexColors = await extractColorsFromImage(imageUrl);
  if (!hexColors || hexColors.length < 3) {
    throw new Error("Could not extract enough colors");
  }
  return paletteFromDominantHexes(hexColors);
}

export const defaultColors: ColorPalette = {
  primary: '#d2dc64',
  secondary: '#283228',
  accent: '#fff996',
  tertiary: '#b4be78',
  background: '#0a0a0b',
  surface: '#121214',
  text: '#f0f5dc',
  muted: '#cad2aa',
  border: '#6a7438',
  dark: '#0a0a0b',
  light: '#f0f5dc',
};
