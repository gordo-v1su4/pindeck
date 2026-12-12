import { useSyncExternalStore } from "react";
import type { CSSProperties, ReactNode } from "react";
import type { BlockData, ColorPalette, FontStyle, LayoutVariant, TitleStyle } from "./types";
import { getTypographyCollection } from "./deckTypography";
import type { TypographyCollection } from "./deckTypography";
import { cn } from "./utils/cn";

/**
 * One deck slide. The same component renders the editor canvas, the Look
 * thumbnails, Present Live and the PDF, so all four always match.
 *
 * Every size is in `cqw` (container width) units, so a slide looks identical
 * at 140px wide in a thumbnail and at 1920px in a presentation.
 */
export type DeckSlideTheme = {
  title: string;
  colors: ColorPalette;
  fontStyle: FontStyle;
  layoutVariant: LayoutVariant;
  overlayStrength: number;
  referenceImages: string[];
};

type DeckSlideProps = DeckSlideTheme & {
  block: BlockData;
  index: number;
  total: number;
  selected?: boolean;
  editable?: boolean;
  onSelect?: (blockId: string) => void;
  className?: string;
};

function imageAt(images: string[], index: number): string | null {
  if (images.length === 0) return null;
  return images[((index % images.length) + images.length) % images.length] ?? null;
}

function stills(images: string[], start: number, count: number) {
  return Array.from({ length: count }, (_, offset) => imageAt(images, start + offset));
}

/** Color at `percent` opacity; works for hex, rgb() or any CSS color. */
function tint(color: string, percent: number) {
  return `color-mix(in srgb, ${color} ${percent}%, transparent)`;
}

function pad(value: number) {
  return String(value).padStart(2, "0");
}

type FontSpec = {
  family: string;
  weight: number;
  italic: boolean;
  /** Letter spacing in em, added per character. */
  trackingEm: number;
  uppercase: boolean;
  /** Average glyph width in em, used until the font can be measured. */
  fallbackEm: number;
};

let measureContext: CanvasRenderingContext2D | null | undefined;
const measureCache = new Map<string, number>();

/**
 * Width of `word` in em in the given font. Measured with a canvas once the
 * font has loaded (and cached), estimated from `fallbackEm` before that.
 */
function wordEm(word: string, spec: FontSpec): number {
  const text = spec.uppercase ? word.toUpperCase() : word;
  const tracking = spec.trackingEm * text.length;
  if (typeof document === "undefined") {
    return text.length * spec.fallbackEm + tracking;
  }
  const font = `${spec.italic ? "italic " : ""}${spec.weight} 100px ${spec.family}`;
  const key = `${font}|${text}`;
  const cached = measureCache.get(key);
  if (cached !== undefined) return cached + tracking;
  if (measureContext === undefined) {
    measureContext = document.createElement("canvas").getContext("2d");
  }
  const loaded = document.fonts?.check?.(font) ?? false;
  if (!measureContext || !loaded) {
    // Estimate generously so text never overflows before the font arrives.
    const capsWide = /[A-Z]/.test(text) && text === text.toUpperCase() ? 1.18 : 1;
    return text.length * spec.fallbackEm * capsWide + tracking;
  }
  measureContext.font = font;
  const em = measureContext.measureText(text).width / 100;
  measureCache.set(key, em);
  return em + tracking;
}

/** Lines `words` wrap to in a line `lineEm` wide. */
function wrapLines(widths: number[], spaceEm: number, lineEm: number) {
  if (widths.length === 0) return 1;
  let lines = 1;
  let used = 0;
  for (const width of widths) {
    const need = used === 0 ? width : used + spaceEm + width;
    if (need <= lineEm || used === 0) {
      used = need;
    } else {
      lines += 1;
      used = width;
    }
  }
  return lines;
}

/**
 * Largest size (in cqw) at which `text` fits a `widthCqw` by `heightCqw` box:
 * no word wider than the column and no more lines than the height holds.
 */
function fitSize(
  text: string,
  spec: FontSpec,
  maxCqw: number,
  widthCqw: number,
  heightCqw: number,
  leading: number,
  minCqw = 1,
  maxLines = Number.POSITIVE_INFINITY,
) {
  const words = text.split(/\s+/).filter(Boolean);
  const widths = words.map((word) => wordEm(word, spec));
  const spaceEm = 0.28 + spec.trackingEm;
  const longest = Math.max(0.5, ...widths);
  // 4% headroom for kerning and rendering differences.
  let size = Math.min(maxCqw, (widthCqw * 0.96) / longest);
  while (size > minCqw) {
    const lines = wrapLines(widths, spaceEm, (widthCqw * 0.96) / size);
    if (lines <= maxLines && lines * size * leading <= heightCqw) break;
    size *= 0.95;
  }
  return Math.max(minCqw, size);
}

/** Heading style in the collection's display treatment, sized to its box. */
function displayType(
  t: TypographyCollection,
  text: string,
  maxCqw: number,
  widthCqw: number,
  heightCqw = 56,
  maxLines?: number,
  /** Per-style overrides; the size is still measured with them applied. */
  over: { trackingEm?: number; uppercase?: boolean; leading?: number } = {},
): CSSProperties {
  const trackingEm = over.trackingEm ?? (Number.parseFloat(t.displayTracking) || 0);
  const uppercase = over.uppercase ?? t.displayCase === "uppercase";
  const leading = over.leading ?? t.displayLeading;
  const spec: FontSpec = {
    family: t.display,
    weight: t.displayWeight,
    italic: t.displayItalic,
    trackingEm,
    uppercase,
    fallbackEm: t.widthFactor,
  };
  return {
    fontFamily: t.display,
    fontWeight: t.displayWeight,
    textTransform: uppercase ? "uppercase" : t.displayCase,
    letterSpacing: `${trackingEm}em`,
    fontStyle: t.displayItalic ? "italic" : "normal",
    lineHeight: leading,
    fontSize: `${fitSize(text, spec, maxCqw, widthCqw, heightCqw, leading, 1.6, maxLines).toFixed(2)}cqw`,
  };
}

/** Body or quote copy sized so it never runs past its box. */
function copyType(
  text: string,
  baseCqw: number,
  widthCqw: number,
  heightCqw: number,
  leading: number,
  family?: string,
  italic = false,
  weight = 400,
): CSSProperties {
  const spec: FontSpec = {
    family: family ?? "system-ui, sans-serif",
    weight,
    italic,
    trackingEm: 0,
    uppercase: false,
    fallbackEm: 0.52,
  };
  return {
    fontFamily: family,
    fontStyle: italic ? "italic" : undefined,
    lineHeight: leading,
    overflowWrap: "break-word",
    fontSize: `${fitSize(text, spec, baseCqw, widthCqw, heightCqw, leading, 0.95).toFixed(2)}cqw`,
  };
}

/** Re-render slides when web fonts finish loading, so sizes use real widths. */
function useFontsVersion() {
  return useSyncExternalStore(
    subscribeFonts,
    () => fontsVersion,
    () => 0,
  );
}

let fontsVersion = 0;
function subscribeFonts(onChange: () => void) {
  if (typeof document === "undefined" || !document.fonts) return () => {};
  const handle = () => {
    fontsVersion += 1;
    onChange();
  };
  document.fonts.addEventListener("loadingdone", handle);
  return () => document.fonts.removeEventListener("loadingdone", handle);
}

function SlideImage({
  src,
  className,
  style,
}: {
  src: string | null;
  className?: string;
  style?: CSSProperties;
}) {
  if (!src) {
    return (
      <div
        className={cn("h-full w-full bg-[color:var(--deck-surface)]", className)}
        style={style}
      />
    );
  }
  return (
    <img
      src={src}
      alt=""
      draggable={false}
      className={cn("h-full w-full object-cover", className)}
      style={style}
    />
  );
}

function Label({
  children,
  color,
  font,
  className,
}: {
  children: ReactNode;
  color: string;
  font: string;
  className?: string;
}) {
  return (
    <span
      className={cn("block uppercase", className)}
      style={{
        color,
        fontFamily: font,
        fontSize: "1.2cqw",
        letterSpacing: "0.24em",
      }}
    >
      {children}
    </span>
  );
}

export function DeckSlide({
  block,
  index,
  total,
  title,
  colors,
  fontStyle,
  overlayStrength,
  referenceImages,
  selected = false,
  editable = false,
  onSelect,
  className,
}: DeckSlideProps) {
  useFontsVersion();
  const t = getTypographyCollection(fontStyle);
  const accent = colors.accent || colors.primary || "#d2dc64";
  const text = colors.text || "#ebe7de";
  const muted = colors.muted || "rgba(255,255,255,0.6)";
  const background = colors.background || "#050506";
  const surface = colors.surface || "#111114";
  const overlay = Math.max(0.15, Math.min(0.88, overlayStrength / 100));
  const alt = block.layout === "B";
  const img = imageAt(referenceImages, index);
  const label = `${pad(index + 1)} / ${block.title}`;

  const frameStyle = {
    containerType: "inline-size",
    backgroundColor: background,
    color: text,
    fontFamily: t.body,
    fontWeight: t.bodyWeight,
    "--deck-bg": background,
    "--deck-surface": surface,
    "--deck-text": text,
    "--deck-accent": accent,
  } as CSSProperties;


  const content = (() => {
    switch (block.type) {
      case "hero": {
        const heading = block.title || title || "Untitled";
        const kicker = title || "Pindeck";
        const style: TitleStyle =
          block.titleStyle ?? (block.layout === "B" ? "split" : "bleed");
        const copy = block.content;

        if (style === "split") {
          return (
            <div className="grid h-full grid-cols-[1fr_1.15fr]">
              <div className="flex min-w-0 flex-col justify-between p-[5cqw]">
                <Label color={accent} font={t.mono}>
                  {kicker}
                </Label>
                <div className="min-w-0">
                  <h1 style={displayType(t, heading, 9, 36, 26)}>{heading}</h1>
                  <div
                    className="my-[2.2cqw] h-[0.25cqw] w-[7cqw]"
                    style={{ backgroundColor: accent }}
                  />
                  {copy ? (
                    <p style={{ ...copyType(copy, 1.6, 34, 9, 1.55, t.body), color: muted }}>
                      {copy}
                    </p>
                  ) : null}
                </div>
                <Label color={muted} font={t.mono}>
                  {pad(total)} sections
                </Label>
              </div>
              <div className="relative overflow-hidden">
                <SlideImage src={img} className="scale-[1.02]" />
                <div
                  className="absolute inset-0"
                  style={{ background: `linear-gradient(90deg, ${background} 0%, transparent 28%)` }}
                />
              </div>
            </div>
          );
        }

        if (style === "poster") {
          return (
            <div className="relative h-full">
              <SlideImage src={img} className="absolute inset-0 scale-[1.06]" />
              <div
                className="absolute inset-0"
                style={{ backgroundColor: background, opacity: 0.25 + overlay * 0.55 }}
              />
              <div className="absolute inset-x-0 top-0 h-[6.5cqw]" style={{ backgroundColor: background }} />
              <div className="absolute inset-x-0 bottom-0 h-[6.5cqw]" style={{ backgroundColor: background }} />
              <div className="absolute inset-0 flex flex-col items-center justify-center px-[6cqw] text-center">
                <Label color={accent} font={t.mono} className="mb-[2.4cqw] tracking-[0.5em]">
                  {kicker}
                </Label>
                <h1 className="text-balance" style={displayType(t, heading, 15, 84, 30)}>
                  {heading}
                </h1>
                {copy ? (
                  <p
                    className="mt-[2.4cqw] max-w-[58cqw]"
                    style={{ ...copyType(copy, 1.7, 58, 6, 1.45, t.quote, t.quoteItalic), color: muted }}
                  >
                    {copy}
                  </p>
                ) : null}
              </div>
              <div
                className="absolute inset-x-0 bottom-[1.8cqw] flex justify-center gap-[3cqw] uppercase"
                style={{ fontFamily: t.mono, fontSize: "0.95cqw", letterSpacing: "0.3em", color: muted }}
              >
                <span>{pad(total)} sections</span>
                <span style={{ color: accent }}>●</span>
                <span>Pitch deck</span>
              </div>
            </div>
          );
        }

        if (style === "framed") {
          return (
            <div className="relative h-full p-[3.2cqw]">
              <div
                className="relative h-full overflow-hidden"
                style={{ boxShadow: `0 0 0 0.25cqw ${tint(text, 22)}` }}
              >
                <SlideImage src={img} />
                <div
                  className="absolute inset-0"
                  style={{
                    background: `linear-gradient(0deg, ${background} 0%, ${tint(background, 40)} 38%, transparent 70%)`,
                    opacity: 0.4 + overlay * 0.6,
                  }}
                />
                <div className="absolute bottom-[3.5cqw] left-[4cqw] right-[24cqw]">
                  <h1 style={displayType(t, heading, 10, 66, 22)}>{heading}</h1>
                  {copy ? (
                    <p
                      className="mt-[1.6cqw]"
                      style={{ ...copyType(copy, 1.6, 50, 6, 1.5, t.body), color: muted }}
                    >
                      {copy}
                    </p>
                  ) : null}
                </div>
                <div
                  className="absolute bottom-[3.5cqw] right-[4cqw] text-right uppercase"
                  style={{ fontFamily: t.mono, fontSize: "1cqw", letterSpacing: "0.22em", color: muted, lineHeight: 1.8 }}
                >
                  <span className="block" style={{ color: accent }}>
                    {kicker}
                  </span>
                  <span className="block">{pad(total)} sections</span>
                </div>
              </div>
              <span
                className="absolute left-[3.2cqw] top-[1.1cqw] uppercase"
                style={{ fontFamily: t.mono, fontSize: "0.9cqw", letterSpacing: "0.3em", color: muted }}
              >
                Pitch deck
              </span>
            </div>
          );
        }

        if (style === "credits") {
          return (
            <div className="relative h-full">
              <SlideImage src={img} className="absolute inset-0 scale-[1.03]" />
              <div
                className="absolute inset-0"
                style={{
                  background: `linear-gradient(180deg, transparent 20%, ${tint(background, 70)} 55%, ${background} 82%)`,
                  opacity: 0.45 + overlay * 0.55,
                }}
              />
              <div className="absolute inset-x-0 bottom-[3cqw] flex flex-col items-center px-[8cqw] text-center">
                <span
                  className="mb-[1.6cqw] uppercase"
                  style={{ fontFamily: t.body, fontSize: "1.3cqw", letterSpacing: "0.42em", color: muted }}
                >
                  {kicker} presents
                </span>
                <h1 className="text-balance" style={displayType(t, heading, 11, 80, 18)}>
                  {heading}
                </h1>
                <div className="my-[1.8cqw] h-[0.2cqw] w-[10cqw]" style={{ backgroundColor: accent }} />
                <p
                  className="max-w-[70cqw] uppercase"
                  style={{
                    ...copyType(copy || `${pad(total)} sections`, 1.05, 70, 4, 1.6, t.display),
                    letterSpacing: "0.18em",
                    color: tint(text, 72),
                    fontStyle: "normal",
                  }}
                >
                  {copy || `${pad(total)} sections`}
                </p>
              </div>
            </div>
          );
        }

        if (style === "chapter") {
          return (
            <div className="relative h-full overflow-hidden">
              <SlideImage src={img} className="absolute inset-0 scale-[1.03]" />
              <div
                className="absolute inset-0"
                style={{ backgroundColor: background, opacity: 0.3 + overlay * 0.5 }}
              />
              <div className="absolute inset-0 flex flex-col items-center justify-center px-[8cqw] text-center">
                <span
                  className="mb-[1.4cqw] uppercase"
                  style={{ fontFamily: t.body, fontSize: "1.35cqw", letterSpacing: "0.62em", color: muted }}
                >
                  {kicker}
                </span>
                <h1
                  className="text-balance"
                  style={displayType(t, heading, 9.5, 84, 22, 2, { trackingEm: 0.22, uppercase: true, leading: 1.05 })}
                >
                  {heading}
                </h1>
                {copy ? (
                  <p
                    className="mt-[2.2cqw] max-w-[54cqw]"
                    style={{ ...copyType(copy, 1.45, 54, 6, 1.6, t.body), color: tint(text, 78) }}
                  >
                    {copy}
                  </p>
                ) : null}
              </div>
              <span
                className="absolute bottom-[2.6cqw] left-[3.4cqw] uppercase"
                style={{ fontFamily: t.mono, fontSize: "0.95cqw", letterSpacing: "0.3em", color: muted }}
              >
                Pitch deck
              </span>
              <span
                className="absolute bottom-[2.4cqw] right-[3.4cqw] uppercase"
                style={{ fontFamily: t.display, fontSize: "1.5cqw", fontWeight: 700, letterSpacing: "0.04em", color: text }}
              >
                {pad(total)}
              </span>
            </div>
          );
        }

        if (style === "corners") {
          const corner = { fontFamily: t.mono, fontSize: "0.95cqw", letterSpacing: "0.22em", color: text, lineHeight: 1.5 };
          return (
            <div className="relative h-full p-[3cqw]" style={{ backgroundColor: tint(accent, 18) }}>
              <div className="relative h-full overflow-hidden" style={{ backgroundColor: background }}>
                <SlideImage
                  src={img}
                  className="absolute inset-0"
                  style={{ filter: "grayscale(1) contrast(1.15)" }}
                />
                <div
                  className="absolute inset-0"
                  style={{ backgroundColor: accent, mixBlendMode: "multiply", opacity: 0.6 + overlay * 0.3 }}
                />
                <div
                  className="absolute inset-0"
                  style={{ backgroundColor: background, opacity: overlay * 0.3 }}
                />
                <div className="absolute inset-0 flex flex-col items-center justify-center px-[12cqw] text-center">
                  <h1 className="text-balance" style={displayType(t, heading, 8.5, 64, 22, 3)}>
                    {heading}
                  </h1>
                  {copy ? (
                    <p
                      className="mt-[1.6cqw] max-w-[46cqw]"
                      style={{ ...copyType(copy, 1.9, 46, 6, 1.3, t.quote, true), color: tint(text, 85) }}
                    >
                      {copy}
                    </p>
                  ) : null}
                </div>
                <span className="absolute left-[2.6cqw] top-[2.2cqw] uppercase" style={corner}>
                  {kicker}
                </span>
                <span className="absolute right-[2.6cqw] top-[2.2cqw] text-right uppercase" style={corner}>
                  Treatment
                </span>
                <span className="absolute bottom-[2.2cqw] left-[2.6cqw] uppercase" style={corner}>
                  {pad(total)} sections
                </span>
                <span className="absolute bottom-[2.2cqw] right-[2.6cqw] text-right uppercase" style={corner}>
                  {pad(index + 1)} / {pad(total)}
                </span>
              </div>
            </div>
          );
        }

        if (style === "spread") {
          const words = heading.split(/\s+/).filter(Boolean);
          const rowCount = words.length <= 2 ? 1 : words.length <= 5 ? 2 : 3;
          const perRow = Math.ceil(words.length / rowCount);
          const rows = Array.from({ length: rowCount }, (_, row) =>
            words.slice(row * perRow, row * perRow + perRow),
          ).filter((row) => row.length > 0);
          const longestRow = rows.reduce(
            (best, row) => (row.join(" ").length > best.length ? row.join(" ") : best),
            "",
          );
          const rowType = displayType(t, longestRow, 8, 62, 30 / rows.length, 1);
          return (
            <div className="relative flex h-full flex-col px-[4cqw] pb-[3cqw] pt-[2.6cqw]">
              <div
                className="flex justify-between uppercase"
                style={{ fontFamily: t.mono, fontSize: "0.95cqw", letterSpacing: "0.26em", color: muted }}
              >
                <span>{kicker}</span>
                <span>Pitch deck</span>
                <span style={{ color: accent }}>{pad(total)} sections</span>
              </div>
              <div className="mt-[3cqw]">
                {rows.map((row, rowIndex) => (
                  <div
                    key={rowIndex}
                    className={cn("flex whitespace-nowrap", row.length > 1 ? "justify-between" : "justify-center")}
                    style={rowType}
                  >
                    {row.map((word, wordIndex) => (
                      <span key={wordIndex}>{word}</span>
                    ))}
                  </div>
                ))}
              </div>
              <div className="relative mx-auto mt-auto aspect-[16/10] w-[24cqw] overflow-hidden">
                <SlideImage src={img} className="absolute inset-0" />
              </div>
              {copy ? (
                <p
                  className="absolute bottom-[3cqw] left-[4cqw] max-w-[26cqw]"
                  style={{ ...copyType(copy, 1.2, 26, 8, 1.5, t.body), color: muted }}
                >
                  {copy}
                </p>
              ) : null}
            </div>
          );
        }

        if (style === "grid") {
          const tile = { backgroundColor: background, boxShadow: `inset 0 0 0 0.12cqw ${tint(text, 14)}` };
          return (
            <div className="h-full p-[2.2cqw]" style={{ backgroundColor: accent }}>
              <div className="grid h-full grid-cols-[1.15fr_1fr] grid-rows-[1fr_0.5fr] gap-[1.2cqw]">
                <div className="flex min-w-0 flex-col justify-between p-[2.6cqw]" style={tile}>
                  <Label color={accent} font={t.mono}>
                    01 / {kicker}
                  </Label>
                  <h1 style={displayType(t, heading, 11, 44, 24, 3)}>{heading}</h1>
                </div>
                <div className="relative overflow-hidden" style={tile}>
                  <SlideImage src={img} className="absolute inset-0" />
                </div>
                <div className="flex min-w-0 flex-col justify-between p-[2.2cqw]" style={tile}>
                  <Label color={muted} font={t.mono}>
                    Pitch deck
                  </Label>
                  {copy ? (
                    <p style={{ ...copyType(copy, 1.3, 44, 5, 1.45, t.body), color: muted }}>{copy}</p>
                  ) : null}
                </div>
                <div className="flex items-end justify-between p-[2.2cqw]" style={tile}>
                  <span
                    style={{ fontFamily: t.display, fontWeight: t.displayWeight, fontSize: "6cqw", lineHeight: 0.85, color: accent }}
                  >
                    {pad(total)}
                  </span>
                  <Label color={muted} font={t.mono} className="text-right">
                    Sections
                  </Label>
                </div>
              </div>
            </div>
          );
        }

        if (style === "outline") {
          return (
            <div className="relative h-full overflow-hidden">
              <SlideImage src={img} className="absolute inset-0" />
              <div
                className="absolute inset-0"
                style={{ backgroundColor: background, opacity: 0.35 + overlay * 0.55 }}
              />
              <div className="absolute inset-0 flex flex-col justify-center px-[5cqw]">
                <Label color={accent} font={t.mono} className="mb-[1.6cqw]">
                  {kicker}
                </Label>
                {[0, 1, 2].map((row) => (
                  <span
                    key={row}
                    aria-hidden={row !== 1}
                    className="block whitespace-nowrap"
                    style={{
                      ...displayType(t, heading, 12, 90, 13, 1),
                      color: row === 1 ? text : "transparent",
                      WebkitTextStroke: row === 1 ? undefined : `0.12cqw ${tint(text, 55)}`,
                      opacity: row === 1 ? 1 : 0.7,
                    }}
                  >
                    {heading}
                  </span>
                ))}
                {copy ? (
                  <p
                    className="mt-[2cqw] max-w-[50cqw]"
                    style={{ ...copyType(copy, 1.6, 50, 6, 1.5, t.body), color: muted }}
                  >
                    {copy}
                  </p>
                ) : null}
              </div>
              <span
                className="absolute bottom-0 left-0 h-[0.6cqw] w-full"
                style={{ backgroundColor: accent }}
              />
            </div>
          );
        }

        return (
          <div className="relative h-full">
            <SlideImage src={img} className="absolute inset-0 scale-[1.04]" />
            <div
              className="absolute inset-0"
              style={{
                background: `linear-gradient(180deg, rgba(0,0,0,${overlay * 0.5}) 0%, rgba(0,0,0,0.05) 42%, ${background} 100%)`,
                opacity: 0.35 + overlay * 0.65,
              }}
            />
            <div className="absolute inset-0 flex flex-col justify-end p-[5cqw]">
              <Label color={accent} font={t.mono} className="mb-[1.8cqw]">
                {kicker} · Pitch deck
              </Label>
              <h1 className="max-w-[84cqw] text-balance" style={displayType(t, heading, 12.5, 80, 26)}>
                {heading}
              </h1>
              {copy ? (
                <p
                  className="mt-[1.8cqw] max-w-[52cqw]"
                  style={{ ...copyType(copy, 2, 52, 8, 1.42, t.quote, t.quoteItalic), color: muted }}
                >
                  {copy}
                </p>
              ) : null}
            </div>
            {(["left-[2cqw] top-[2cqw] border-l border-t", "right-[2cqw] top-[2cqw] border-r border-t", "bottom-[2cqw] left-[2cqw] border-b border-l", "bottom-[2cqw] right-[2cqw] border-b border-r"] as const).map(
              (position) => (
                <span
                  key={position}
                  className={cn("absolute h-[2cqw] w-[2cqw]", position)}
                  style={{ borderColor: `${tint(text, 33)}` }}
                />
              ),
            )}
          </div>
        );
      }

      case "logline": {
        if (alt) {
          return (
            <div className="relative flex h-full items-center justify-center text-center">
              <SlideImage src={img} className="absolute inset-0 blur-[0.6cqw] scale-110 opacity-40" />
              <div className="absolute inset-0" style={{ backgroundColor: `${tint(background, 80)}` }} />
              <div className="relative max-w-[70cqw]">
                <Label color={accent} font={t.mono} className="mb-[3cqw]">
                  {label}
                </Label>
                <blockquote
                  className="text-balance"
                  style={copyType(block.content, 3.6, 70, 34, 1.2, t.quote, t.quoteItalic)}
                >
                  “{block.content}”
                </blockquote>
              </div>
            </div>
          );
        }
        return (
          <div className="grid h-full grid-cols-[0.95fr_1.55fr]">
            <div className="relative overflow-hidden" style={{ backgroundColor: accent }}>
              <SlideImage src={img} className="absolute inset-0 opacity-75 mix-blend-multiply" />
              <span
                className="absolute bottom-[4cqw] left-[4cqw]"
                style={{
                  ...displayType(t, "L/01", 11, 30),
                  color: "rgba(0,0,0,0.82)",
                }}
              >
                {pad(index + 1)}
              </span>
            </div>
            <div className="flex flex-col justify-center px-[6cqw]">
              <Label color={accent} font={t.mono} className="mb-[3cqw]">
                {label}
              </Label>
              <blockquote
                className="text-balance"
                style={copyType(block.content, 3.3, 48, 38, 1.18, t.quote, t.quoteItalic)}
              >
                “{block.content}”
              </blockquote>
            </div>
          </div>
        );
      }

      case "world":
      case "tone": {
        const set = stills(referenceImages, index, alt ? 5 : 6);
        return (
          <div className="flex h-full flex-col p-[3.5cqw]">
            <div className="mb-[2.2cqw] flex items-center gap-[2cqw]">
              <Label color={accent} font={t.mono}>
                {label}
              </Label>
              <span className="h-px flex-1" style={{ backgroundColor: `${tint(text, 13)}` }} />
              {[colors.primary, colors.secondary, colors.accent, colors.tertiary].map(
                (swatch, swatchIndex) => (
                  <span
                    key={`${swatch}-${swatchIndex}`}
                    className="h-[1.6cqw] w-[1.6cqw] rounded-full"
                    style={{ backgroundColor: swatch, boxShadow: `inset 0 0 0 1px ${tint(text, 13)}` }}
                  />
                ),
              )}
            </div>
            <div
              className={cn(
                "grid min-h-0 flex-1 gap-[0.8cqw]",
                alt ? "grid-cols-4 grid-rows-2" : "grid-cols-3 grid-rows-2",
              )}
            >
              {set.map((src, stillIndex) => (
                <div
                  key={stillIndex}
                  className={cn(
                    "relative min-h-0 overflow-hidden bg-[color:var(--deck-surface)]",
                    alt && stillIndex === 0 && "col-span-2 row-span-2",
                  )}
                >
                  <SlideImage src={src} />
                  <span
                    className="absolute left-[0.8cqw] top-[0.8cqw] bg-black/55 px-[0.6cqw] py-[0.2cqw]"
                    style={{ fontFamily: t.mono, fontSize: "0.95cqw", color: "#fff" }}
                  >
                    {pad(stillIndex + 1)}
                  </span>
                </div>
              ))}
            </div>
            <p className="mt-[2cqw] max-w-[72cqw]" style={{ ...copyType(block.content, 1.5, 72, 5, 1.55, t.body), color: muted }}>
              {block.content}
            </p>
          </div>
        );
      }

      case "character": {
        const name = block.title || "Character";
        if (alt) {
          return (
            <div className="relative h-full">
              <SlideImage src={img} className="absolute inset-0 grayscale contrast-110" />
              <div
                className="absolute inset-0"
                style={{
                  background: `linear-gradient(90deg, ${background} 8%, ${tint(background, 67)} 40%, transparent 75%)`,
                }}
              />
              <div className="absolute inset-y-0 left-0 flex w-[52cqw] flex-col justify-center px-[6cqw]">
                <Label color={accent} font={t.mono} className="mb-[2cqw]">
                  {label}
                </Label>
                <h2 style={displayType(t, name, 9, 40, 16)}>{name}</h2>
                <p className="mt-[2.4cqw]" style={{ ...copyType(block.content, 1.5, 40, 22, 1.6, t.body), color: muted }}>
                  {block.content}
                </p>
              </div>
            </div>
          );
        }
        return (
          <div className="grid h-full grid-cols-[0.9fr_1.25fr] items-center gap-[6cqw] px-[6cqw] py-[5cqw]">
            <div className="relative aspect-[4/5] max-h-full overflow-hidden bg-[color:var(--deck-surface)]">
              <SlideImage src={img} className="grayscale contrast-110" />
              <span
                className="absolute bottom-0 left-0 h-[0.5cqw] w-full"
                style={{ backgroundColor: accent }}
              />
            </div>
            <div className="min-w-0">
              <Label color={accent} font={t.mono} className="mb-[2cqw]">
                {label}
              </Label>
              <h2 style={displayType(t, name, 8, 44, 14)}>{name}</h2>
              <div className="my-[2.4cqw] h-[0.25cqw] w-[6cqw]" style={{ backgroundColor: accent }} />
              <p style={{ ...copyType(block.content, 1.5, 44, 20, 1.6, t.body), color: muted }}>{block.content}</p>
            </div>
          </div>
        );
      }

      case "story":
      case "motif": {
        const set = stills(referenceImages, index, 4);
        const quoteFamily = block.type === "story" ? t.quote : t.display;
        const quoteItalic = block.type === "story" && t.quoteItalic;
        if (alt) {
          return (
            <div className="grid h-full grid-cols-[1.4fr_1fr]">
              <div className="relative overflow-hidden">
                <SlideImage src={set[0]} />
              </div>
              <div className="flex flex-col justify-center gap-[2.5cqw] px-[5cqw]">
                <Label color={accent} font={t.mono}>
                  {label}
                </Label>
                <p style={copyType(block.content, 2.6, 32, 24, 1.22, quoteFamily, quoteItalic)}>
                  {block.content}
                </p>
                <div className="grid grid-cols-3 gap-[0.6cqw]">
                  {set.slice(1).map((src, stillIndex) => (
                    <div key={stillIndex} className="aspect-video overflow-hidden">
                      <SlideImage src={src} />
                    </div>
                  ))}
                </div>
              </div>
            </div>
          );
        }
        return (
          <div className="grid h-full grid-cols-[0.9fr_1.4fr] items-center gap-[5cqw] px-[5.5cqw] py-[4.5cqw]">
            <div>
              <Label color={accent} font={t.mono} className="mb-[2.4cqw]">
                {label}
              </Label>
              <p
                className="text-balance"
                style={copyType(block.content, 2.9, 32, 38, 1.18, quoteFamily, quoteItalic)}
              >
                {block.content}
              </p>
            </div>
            <div className="grid grid-cols-2 gap-[0.8cqw]">
              {set.map((src, stillIndex) => (
                <div key={stillIndex} className="aspect-video overflow-hidden bg-[color:var(--deck-surface)]">
                  <SlideImage src={src} />
                </div>
              ))}
            </div>
          </div>
        );
      }

      case "theme":
      case "stakes": {
        const statement = block.content || block.title;
        if (alt) {
          const set = stills(referenceImages, index, 3);
          return (
            <div className="grid h-full grid-cols-[1.5fr_1fr]">
              <div className="flex flex-col justify-center border-l-[0.6cqw] px-[6cqw]" style={{ borderColor: accent }}>
                <Label color={accent} font={t.mono} className="mb-[3cqw]">
                  {label}
                </Label>
                <p className="text-balance" style={displayType(t, statement, 5.4, 52, 36)}>
                  {statement}
                </p>
              </div>
              <div className="grid grid-rows-3 gap-[0.6cqw] p-[0.6cqw]">
                {set.map((src, stillIndex) => (
                  <div key={stillIndex} className="min-h-0 overflow-hidden">
                    <SlideImage src={src} />
                  </div>
                ))}
              </div>
            </div>
          );
        }
        return (
          <div className="relative flex h-full items-center justify-center px-[8cqw] text-center">
            <span
              className="absolute left-1/2 top-[3.5cqw] h-[6cqw] w-px"
              style={{ backgroundColor: accent }}
            />
            <div>
              <Label color={accent} font={t.mono} className="mb-[3cqw]">
                {label}
              </Label>
              <p className="mx-auto max-w-[78cqw] text-balance" style={displayType(t, statement, 6, 74, 34)}>
                {statement}
              </p>
            </div>
          </div>
        );
      }

      case "closing": {
        const statement = block.content || "Thank you";
        if (alt) {
          return (
            <div className="grid h-full grid-cols-[1.2fr_1fr]">
              <div className="relative overflow-hidden">
                <SlideImage src={img} />
                <div
                  className="absolute inset-0"
                  style={{ background: `linear-gradient(270deg, ${background} 0%, transparent 35%)` }}
                />
              </div>
              <div className="flex min-w-0 flex-col justify-between p-[5cqw]">
                <Label color={accent} font={t.mono}>
                  {label}
                </Label>
                <h2 style={displayType(t, statement, 7, 36, 30)}>{statement}</h2>
                <div>
                  <div className="mb-[1.6cqw] h-[0.25cqw] w-[6cqw]" style={{ backgroundColor: accent }} />
                  <Label color={muted} font={t.mono}>
                    {title || "Pindeck"}
                  </Label>
                </div>
              </div>
            </div>
          );
        }
        return (
          <div className="relative flex h-full items-center justify-center overflow-hidden text-center">
            <SlideImage src={img} className="absolute inset-0 opacity-50" />
            <div
              className="absolute inset-0"
              style={{ backgroundColor: background, opacity: 0.45 + overlay * 0.4 }}
            />
            <div className="relative z-10 px-[6cqw]">
              <h2 className="text-balance" style={displayType(t, statement, 7.5, 82, 30)}>
                {statement}
              </h2>
              <div className="mx-auto my-[2.6cqw] h-[0.25cqw] w-[6cqw]" style={{ backgroundColor: accent }} />
              <Label color={muted} font={t.mono}>
                {title || "Pindeck"}
              </Label>
            </div>
          </div>
        );
      }

      case "divider": {
        const heading = block.title || "Chapter";
        if (alt) {
          return (
            <div className="relative h-full overflow-hidden">
              <SlideImage src={img} className="absolute inset-0" />
              <div className="absolute inset-0" style={{ backgroundColor: background, opacity: 0.55 + overlay * 0.35 }} />
              <span
                className="absolute -right-[2cqw] top-1/2 -translate-y-1/2 leading-none"
                style={{
                  fontFamily: t.display,
                  fontWeight: t.displayWeight,
                  fontSize: "34cqw",
                  color: "transparent",
                  WebkitTextStroke: `0.15cqw ${tint(accent, 70)}`,
                }}
              >
                {pad(index + 1)}
              </span>
              <div className="absolute bottom-[5cqw] left-[6cqw] right-[40cqw]">
                <Label color={accent} font={t.mono} className="mb-[1.6cqw]">
                  Chapter {pad(index + 1)}
                </Label>
                <h2 style={displayType(t, heading, 8, 54, 20)}>{heading}</h2>
              </div>
            </div>
          );
        }
        return (
          <div className="flex h-full flex-col justify-center px-[7cqw]">
            <Label color={accent} font={t.mono} className="mb-[2cqw]">
              Chapter {pad(index + 1)}
            </Label>
            <h2 style={displayType(t, heading, 9, 80, 24)}>{heading}</h2>
            <div className="mt-[3cqw] h-[0.25cqw] w-full" style={{ backgroundColor: `${tint(text, 13)}` }}>
              <div className="h-full w-[18cqw]" style={{ backgroundColor: accent }} />
            </div>
          </div>
        );
      }

      default: {
        const heading = block.title || "Untitled";
        if (alt) {
          return (
            <div className="grid h-full grid-cols-[1fr_1fr]">
              <div className="flex min-w-0 flex-col justify-center px-[5cqw]">
                <Label color={accent} font={t.mono} className="mb-[2cqw]">
                  {label}
                </Label>
                <h2 style={displayType(t, heading, 6.5, 40, 16)}>{heading}</h2>
                <p className="mt-[2.2cqw]" style={{ ...copyType(block.content, 1.5, 40, 20, 1.6, t.body), color: muted }}>
                  {block.content}
                </p>
              </div>
              <div className="relative overflow-hidden">
                <SlideImage src={img} />
              </div>
            </div>
          );
        }
        return (
          <div className="flex h-full flex-col justify-center px-[7cqw]">
            <Label color={accent} font={t.mono} className="mb-[2cqw]">
              {label}
            </Label>
            <h2 style={displayType(t, heading, 7, 80, 16)}>{heading}</h2>
            <p className="mt-[2.4cqw] max-w-[64cqw]" style={{ ...copyType(block.content, 1.5, 64, 18, 1.6, t.body), color: muted }}>
              {block.content}
            </p>
          </div>
        );
      }
    }
  })();

  return (
    <section
      className={cn(
        "slide-block relative aspect-video w-full overflow-hidden",
        editable && "cursor-pointer",
        className,
      )}
      style={frameStyle}
      onClick={editable && onSelect ? () => onSelect(block.id) : undefined}
      data-selected={editable && selected ? "true" : undefined}
      data-block-type={block.type}
    >
      {content}
      {editable ? (
        <span
          className="pointer-events-none absolute right-[1.6cqw] top-[1.4cqw] z-20 uppercase"
          style={{
            fontFamily: t.mono,
            fontSize: "1cqw",
            letterSpacing: "0.2em",
            color: `${tint(text, 40)}`,
          }}
        >
          {label}
        </span>
      ) : null}
    </section>
  );
}
