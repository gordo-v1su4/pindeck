import type { FontStyle } from "./types";

/**
 * Font collections for decks. One source of truth for the composer picker,
 * the slide renderer (editor, Present Live, PDF) and the Google Fonts load.
 *
 * Every collection pairs a display face with a body face, plus a serif for
 * quotes and a mono for labels, and says how its display face should be set
 * (weight, case, tracking, italic). `widthFactor` is the average glyph width
 * of the display face in ems, used to keep the longest word from clipping.
 */
export type TypographyCollection = {
  id: FontStyle;
  name: string;
  detail: string;
  mood: string;
  display: string;
  body: string;
  serif: string;
  mono: string;
  displayWeight: number;
  displayCase: "uppercase" | "none";
  displayTracking: string;
  displayItalic: boolean;
  displayLeading: number;
  widthFactor: number;
  bodyWeight: number;
  /** Google Fonts css2 `family=` values this collection needs. */
  google: string[];
};

const MONO_DEFAULT = '"JetBrains Mono", ui-monospace, monospace';

export const TYPOGRAPHY_COLLECTIONS: TypographyCollection[] = [
  {
    id: "agency",
    name: "Agency",
    detail: "Schibsted Grotesk + Karla",
    mood: "Confident studio grotesk",
    display: '"Schibsted Grotesk", sans-serif',
    body: '"Karla", sans-serif',
    serif: '"Playfair Display", serif',
    mono: MONO_DEFAULT,
    displayWeight: 800,
    displayCase: "uppercase",
    displayTracking: "-0.06em",
    displayItalic: false,
    displayLeading: 0.86,
    widthFactor: 0.66,
    bodyWeight: 500,
    google: ["Schibsted+Grotesk:wght@400;500;700;800;900", "Karla:wght@400;500;600"],
  },
  {
    id: "poster",
    name: "Poster",
    detail: "Anton + Work Sans",
    mood: "Tall one-sheet headlines",
    display: '"Anton", sans-serif',
    body: '"Work Sans", sans-serif',
    serif: '"Playfair Display", serif',
    mono: MONO_DEFAULT,
    displayWeight: 400,
    displayCase: "uppercase",
    displayTracking: "-0.01em",
    displayItalic: false,
    displayLeading: 0.9,
    widthFactor: 0.46,
    bodyWeight: 400,
    google: ["Anton", "Work+Sans:wght@300;400;500;600"],
  },
  {
    id: "condensed",
    name: "Condensed",
    detail: "Bebas Neue + Barlow",
    mood: "Trailer-card caps",
    display: '"Bebas Neue", sans-serif',
    body: '"Barlow", sans-serif',
    serif: '"Libre Caslon Text", serif',
    mono: MONO_DEFAULT,
    displayWeight: 400,
    displayCase: "uppercase",
    displayTracking: "0.01em",
    displayItalic: false,
    displayLeading: 0.88,
    widthFactor: 0.42,
    bodyWeight: 400,
    google: ["Bebas+Neue", "Barlow:wght@300;400;500;600", "Libre+Caslon+Text:ital@0;1"],
  },
  {
    id: "editorial",
    name: "Editorial",
    detail: "Playfair + Source Serif",
    mood: "Magazine feature",
    display: '"Playfair Display", serif',
    body: '"Source Serif 4", serif',
    serif: '"Playfair Display", serif',
    mono: MONO_DEFAULT,
    displayWeight: 800,
    displayCase: "none",
    displayTracking: "-0.035em",
    displayItalic: true,
    displayLeading: 0.92,
    widthFactor: 0.56,
    bodyWeight: 400,
    google: [
      "Playfair+Display:ital,wght@0,400;0,700;0,900;1,400;1,700;1,900",
      "Source+Serif+4:ital,wght@0,300;0,400;0,600;1,400",
    ],
  },
  {
    id: "luxe",
    name: "Luxe",
    detail: "Cormorant + Montserrat",
    mood: "Fashion and luxury",
    display: '"Cormorant Garamond", serif',
    body: '"Montserrat", sans-serif',
    serif: '"Cormorant Garamond", serif',
    mono: MONO_DEFAULT,
    displayWeight: 500,
    displayCase: "uppercase",
    displayTracking: "0.04em",
    displayItalic: false,
    displayLeading: 0.95,
    widthFactor: 0.66,
    bodyWeight: 400,
    google: [
      "Cormorant+Garamond:ital,wght@0,400;0,500;0,600;1,400;1,500",
      "Montserrat:wght@300;400;500;600",
    ],
  },
  {
    id: "didone",
    name: "Didone",
    detail: "Bodoni Moda + Manrope",
    mood: "High-contrast prestige",
    display: '"Bodoni Moda", serif',
    body: '"Manrope", sans-serif',
    serif: '"Bodoni Moda", serif',
    mono: MONO_DEFAULT,
    displayWeight: 700,
    displayCase: "none",
    displayTracking: "-0.03em",
    displayItalic: false,
    displayLeading: 0.9,
    widthFactor: 0.58,
    bodyWeight: 400,
    google: ["Bodoni+Moda:ital,wght@0,400;0,700;0,900;1,400;1,700", "Manrope:wght@300;400;500;600"],
  },
  {
    id: "swiss",
    name: "Swiss",
    detail: "Inter Tight + Inter",
    mood: "Clean International Style",
    display: '"Inter Tight", sans-serif',
    body: '"Inter", sans-serif',
    serif: '"Source Serif 4", serif',
    mono: MONO_DEFAULT,
    displayWeight: 700,
    displayCase: "none",
    displayTracking: "-0.055em",
    displayItalic: false,
    displayLeading: 0.9,
    widthFactor: 0.55,
    bodyWeight: 400,
    google: ["Inter+Tight:wght@400;600;700;800", "Inter:wght@300;400;500;700"],
  },
  {
    id: "neo-grotesk",
    name: "Neo Grotesk",
    detail: "Space Grotesk + Space Mono",
    mood: "Tech and music video",
    display: '"Space Grotesk", sans-serif',
    body: '"Space Grotesk", sans-serif',
    serif: '"Space Grotesk", sans-serif',
    mono: '"Space Mono", ui-monospace, monospace',
    displayWeight: 700,
    displayCase: "uppercase",
    displayTracking: "-0.045em",
    displayItalic: false,
    displayLeading: 0.88,
    widthFactor: 0.64,
    bodyWeight: 400,
    google: ["Space+Grotesk:wght@300;400;500;700", "Space+Mono:wght@400;700"],
  },
  {
    id: "brutalist",
    name: "Brutalist",
    detail: "Archivo Black + Archivo",
    mood: "Loud and heavy",
    display: '"Archivo Black", sans-serif',
    body: '"Archivo", sans-serif',
    serif: '"Playfair Display", serif',
    mono: MONO_DEFAULT,
    displayWeight: 400,
    displayCase: "uppercase",
    displayTracking: "-0.05em",
    displayItalic: false,
    displayLeading: 0.84,
    widthFactor: 0.74,
    bodyWeight: 500,
    google: ["Archivo+Black", "Archivo:wght@400;500;600;700"],
  },
  {
    id: "newspaper",
    name: "Newspaper",
    detail: "Playfair + DM Sans",
    mood: "Broadsheet headline",
    display: '"Playfair Display", serif',
    body: '"DM Sans", sans-serif',
    serif: '"Playfair Display", serif',
    mono: MONO_DEFAULT,
    displayWeight: 900,
    displayCase: "none",
    displayTracking: "-0.03em",
    displayItalic: false,
    displayLeading: 0.94,
    widthFactor: 0.58,
    bodyWeight: 400,
    google: ["DM+Sans:wght@400;500;700"],
  },
  {
    id: "technical",
    name: "Technical",
    detail: "IBM Plex Sans + Mono",
    mood: "Spec sheet precision",
    display: '"IBM Plex Sans", sans-serif',
    body: '"IBM Plex Sans", sans-serif',
    serif: '"IBM Plex Serif", serif',
    mono: '"IBM Plex Mono", ui-monospace, monospace',
    displayWeight: 300,
    displayCase: "uppercase",
    displayTracking: "-0.04em",
    displayItalic: false,
    displayLeading: 0.9,
    widthFactor: 0.62,
    bodyWeight: 400,
    google: [
      "IBM+Plex+Sans:wght@300;400;500;600;700",
      "IBM+Plex+Serif:ital,wght@0,400;1,400",
      "IBM+Plex+Mono:wght@400;500",
    ],
  },
  {
    id: "ibm-plex",
    name: "IBM Plex Bold",
    detail: "Plex Sans + Plex Mono",
    mood: "Engineered and direct",
    display: '"IBM Plex Sans", sans-serif',
    body: '"IBM Plex Sans", sans-serif',
    serif: '"IBM Plex Serif", serif',
    mono: '"IBM Plex Mono", ui-monospace, monospace',
    displayWeight: 700,
    displayCase: "uppercase",
    displayTracking: "-0.04em",
    displayItalic: false,
    displayLeading: 0.88,
    widthFactor: 0.66,
    bodyWeight: 400,
    google: [],
  },
  {
    id: "modern-clean",
    name: "Modern",
    detail: "Inter, light",
    mood: "Quiet product deck",
    display: '"Inter", sans-serif',
    body: '"Inter", sans-serif',
    serif: '"Source Serif 4", serif',
    mono: MONO_DEFAULT,
    displayWeight: 200,
    displayCase: "uppercase",
    displayTracking: "-0.04em",
    displayItalic: false,
    displayLeading: 0.92,
    widthFactor: 0.62,
    bodyWeight: 300,
    google: ["Inter:wght@200;300;400;500;700"],
  },
  {
    id: "minimal",
    name: "Minimal",
    detail: "Geist + Geist Mono",
    mood: "Product-minimal",
    display: '"Geist", sans-serif',
    body: '"Geist", sans-serif',
    serif: '"Source Serif 4", serif',
    mono: '"Geist Mono", ui-monospace, monospace',
    displayWeight: 500,
    displayCase: "none",
    displayTracking: "-0.05em",
    displayItalic: false,
    displayLeading: 0.92,
    widthFactor: 0.58,
    bodyWeight: 400,
    google: ["Geist:wght@300;400;500;600;700", "Geist+Mono:wght@400;500"],
  },
  {
    id: "playful",
    name: "Playful",
    detail: "Quicksand + Cabin",
    mood: "Warm and round",
    display: '"Quicksand", sans-serif',
    body: '"Cabin", sans-serif',
    serif: '"Playfair Display", serif',
    mono: MONO_DEFAULT,
    displayWeight: 700,
    displayCase: "none",
    displayTracking: "-0.03em",
    displayItalic: false,
    displayLeading: 0.9,
    widthFactor: 0.6,
    bodyWeight: 500,
    google: ["Quicksand:wght@400;500;600;700", "Cabin:wght@400;500;600"],
  },
];

export const FONT_STYLE_IDS = TYPOGRAPHY_COLLECTIONS.map(
  (collection) => collection.id,
);

export function getTypographyCollection(id: string | undefined) {
  return (
    TYPOGRAPHY_COLLECTIONS.find((collection) => collection.id === id) ??
    TYPOGRAPHY_COLLECTIONS[0]
  );
}

/** One stylesheet for every collection, plus the shared mono. */
export const DECK_GOOGLE_FONTS_URL = (() => {
  const families = new Set<string>(["JetBrains+Mono:wght@400;500"]);
  for (const collection of TYPOGRAPHY_COLLECTIONS) {
    for (const family of collection.google) families.add(family);
  }
  const query = Array.from(families)
    .map((family) => `family=${family}`)
    .join("&");
  return `https://fonts.googleapis.com/css2?${query}&display=swap`;
})();

/** Add the deck font stylesheet once per page. */
export function ensureDeckFonts() {
  if (typeof document === "undefined") return;
  if (document.getElementById("deck-builder-fonts-v2")) return;
  const link = document.createElement("link");
  link.id = "deck-builder-fonts-v2";
  link.rel = "stylesheet";
  link.href = DECK_GOOGLE_FONTS_URL;
  document.head.appendChild(link);
}
