import type { FontStyle, LayoutVariant, StyleVariant } from "./types";

export type DeckFx = "parallax" | "snap" | "kinetic" | "dolly" | "sequence";

/**
 * A Look sets the whole deck in one click: font collection, where the palette
 * comes from (the hero still, or a preset), layout, Present Live transition
 * and image overlay. Everything it sets stays editable afterwards.
 */
export type DeckLook = {
  id: string;
  name: string;
  tagline: string;
  fontStyle: FontStyle;
  palette: "image" | StyleVariant;
  layout: LayoutVariant;
  fx: DeckFx;
  overlay: number;
};

export const DECK_LOOKS: DeckLook[] = [
  {
    id: "prestige",
    name: "Prestige Drama",
    tagline: "Italic serif, graded to your stills",
    fontStyle: "editorial",
    palette: "image",
    layout: "editorial",
    fx: "dolly",
    overlay: 62,
  },
  {
    id: "noir",
    name: "Noir Thriller",
    tagline: "Trailer caps, low-key contrast",
    fontStyle: "condensed",
    palette: "noir",
    layout: "editorial",
    fx: "snap",
    overlay: 74,
  },
  {
    id: "blockbuster",
    name: "Blockbuster",
    tagline: "One-sheet headlines, big push-ins",
    fontStyle: "poster",
    palette: "image",
    layout: "editorial",
    fx: "kinetic",
    overlay: 68,
  },
  {
    id: "music-video",
    name: "Music Video",
    tagline: "Neon palette, collage grids",
    fontStyle: "neo-grotesk",
    palette: "neon",
    layout: "collage",
    fx: "kinetic",
    overlay: 52,
  },
  {
    id: "arthouse",
    name: "Indie Arthouse",
    tagline: "Quiet type, the image does the talking",
    fontStyle: "minimal",
    palette: "image",
    layout: "collage",
    fx: "parallax",
    overlay: 38,
  },
  {
    id: "luxury",
    name: "Luxury Spot",
    tagline: "Spaced serif caps, soft neutrals",
    fontStyle: "luxe",
    palette: "minimal",
    layout: "editorial",
    fx: "dolly",
    overlay: 48,
  },
  {
    id: "commercial",
    name: "Commercial Board",
    tagline: "Loud contrast, action graphics",
    fontStyle: "brutalist",
    palette: "bold",
    layout: "collage",
    fx: "snap",
    overlay: 40,
  },
  {
    id: "documentary",
    name: "Documentary",
    tagline: "Broadsheet headlines, reveal by reveal",
    fontStyle: "newspaper",
    palette: "image",
    layout: "editorial",
    fx: "sequence",
    overlay: 46,
  },
  {
    id: "swiss",
    name: "Swiss Editorial",
    tagline: "Tight grotesk, clean grid",
    fontStyle: "swiss",
    palette: "cinematic",
    layout: "collage",
    fx: "parallax",
    overlay: 50,
  },
  {
    id: "couture",
    name: "Couture",
    tagline: "High-contrast didone, graded to your stills",
    fontStyle: "didone",
    palette: "image",
    layout: "editorial",
    fx: "sequence",
    overlay: 56,
  },
];

export function lookMatches(
  look: DeckLook,
  state: {
    fontStyle: FontStyle;
    paletteSource: string;
    layoutVariant: LayoutVariant;
    scrollFx: DeckFx;
  },
) {
  return (
    look.fontStyle === state.fontStyle &&
    look.palette === state.paletteSource &&
    look.layout === state.layoutVariant &&
    look.fx === state.scrollFx
  );
}
