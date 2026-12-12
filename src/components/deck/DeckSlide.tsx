import type { CSSProperties, ReactNode } from "react";
import type { BlockData, ColorPalette, FontStyle, LayoutVariant } from "./types";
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

/** Display-heading style that never clips its longest word. */
function displayType(
  t: TypographyCollection,
  text: string,
  maxCqw: number,
  columnCqw: number,
): CSSProperties {
  const longestWord = text
    .split(/\s+/)
    .reduce((longest, word) => Math.max(longest, word.length), 1);
  const caseFactor = t.displayCase === "uppercase" ? 1 : 0.86;
  const fitted = columnCqw / (longestWord * t.widthFactor * caseFactor);
  return {
    fontFamily: t.display,
    fontWeight: t.displayWeight,
    textTransform: t.displayCase,
    letterSpacing: t.displayTracking,
    fontStyle: t.displayItalic ? "italic" : "normal",
    lineHeight: t.displayLeading,
    fontSize: `${Math.min(maxCqw, fitted).toFixed(2)}cqw`,
  };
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
  layoutVariant,
  overlayStrength,
  referenceImages,
  selected = false,
  editable = false,
  onSelect,
  className,
}: DeckSlideProps) {
  const t = getTypographyCollection(fontStyle);
  const accent = colors.accent || colors.primary || "#d2dc64";
  const text = colors.text || "#ebe7de";
  const muted = colors.muted || "rgba(255,255,255,0.6)";
  const background = colors.background || "#050506";
  const surface = colors.surface || "#111114";
  const overlay = Math.max(0.15, Math.min(0.88, overlayStrength / 100));
  const alt = layoutVariant === "collage" || block.layout === "B";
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

  const body: CSSProperties = { fontSize: "1.5cqw", lineHeight: 1.6 };
  const lead: CSSProperties = { fontSize: "2.1cqw", lineHeight: 1.45 };

  const content = (() => {
    switch (block.type) {
      case "hero": {
        const heading = block.title || title || "Untitled";
        if (alt) {
          return (
            <div className="grid h-full grid-cols-[1fr_1.15fr]">
              <div className="flex flex-col justify-between p-[5.5cqw]">
                <Label color={accent} font={t.mono}>
                  {title || "Pindeck"}
                </Label>
                <div>
                  <h1 style={displayType(t, heading, 9, 36)}>{heading}</h1>
                  <div
                    className="my-[2.4cqw] h-[0.25cqw] w-[7cqw]"
                    style={{ backgroundColor: accent }}
                  />
                  <p style={{ ...body, color: muted }} className="max-w-[34cqw]">
                    {block.content}
                  </p>
                </div>
                <Label color={muted} font={t.mono}>
                  {pad(total)} sections
                </Label>
              </div>
              <div className="relative overflow-hidden">
                <SlideImage src={img} className="scale-[1.02]" />
                <div
                  className="absolute inset-0"
                  style={{
                    background: `linear-gradient(90deg, ${background} 0%, transparent 28%)`,
                  }}
                />
              </div>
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
            <div className="absolute inset-0 flex flex-col justify-end p-[5.5cqw]">
              <Label color={accent} font={t.mono} className="mb-[2cqw]">
                {title || "Pindeck"} · Pitch deck
              </Label>
              <h1
                className="max-w-[84cqw] text-balance"
                style={displayType(t, heading, 12.5, 76)}
              >
                {heading}
              </h1>
              <p
                className="mt-[2cqw] max-w-[52cqw]"
                style={{ ...lead, color: muted, fontFamily: t.serif, fontStyle: "italic" }}
              >
                {block.content}
              </p>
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
                  style={{ fontFamily: t.serif, fontSize: "3.6cqw", lineHeight: 1.2 }}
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
                style={{ fontFamily: t.serif, fontSize: "3.3cqw", lineHeight: 1.18 }}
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
            <p className="mt-[2cqw] max-w-[72cqw]" style={{ ...body, color: muted }}>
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
                <h2 style={displayType(t, name, 9, 42)}>{name}</h2>
                <p className="mt-[2.4cqw]" style={{ ...body, color: muted }}>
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
              <h2 style={displayType(t, name, 8, 44)}>{name}</h2>
              <div className="my-[2.4cqw] h-[0.25cqw] w-[6cqw]" style={{ backgroundColor: accent }} />
              <p style={{ ...body, color: muted }}>{block.content}</p>
            </div>
          </div>
        );
      }

      case "story":
      case "motif": {
        const set = stills(referenceImages, index, 4);
        const quoteFamily = block.type === "story" ? t.serif : t.display;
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
                <p style={{ fontFamily: quoteFamily, fontSize: "2.6cqw", lineHeight: 1.22 }}>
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
                style={{ fontFamily: quoteFamily, fontSize: "2.9cqw", lineHeight: 1.18 }}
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
                <p className="text-balance" style={displayType(t, statement, 5.4, 56)}>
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
              <p className="mx-auto max-w-[78cqw] text-balance" style={displayType(t, statement, 6, 74)}>
                {statement}
              </p>
            </div>
          </div>
        );
      }

      case "closing": {
        const statement = block.content || "Thank you";
        return (
          <div className="relative flex h-full items-center justify-center overflow-hidden text-center">
            <SlideImage src={img} className="absolute inset-0 opacity-50" />
            <div
              className="absolute inset-0"
              style={{ backgroundColor: background, opacity: 0.45 + overlay * 0.4 }}
            />
            <div className="relative z-10 px-[6cqw]">
              <h2 className="text-balance" style={displayType(t, statement, 7.5, 82)}>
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

      case "divider":
        return (
          <div className="flex h-full flex-col justify-center px-[7cqw]">
            <Label color={accent} font={t.mono} className="mb-[2cqw]">
              Chapter {pad(index + 1)}
            </Label>
            <h2 style={displayType(t, block.title || "Chapter", 9, 80)}>
              {block.title}
            </h2>
            <div className="mt-[3cqw] h-[0.25cqw] w-full" style={{ backgroundColor: `${tint(text, 13)}` }}>
              <div className="h-full w-[18cqw]" style={{ backgroundColor: accent }} />
            </div>
          </div>
        );

      default:
        return (
          <div className="flex h-full flex-col justify-center px-[7cqw]">
            <Label color={accent} font={t.mono} className="mb-[2cqw]">
              {label}
            </Label>
            <h2 style={displayType(t, block.title, 7, 80)}>{block.title}</h2>
            <p className="mt-[2.4cqw] max-w-[64cqw]" style={{ ...body, color: muted }}>
              {block.content}
            </p>
          </div>
        );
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
