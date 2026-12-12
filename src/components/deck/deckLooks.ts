import type { FontStyle, LayoutVariant, StyleVariant, TitleStyle } from "./types";

export type DeckFx = "parallax" | "snap" | "kinetic" | "dolly" | "sequence";

/**
 * A Look sets the whole deck in one click: font trio, title slide style, where
 * the palette comes from (the hero still, or a preset), slide layout, Present
 * Live transition and image overlay. Everything it sets stays editable.
 */
export type DeckLook = {
  id: string;
  name: string;
  tagline: string;
  fontStyle: FontStyle;
  title: TitleStyle;
  palette: "image" | StyleVariant;
  layout: LayoutVariant;
  fx: DeckFx;
  overlay: number;
};

export const DECK_LOOKS: DeckLook[] = [
  {
    id: "prestige",
    name: "Prestige Drama",
    tagline: "Italic serif over a full-bleed still",
    fontStyle: "editorial",
    title: "bleed",
    palette: "image",
    layout: "editorial",
    fx: "dolly",
    overlay: 62,
  },
  {
    id: "blockbuster",
    name: "Blockbuster",
    tagline: "Letterboxed one-sheet caps",
    fontStyle: "headline",
    title: "poster",
    palette: "image",
    layout: "editorial",
    fx: "kinetic",
    overlay: 68,
  },
  {
    id: "noir",
    name: "Noir Thriller",
    tagline: "Condensed caps in a hard frame",
    fontStyle: "dossier",
    title: "framed",
    palette: "noir",
    layout: "editorial",
    fx: "snap",
    overlay: 74,
  },
  {
    id: "festival",
    name: "Festival Credits",
    tagline: "Billing-block title, graded to your stills",
    fontStyle: "gazette",
    title: "credits",
    palette: "image",
    layout: "editorial",
    fx: "sequence",
    overlay: 58,
  },
  {
    id: "music-video",
    name: "Music Video",
    tagline: "Outlined repeat title, neon grids",
    fontStyle: "studio",
    title: "outline",
    palette: "neon",
    layout: "collage",
    fx: "kinetic",
    overlay: 52,
  },
  {
    id: "sci-fi",
    name: "Sci-Fi",
    tagline: "Italic tech caps, outlined echo",
    fontStyle: "beacon",
    title: "outline",
    palette: "cinematic",
    layout: "collage",
    fx: "kinetic",
    overlay: 60,
  },
  {
    id: "arthouse",
    name: "Indie Arthouse",
    tagline: "Quiet type, framed still",
    fontStyle: "minimal",
    title: "framed",
    palette: "image",
    layout: "collage",
    fx: "parallax",
    overlay: 38,
  },
  {
    id: "luxury",
    name: "Luxury Spot",
    tagline: "Spaced serif caps, soft neutrals",
    fontStyle: "gazette",
    title: "poster",
    palette: "minimal",
    layout: "editorial",
    fx: "dolly",
    overlay: 48,
  },
  {
    id: "couture",
    name: "Couture",
    tagline: "Display serif billing block",
    fontStyle: "classic",
    title: "credits",
    palette: "image",
    layout: "editorial",
    fx: "sequence",
    overlay: 56,
  },
  {
    id: "commercial",
    name: "Commercial Board",
    tagline: "Heavy caps, split layout",
    fontStyle: "brutalist",
    title: "split",
    palette: "bold",
    layout: "collage",
    fx: "snap",
    overlay: 40,
  },
  {
    id: "documentary",
    name: "Documentary",
    tagline: "Broadsheet headline, split layout",
    fontStyle: "newspaper",
    title: "split",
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
    title: "split",
    palette: "cinematic",
    layout: "collage",
    fx: "parallax",
    overlay: 50,
  },
  {
    id: "treatment",
    name: "Film Treatment",
    tagline: "Spaced caps chapter title over a dark still",
    fontStyle: "minimal",
    title: "chapter",
    palette: "image",
    layout: "editorial",
    fx: "dolly",
    overlay: 58,
  },
  {
    id: "red-room",
    name: "Red Room",
    tagline: "Red monochrome still, corner labels",
    fontStyle: "agency",
    title: "corners",
    palette: "crimson",
    layout: "editorial",
    fx: "parallax",
    overlay: 44,
  },
  {
    id: "acid-grid",
    name: "Acid Grid",
    tagline: "Condensed caps in black tiles on acid green",
    fontStyle: "impact",
    title: "grid",
    palette: "acid",
    layout: "collage",
    fx: "snap",
    overlay: 40,
  },
  {
    id: "blaze",
    name: "Blaze",
    tagline: "Sportswear caps, black and orange",
    fontStyle: "headline",
    title: "grid",
    palette: "blaze",
    layout: "collage",
    fx: "kinetic",
    overlay: 50,
  },
  {
    id: "gallery",
    name: "Gallery Spread",
    tagline: "Title spread across the page, small still",
    fontStyle: "swiss",
    title: "spread",
    palette: "minimal",
    layout: "editorial",
    fx: "parallax",
    overlay: 40,
  },
];

export function lookMatches(
  look: DeckLook,
  state: {
    fontStyle: FontStyle;
    titleStyle: TitleStyle;
    paletteSource: string;
    layoutVariant: LayoutVariant;
    scrollFx: DeckFx;
  },
) {
  return (
    look.fontStyle === state.fontStyle &&
    look.title === state.titleStyle &&
    look.palette === state.paletteSource &&
    look.layout === state.layoutVariant &&
    look.fx === state.scrollFx
  );
}
