import type { FontStyle } from "./types";

/**
 * Font trios for decks, taken from fonttrio.xyz (MIT): every collection is a
 * heading face, a body face and a mono face, and all three change when the
 * collection changes. One source of truth for the composer picker, the slide
 * renderer (editor, Present Live, PDF) and the Google Fonts load.
 *
 * Each collection also says how its heading face is set on slides (weight,
 * case, tracking, italic, leading) and where quotes go: the heading face for
 * serif trios, the body face otherwise. `widthFactor` is the average glyph
 * width of the heading face in ems, used to keep headings inside the slide.
 */
export type TypographyCollection = {
  id: FontStyle;
  name: string;
  mood: string;
  display: string;
  body: string;
  mono: string;
  /** Font names as shown in the picker: heading, body, mono. */
  faces: [string, string, string];
  displayWeight: number;
  displayCase: "uppercase" | "none";
  displayTracking: string;
  displayItalic: boolean;
  displayLeading: number;
  widthFactor: number;
  bodyWeight: number;
  quote: string;
  quoteItalic: boolean;
  /** Google Fonts css2 `family=` values this collection needs. */
  google: string[];
};

const serif = (name: string) => `"${name}", Georgia, serif`;
const sans = (name: string) => `"${name}", system-ui, sans-serif`;
const mono = (name: string) => `"${name}", ui-monospace, monospace`;

type Trio = Omit<TypographyCollection, "display" | "body" | "mono" | "quote"> & {
  displayKind: "serif" | "sans";
  bodyKind: "serif" | "sans";
  quoteFrom: "display" | "body";
};

const TRIOS: Trio[] = [
  {
    id: "headline",
    name: "Headline",
    mood: "Bold, impactful one-sheet caps",
    faces: ["Anton", "Work Sans", "Roboto Mono"],
    displayKind: "sans",
    bodyKind: "sans",
    displayWeight: 400,
    displayCase: "uppercase",
    displayTracking: "0em",
    displayItalic: false,
    displayLeading: 0.92,
    widthFactor: 0.46,
    bodyWeight: 400,
    quoteFrom: "body",
    quoteItalic: false,
    google: ["Anton", "Work+Sans:wght@300..700", "Roboto+Mono:wght@400..600"],
  },
  {
    id: "poster",
    name: "Poster",
    mood: "Commanding condensed titles",
    faces: ["Oswald", "Barlow", "Inconsolata"],
    displayKind: "sans",
    bodyKind: "sans",
    displayWeight: 600,
    displayCase: "uppercase",
    displayTracking: "0.01em",
    displayItalic: false,
    displayLeading: 0.95,
    widthFactor: 0.5,
    bodyWeight: 400,
    quoteFrom: "body",
    quoteItalic: false,
    google: ["Oswald:wght@400..700", "Barlow:wght@400;500;600", "Inconsolata:wght@400..600"],
  },
  {
    id: "impact",
    name: "Impact",
    mood: "Trailer-card punch",
    faces: ["Fjalla One", "Josefin Sans", "Fira Code"],
    displayKind: "sans",
    bodyKind: "sans",
    displayWeight: 400,
    displayCase: "uppercase",
    displayTracking: "0.02em",
    displayItalic: false,
    displayLeading: 0.98,
    widthFactor: 0.54,
    bodyWeight: 400,
    quoteFrom: "body",
    quoteItalic: false,
    google: ["Fjalla+One", "Josefin+Sans:wght@300..700", "Fira+Code:wght@400..600"],
  },
  {
    id: "dossier",
    name: "Dossier",
    mood: "Efficient condensed grotesk",
    faces: ["Barlow Condensed", "Barlow", "IBM Plex Mono"],
    displayKind: "sans",
    bodyKind: "sans",
    displayWeight: 700,
    displayCase: "uppercase",
    displayTracking: "-0.01em",
    displayItalic: false,
    displayLeading: 0.9,
    widthFactor: 0.47,
    bodyWeight: 400,
    quoteFrom: "body",
    quoteItalic: false,
    google: [
      "Barlow+Condensed:wght@500;600;700;800",
      "Barlow:wght@400;500;600",
      "IBM+Plex+Mono:wght@400;500",
    ],
  },
  {
    id: "brutalist",
    name: "Brutalist",
    mood: "Raw, loud, heavy",
    faces: ["Archivo Black", "Archivo", "Source Code Pro"],
    displayKind: "sans",
    bodyKind: "sans",
    displayWeight: 400,
    displayCase: "uppercase",
    displayTracking: "-0.04em",
    displayItalic: false,
    displayLeading: 0.88,
    widthFactor: 0.7,
    bodyWeight: 400,
    quoteFrom: "body",
    quoteItalic: false,
    google: ["Archivo+Black", "Archivo:wght@400..700", "Source+Code+Pro:wght@400..600"],
  },
  {
    id: "agency",
    name: "Agency",
    mood: "Confident studio grotesk",
    faces: ["Schibsted Grotesk", "Karla", "Fira Code"],
    displayKind: "sans",
    bodyKind: "sans",
    displayWeight: 800,
    displayCase: "uppercase",
    displayTracking: "-0.05em",
    displayItalic: false,
    displayLeading: 0.88,
    widthFactor: 0.64,
    bodyWeight: 500,
    quoteFrom: "body",
    quoteItalic: false,
    google: ["Schibsted+Grotesk:wght@400..900", "Karla:wght@400..700", "Fira+Code:wght@400..600"],
  },
  {
    id: "editorial",
    name: "Editorial",
    mood: "Elegant, authoritative serif",
    faces: ["Playfair Display", "Source Serif 4", "JetBrains Mono"],
    displayKind: "serif",
    bodyKind: "serif",
    displayWeight: 500,
    displayCase: "none",
    displayTracking: "-0.03em",
    displayItalic: true,
    displayLeading: 0.95,
    widthFactor: 0.5,
    bodyWeight: 400,
    quoteFrom: "display",
    quoteItalic: true,
    google: [
      "Playfair+Display:ital,wght@0,400..900;1,400..900",
      "Source+Serif+4:ital,wght@0,400..700;1,400..700",
      "JetBrains+Mono:wght@400..600",
    ],
  },
  {
    id: "newspaper",
    name: "Newspaper",
    mood: "Broadsheet headline, clean body",
    faces: ["Playfair Display", "DM Sans", "JetBrains Mono"],
    displayKind: "serif",
    bodyKind: "sans",
    displayWeight: 800,
    displayCase: "none",
    displayTracking: "-0.035em",
    displayItalic: false,
    displayLeading: 0.94,
    widthFactor: 0.56,
    bodyWeight: 400,
    quoteFrom: "display",
    quoteItalic: true,
    google: [
      "Playfair+Display:ital,wght@0,400..900;1,400..900",
      "DM+Sans:wght@400..700",
      "JetBrains+Mono:wght@400..600",
    ],
  },
  {
    id: "gazette",
    name: "Gazette",
    mood: "Spaced luxury serif caps",
    faces: ["Cormorant Garamond", "Raleway", "Roboto Mono"],
    displayKind: "serif",
    bodyKind: "sans",
    displayWeight: 500,
    displayCase: "uppercase",
    displayTracking: "0.08em",
    displayItalic: false,
    displayLeading: 1,
    widthFactor: 0.7,
    bodyWeight: 400,
    quoteFrom: "display",
    quoteItalic: true,
    google: [
      "Cormorant+Garamond:ital,wght@0,400;0,500;0,600;0,700;1,400;1,500;1,600",
      "Raleway:wght@300..800",
      "Roboto+Mono:wght@400..600",
    ],
  },
  {
    id: "novel",
    name: "Novel",
    mood: "Dramatic literary italic",
    faces: ["Cormorant Garamond", "Lora", "JetBrains Mono"],
    displayKind: "serif",
    bodyKind: "serif",
    displayWeight: 600,
    displayCase: "none",
    displayTracking: "-0.02em",
    displayItalic: true,
    displayLeading: 0.92,
    widthFactor: 0.44,
    bodyWeight: 400,
    quoteFrom: "display",
    quoteItalic: true,
    google: [
      "Cormorant+Garamond:ital,wght@0,400;0,500;0,600;0,700;1,400;1,500;1,600",
      "Lora:ital,wght@0,400..700;1,400..700",
      "JetBrains+Mono:wght@400..600",
    ],
  },
  {
    id: "classic",
    name: "Classic",
    mood: "High-contrast display serif",
    faces: ["DM Serif Display", "Libre Baskerville", "JetBrains Mono"],
    displayKind: "serif",
    bodyKind: "serif",
    displayWeight: 400,
    displayCase: "none",
    displayTracking: "-0.025em",
    displayItalic: false,
    displayLeading: 0.94,
    widthFactor: 0.55,
    bodyWeight: 400,
    quoteFrom: "display",
    quoteItalic: true,
    google: [
      "DM+Serif+Display:ital@0;1",
      "Libre+Baskerville:ital,wght@0,400;0,700;1,400",
      "JetBrains+Mono:wght@400..600",
    ],
  },
  {
    id: "literary",
    name: "Literary",
    mood: "Scholarly old-style",
    faces: ["EB Garamond", "Crimson Text", "Inconsolata"],
    displayKind: "serif",
    bodyKind: "serif",
    displayWeight: 500,
    displayCase: "none",
    displayTracking: "-0.02em",
    displayItalic: false,
    displayLeading: 0.96,
    widthFactor: 0.48,
    bodyWeight: 400,
    quoteFrom: "display",
    quoteItalic: true,
    google: [
      "EB+Garamond:ital,wght@0,400..800;1,400..800",
      "Crimson+Text:ital,wght@0,400;0,600;1,400",
      "Inconsolata:wght@400..600",
    ],
  },
  {
    id: "swiss",
    name: "Swiss",
    mood: "Tight neutral grotesk",
    faces: ["Inter Tight", "Open Sans", "IBM Plex Mono"],
    displayKind: "sans",
    bodyKind: "sans",
    displayWeight: 700,
    displayCase: "none",
    displayTracking: "-0.055em",
    displayItalic: false,
    displayLeading: 0.9,
    widthFactor: 0.55,
    bodyWeight: 400,
    quoteFrom: "body",
    quoteItalic: false,
    google: ["Inter+Tight:wght@400..900", "Open+Sans:wght@400..700", "IBM+Plex+Mono:wght@400;500"],
  },
  {
    id: "studio",
    name: "Studio",
    mood: "Distinctive creative grotesk",
    faces: ["Bricolage Grotesque", "Figtree", "Fira Code"],
    displayKind: "sans",
    bodyKind: "sans",
    displayWeight: 800,
    displayCase: "none",
    displayTracking: "-0.045em",
    displayItalic: false,
    displayLeading: 0.9,
    widthFactor: 0.58,
    bodyWeight: 400,
    quoteFrom: "body",
    quoteItalic: false,
    google: ["Bricolage+Grotesque:wght@400..800", "Figtree:wght@400..800", "Fira+Code:wght@400..600"],
  },
  {
    id: "creative",
    name: "Creative",
    mood: "Geometric startup energy",
    faces: ["Space Grotesk", "DM Sans", "Fira Code"],
    displayKind: "sans",
    bodyKind: "sans",
    displayWeight: 700,
    displayCase: "none",
    displayTracking: "-0.045em",
    displayItalic: false,
    displayLeading: 0.9,
    widthFactor: 0.6,
    bodyWeight: 400,
    quoteFrom: "body",
    quoteItalic: false,
    google: ["Space+Grotesk:wght@400..700", "DM+Sans:wght@400..700", "Fira+Code:wght@400..600"],
  },
  {
    id: "beacon",
    name: "Beacon",
    mood: "Futuristic, technical",
    faces: ["Exo 2", "Titillium Web", "Source Code Pro"],
    displayKind: "sans",
    bodyKind: "sans",
    displayWeight: 800,
    displayCase: "uppercase",
    displayTracking: "-0.01em",
    displayItalic: true,
    displayLeading: 0.92,
    widthFactor: 0.64,
    bodyWeight: 400,
    quoteFrom: "body",
    quoteItalic: false,
    google: [
      "Exo+2:ital,wght@0,400..900;1,400..900",
      "Titillium+Web:wght@400;600;700",
      "Source+Code+Pro:wght@400..600",
    ],
  },
  {
    id: "technical",
    name: "Technical",
    mood: "IBM-style precision",
    faces: ["IBM Plex Sans", "IBM Plex Sans", "IBM Plex Mono"],
    displayKind: "sans",
    bodyKind: "sans",
    displayWeight: 600,
    displayCase: "none",
    displayTracking: "-0.035em",
    displayItalic: false,
    displayLeading: 0.94,
    widthFactor: 0.58,
    bodyWeight: 400,
    quoteFrom: "body",
    quoteItalic: false,
    google: ["IBM+Plex+Sans:wght@400;500;600;700", "IBM+Plex+Mono:wght@400;500"],
  },
  {
    id: "minimal",
    name: "Minimal",
    mood: "Quiet modern sans",
    faces: ["Geist", "Geist", "Geist Mono"],
    displayKind: "sans",
    bodyKind: "sans",
    displayWeight: 500,
    displayCase: "none",
    displayTracking: "-0.05em",
    displayItalic: false,
    displayLeading: 0.94,
    widthFactor: 0.56,
    bodyWeight: 400,
    quoteFrom: "body",
    quoteItalic: false,
    google: ["Geist:wght@300..800", "Geist+Mono:wght@400..600"],
  },
  {
    id: "folio",
    name: "Folio",
    mood: "Light spaced elegance",
    faces: ["Josefin Sans", "Raleway", "Roboto Mono"],
    displayKind: "sans",
    bodyKind: "sans",
    displayWeight: 300,
    displayCase: "uppercase",
    displayTracking: "0.12em",
    displayItalic: false,
    displayLeading: 1.02,
    widthFactor: 0.72,
    bodyWeight: 400,
    quoteFrom: "body",
    quoteItalic: false,
    google: ["Josefin+Sans:wght@300..700", "Raleway:wght@300..800", "Roboto+Mono:wght@400..600"],
  },
  {
    id: "architect",
    name: "Architect",
    mood: "Structured sans, serif body",
    faces: ["Outfit", "Libre Baskerville", "IBM Plex Mono"],
    displayKind: "sans",
    bodyKind: "serif",
    displayWeight: 700,
    displayCase: "none",
    displayTracking: "-0.04em",
    displayItalic: false,
    displayLeading: 0.92,
    widthFactor: 0.58,
    bodyWeight: 400,
    quoteFrom: "body",
    quoteItalic: true,
    google: [
      "Outfit:wght@300..800",
      "Libre+Baskerville:ital,wght@0,400;0,700;1,400",
      "IBM+Plex+Mono:wght@400;500",
    ],
  },
  {
    id: "venture",
    name: "Venture",
    mood: "Bold geometric caps",
    faces: ["Jost", "Rubik", "Roboto Mono"],
    displayKind: "sans",
    bodyKind: "sans",
    displayWeight: 600,
    displayCase: "uppercase",
    displayTracking: "0.02em",
    displayItalic: false,
    displayLeading: 0.94,
    widthFactor: 0.62,
    bodyWeight: 400,
    quoteFrom: "body",
    quoteItalic: false,
    google: ["Jost:wght@300..800", "Rubik:wght@400..700", "Roboto+Mono:wght@400..600"],
  },
  {
    id: "playful",
    name: "Playful",
    mood: "Warm and round",
    faces: ["Quicksand", "Cabin", "Inconsolata"],
    displayKind: "sans",
    bodyKind: "sans",
    displayWeight: 700,
    displayCase: "none",
    displayTracking: "-0.03em",
    displayItalic: false,
    displayLeading: 0.92,
    widthFactor: 0.6,
    bodyWeight: 500,
    quoteFrom: "body",
    quoteItalic: false,
    google: ["Quicksand:wght@400..700", "Cabin:wght@400..700", "Inconsolata:wght@400..600"],
  },
];

export const TYPOGRAPHY_COLLECTIONS: TypographyCollection[] = TRIOS.map(
  ({ displayKind, bodyKind, quoteFrom, ...trio }) => {
    const [heading, bodyFace, monoFace] = trio.faces;
    const display = displayKind === "serif" ? serif(heading) : sans(heading);
    const body = bodyKind === "serif" ? serif(bodyFace) : sans(bodyFace);
    return {
      ...trio,
      display,
      body,
      mono: mono(monoFace),
      quote: quoteFrom === "display" ? display : body,
    };
  },
);

export const FONT_STYLE_IDS = TYPOGRAPHY_COLLECTIONS.map(
  (collection) => collection.id,
);

/** Collection ids from earlier builds, mapped to the closest trio. */
export const LEGACY_FONT_STYLES: Record<string, FontStyle> = {
  condensed: "dossier",
  luxe: "gazette",
  didone: "classic",
  "neo-grotesk": "creative",
  "ibm-plex": "technical",
  "modern-clean": "minimal",
};

export function resolveFontStyle(id: string | undefined): FontStyle | null {
  if (!id) return null;
  if ((FONT_STYLE_IDS as string[]).includes(id)) return id as FontStyle;
  return LEGACY_FONT_STYLES[id] ?? null;
}

export function getTypographyCollection(id: string | undefined) {
  const resolved = resolveFontStyle(id);
  return (
    TYPOGRAPHY_COLLECTIONS.find((collection) => collection.id === resolved) ??
    TYPOGRAPHY_COLLECTIONS[0]
  );
}

export function collectionFontsUrl(collection: TypographyCollection) {
  const query = collection.google.map((family) => `family=${family}`).join("&");
  return `https://fonts.googleapis.com/css2?${query}&display=swap`;
}

/**
 * Add each collection's stylesheet once per page. One link per trio, so a
 * font Google can't serve breaks only its own trio, never all of them.
 */
export function ensureDeckFonts() {
  if (typeof document === "undefined") return;
  for (const collection of TYPOGRAPHY_COLLECTIONS) {
    const id = `deck-font-trio-${collection.id}`;
    if (document.getElementById(id)) continue;
    const link = document.createElement("link");
    link.id = id;
    link.rel = "stylesheet";
    link.href = collectionFontsUrl(collection);
    document.head.appendChild(link);
  }
}

/** Resolve once the three faces of a collection are ready to draw. */
export async function loadCollectionFonts(id: string | undefined) {
  if (typeof document === "undefined" || !document.fonts) return;
  const collection = getTypographyCollection(id);
  ensureDeckFonts();
  const [heading, body, monoFace] = collection.faces;
  await Promise.allSettled([
    document.fonts.load(
      `${collection.displayItalic ? "italic " : ""}${collection.displayWeight} 64px "${heading}"`,
    ),
    document.fonts.load(`${collection.bodyWeight} 16px "${body}"`),
    document.fonts.load(`400 14px "${monoFace}"`),
  ]);
}
