import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { ChangeEvent, DragEvent } from "react";
import { useConvex, useMutation } from "convex/react";
import { api } from "../../../convex/_generated/api";
import {
  DragHandleDots2Icon,
  EyeNoneIcon,
  EyeOpenIcon,
  LockClosedIcon,
  LockOpen1Icon,
} from "@radix-ui/react-icons";
import { toast } from "sonner";
import "./DeckComposer.css";
import { DeckCanvasPage } from "./DeckCanvasPage";
import { DeckSlide } from "./DeckSlide";
import {
  ensureDeckFonts,
  getTypographyCollection,
  loadCollectionFonts,
  TYPOGRAPHY_COLLECTIONS,
} from "./deckTypography";
import { DECK_LOOKS, lookMatches } from "./deckLooks";
import type { DeckLook } from "./deckLooks";
import { DeckPresenter } from "./DeckPresenter";
import type { PresenterSlide } from "./DeckPresenter";
import {
  exportDeckPdf,
  nextPaint,
  sanitizePdfFileName,
} from "./exportDeckPdf";
import type {
  BlockData,
  ColorPalette,
  FontStyle,
  LayoutVariant,
  StyleVariant,
  TitleStyle,
} from "./types";
import { cn } from "./utils/cn";
import {
  defaultColors,
  extractColors,
  paletteFromDominantHexes,
} from "./utils/colorExtractor";
import type { Id } from "../../../convex/_generated/dataModel";
import {
  blocksFromSchema,
  blocksToSchema,
  paletteFromSchema,
  paletteSourceFromSchema,
  paletteToSchema,
  parseFontStyle,
  parseLayoutVariant,
  parseScrollFx,
  parseStyleVariant,
  slidesFromReferenceImages,
} from "./deckPersistence";
import type { PaletteSource } from "./deckPersistence";

type DeckSlide = {
  imageId: Id<"images">;
  layout: string;
  order: number;
  image: {
    _id: Id<"images">;
    title: string;
    imageUrl: string;
    description?: string;
    tags: string[];
    category: string;
    sref?: string;
    source?: string;
    /** Dominant palette from `images.colors` (same ordering as extraction). */
    colors?: string[];
  } | null;
};

export type DeckDetail = {
  _id: Id<"decks">;
  title: string;
  boardName?: string | null;
  createdAt: number;
  slides: DeckSlide[];
  subtitle?: string;
  templateName?: string;
  scrollFx?: string;
  overlay?: number;
  overlayVariation?: number;
  overlaySeed?: number;
  palette?: string[];
  fontFamily?: string;
  blocks?: Array<{
    id: string;
    label: string;
    on: boolean;
    locked: boolean;
    kind: string;
    variant: string;
    content?: string;
  }>;
};

type ScrollFx = "parallax" | "snap" | "kinetic" | "dolly" | "sequence";

const LAYOUT_OPTIONS: Array<{
  id: LayoutVariant;
  name: string;
  short: string;
  detail: string;
}> = [
  {
    id: "editorial",
    name: "Layout A",
    short: "A",
    detail: "Wide frames, cinematic pacing, strong hero moments.",
  },
  {
    id: "collage",
    name: "Layout B",
    short: "B",
    detail: "Dense composition, modular cards, stronger image rhythm.",
  },
];

/**
 * Decks saved before slides kept their own layout used one deck-wide switch.
 * When that switch was B and no slide says B, give every slide but the
 * title slide layout B so the deck still looks the way it was saved.
 */
function withDeckLayout(blocks: BlockData[], variant: LayoutVariant): BlockData[] {
  if (variant !== "collage") return blocks;
  if (blocks.some((block) => block.type !== "hero" && block.layout === "B")) {
    return blocks;
  }
  return blocks.map((block) =>
    block.type === "hero" ? block : { ...block, layout: "B" as const },
  );
}

type ComposerPanel = "look" | "title" | "fonts" | "color" | "slides";

/** The sidebar shows one panel at a time so each choice has one home. */
const COMPOSER_PANELS: Array<{ id: ComposerPanel; label: string }> = [
  { id: "look", label: "Look" },
  { id: "title", label: "Title" },
  { id: "fonts", label: "Fonts" },
  { id: "color", label: "Color" },
  { id: "slides", label: "Slides" },
];

const TITLE_STYLE_OPTIONS: Array<{
  id: TitleStyle;
  name: string;
  detail: string;
}> = [
  { id: "bleed", name: "Full bleed", detail: "Title low over the full still" },
  { id: "split", name: "Split", detail: "Type panel beside the still" },
  { id: "poster", name: "Poster", detail: "Centered and letterboxed" },
  { id: "framed", name: "Framed", detail: "Still in a frame, title inside" },
  { id: "credits", name: "Credits", detail: "Presents line and billing block" },
  { id: "outline", name: "Outline", detail: "Title echoed in outline" },
  { id: "chapter", name: "Chapter", detail: "Spaced caps over the still, film treatment" },
  { id: "corners", name: "Corners", detail: "Still tinted to the accent, labels in each corner" },
  { id: "spread", name: "Spread", detail: "Words spread across the page, small still" },
  { id: "grid", name: "Grid", detail: "Title, still and count in tiles" },
];

const STYLE_OPTIONS: Array<{
  id: StyleVariant;
  label: string;
  topLabel: string;
  detail: string;
}> = [
  {
    id: "cinematic",
    label: "CINEMA",
    topLabel: "CINEMATIC TREATMENT",
    detail: "Moody widescreen. Full-bleed stills, letterboxed type.",
  },
  {
    id: "minimal",
    label: "EDITOR",
    topLabel: "EDITORIAL / NO.12",
    detail: "Editorial rhythm with quieter contrast and cleaner type.",
  },
  {
    id: "neon",
    label: "MV",
    topLabel: "MUSIC VIDEO",
    detail: "High-contrast neon treatment with louder color tension.",
  },
  {
    id: "bold",
    label: "COMM",
    topLabel: "COMMERCIAL BOARD",
    detail: "Commercial-forward contrast with stronger action graphics.",
  },
  {
    id: "noir",
    label: "ARCH",
    topLabel: "ARCHIVAL REFERENCE",
    detail: "Archival contrast with restrained texture and darker mood.",
  },
  {
    id: "acid",
    label: "ACID",
    topLabel: "ACID GRID",
    detail: "Black tiles on acid yellow-green.",
  },
  {
    id: "crimson",
    label: "RED",
    topLabel: "RED ROOM",
    detail: "Deep red monochrome with warm white type.",
  },
  {
    id: "blaze",
    label: "BLAZE",
    topLabel: "BLAZE",
    detail: "Black and signal orange, sportswear contrast.",
  },
];

const SCROLL_FX_OPTIONS: Array<{
  id: ScrollFx;
  label: string;
  detail: string;
}> = [
  { id: "parallax", label: "Parallax", detail: "Frames drift against the move for depth." },
  { id: "snap", label: "Snap", detail: "Fast, tight cuts between frames." },
  { id: "kinetic", label: "Kinetic", detail: "Type punches in with a skewed rise." },
  { id: "dolly", label: "Dolly", detail: "Slow push in on each new frame." },
  { id: "sequence", label: "Reveal", detail: "Images wipe in one after another." },
];

const STORAGE_VERSION = 4;

const templateBlocks: BlockData[] = [
  {
    id: "1",
    type: "hero",
    title: "PROJECT TITLE",
    content: "A cinematic visual proposition.",
    layout: "A",
    visible: true,
    locked: true,
  },
  {
    id: "2",
    type: "logline",
    title: "LOGLINE",
    content:
      "A one-breath summary that makes the image set land as a single, felt idea.",
    layout: "A",
    visible: true,
    locked: false,
  },
  {
    id: "3",
    type: "story",
    title: "STORY",
    content:
      "A progression from setup to escalation to release, framed with visual clarity and emotional lift.",
    layout: "A",
    visible: true,
    locked: false,
  },
  {
    id: "4",
    type: "world",
    title: "WORLD & CONCEPT",
    content:
      "Production design, setting logic, and tonal references all anchored in the selected image language.",
    layout: "A",
    visible: true,
    locked: false,
  },
  {
    id: "5",
    type: "character",
    title: "CHARACTER",
    content:
      "A lead presence shaped by silhouette, attitude, costume, and emotional tension.",
    layout: "A",
    visible: true,
    locked: false,
  },
  {
    id: "6",
    type: "tone",
    title: "TONE & STYLE",
    content:
      "The deck should broadcast how it feels before anyone reads a paragraph.",
    layout: "A",
    visible: true,
    locked: false,
  },
  {
    id: "7",
    type: "motif",
    title: "VISUAL MOTIFS",
    content:
      "Repeatable shapes, materials, and lighting signatures that give the deck continuity.",
    layout: "A",
    visible: true,
    locked: false,
  },
  {
    id: "8",
    type: "theme",
    title: "THEMES",
    content: "Identity, consequence, transformation, obsession.",
    layout: "A",
    visible: false,
    locked: false,
  },
  {
    id: "9",
    type: "stakes",
    title: "STAKES",
    content:
      "If the central figure fails, the fallout grows from private collapse to a wider public impact.",
    layout: "A",
    visible: true,
    locked: false,
  },
  {
    id: "10",
    type: "closing",
    title: "CLOSING",
    content:
      "A final image and phrase that leaves the room wanting the next page.",
    layout: "A",
    visible: true,
    locked: false,
  },
];

function withAliases(palette: Partial<ColorPalette> | undefined): ColorPalette {
  const merged = {
    ...defaultColors,
    ...(palette ?? {}),
  };

  const background =
    merged.background ?? merged.dark ?? defaultColors.background;
  const text = merged.text ?? merged.light ?? defaultColors.text;

  return {
    ...defaultColors,
    ...merged,
    background,
    surface: merged.surface ?? defaultColors.surface,
    text,
    muted: merged.muted ?? defaultColors.muted,
    border: merged.border ?? defaultColors.border,
    tertiary: merged.tertiary ?? defaultColors.tertiary,
    dark: background,
    light: text,
  };
}

function buildPalette(partial: Partial<ColorPalette>): ColorPalette {
  return withAliases(partial);
}

const stylePresets: Record<StyleVariant, ColorPalette> = {
  cinematic: buildPalette({
    primary: "#d2dc64",
    secondary: "#334135",
    accent: "#fff5a6",
    tertiary: "#8ea871",
    background: "#08090b",
    surface: "#13161a",
    text: "#eef3df",
    muted: "#bac2aa",
    border: "#5a6e4c",
  }),
  bold: buildPalette({
    primary: "#ff5c58",
    secondary: "#1f273d",
    accent: "#ffd166",
    tertiary: "#38b2ac",
    background: "#0a0b11",
    surface: "#171923",
    text: "#f8f6f0",
    muted: "#c1c4cf",
    border: "#8e93a6",
  }),
  minimal: buildPalette({
    primary: "#c2c7cf",
    secondary: "#757b84",
    accent: "#f2f4f5",
    tertiary: "#9ea7b2",
    background: "#090a0c",
    surface: "#12151a",
    text: "#f5f6f8",
    muted: "#b5bbc5",
    border: "#505863",
  }),
  noir: buildPalette({
    primary: "#8c8c8c",
    secondary: "#343434",
    accent: "#d5b45c",
    tertiary: "#7a6852",
    background: "#050505",
    surface: "#111111",
    text: "#f3efe6",
    muted: "#beb7ab",
    border: "#5d5346",
  }),
  neon: buildPalette({
    primary: "#00d9ff",
    secondary: "#5b4bff",
    accent: "#ff4fd8",
    tertiary: "#7dff67",
    background: "#070414",
    surface: "#130b26",
    text: "#faf9ff",
    muted: "#bdb6da",
    border: "#473c84",
  }),
  acid: buildPalette({
    primary: "#d7ff1f",
    secondary: "#1c1f12",
    accent: "#d7ff1f",
    tertiary: "#8a9a3c",
    background: "#0b0c09",
    surface: "#16180f",
    text: "#f4f6ec",
    muted: "#b9bea6",
    border: "#4c5524",
  }),
  crimson: buildPalette({
    primary: "#c8261d",
    secondary: "#3d0b09",
    accent: "#d42a1e",
    tertiary: "#e8b3a6",
    background: "#2a0605",
    surface: "#3a0c0a",
    text: "#fbeee6",
    muted: "#e0b6a9",
    border: "#7a1d16",
  }),
  blaze: buildPalette({
    primary: "#ff4d00",
    secondary: "#1a1a1a",
    accent: "#ff4d00",
    tertiary: "#f2efe9",
    background: "#0a0a0a",
    surface: "#161616",
    text: "#f6f3ee",
    muted: "#bdb8b0",
    border: "#5c2a14",
  }),
};

function buildDeckBlocks(
  deckTitle: string,
  imageTitles: string[],
): BlockData[] {
  const [a, b, c, d, e, f, g, h, i, j] = imageTitles;

  return templateBlocks.map((block) => {
    if (block.type === "hero") {
      return {
        ...block,
        title: deckTitle || "UNTITLED DECK",
        content: a
          ? `Built from the visual DNA of "${a}" and expanded into a tighter deck read.`
          : "Built from your selected board imagery and tuned for presentation flow.",
      };
    }

    if (block.type === "logline" && b) {
      return {
        ...block,
        content: `A tight one-line treatment built around "${b}" and the world suggested by the broader board selection.`,
      };
    }

    if (block.type === "story" && c) {
      return {
        ...block,
        content: `The sequence evolves from "${c}" into momentum, conflict, and a controlled final release.`,
      };
    }

    if (block.type === "world" && d) {
      return {
        ...block,
        content: `The world is anchored by "${d}" with clear production cues, material references, and atmosphere.`,
      };
    }

    if (block.type === "character" && e) {
      return {
        ...block,
        content: `Character framing is led by "${e}" with emphasis on silhouette, posture, and emotional voltage.`,
      };
    }

    if (block.type === "tone" && f) {
      return {
        ...block,
        content: `Tone and finish pull from "${f}" with a sharper editorial rhythm and stronger image pairing.`,
      };
    }

    if (block.type === "motif" && g) {
      return {
        ...block,
        content: `Recurring visual motifs emerge from "${g}" and repeat across sections to keep the deck cohesive.`,
      };
    }

    if (block.type === "theme" && h) {
      return {
        ...block,
        content: `Themes hinted by "${h}": desire, consequence, reinvention, and control.`,
      };
    }

    if (block.type === "stakes" && i) {
      return {
        ...block,
        content: `Stakes sharpen around "${i}" and widen from personal urgency to wider fallout.`,
      };
    }

    if (block.type === "closing") {
      return {
        ...block,
        content: j
          ? `Final note carried by "${j}".`
          : `Final note carried by "${a || deckTitle}".`,
      };
    }

    return block;
  });
}

export function DeckComposer({
  deck,
  onBackToLibrary,
}: {
  deck: DeckDetail;
  onBackToLibrary: () => void;
}) {
  const sourceSlides = useMemo(
    () => [...deck.slides].sort((a, b) => a.order - b.order),
    [deck.slides],
  );

  const sourceImages = useMemo(
    () =>
      sourceSlides
        .map((slide) => slide.image?.imageUrl)
        .filter((value): value is string => Boolean(value)),
    [sourceSlides],
  );

  const sourceImageTitles = useMemo(
    () => sourceSlides.map((slide) => slide.image?.title || ""),
    [sourceSlides],
  );

  const storageKey = useMemo(
    () => `pindeck-deck-state:${deck._id}`,
    [deck._id],
  );

  const previewRef = useRef<HTMLDivElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [title, setTitle] = useState(deck.title);
  const [referenceImages, setReferenceImages] = useState<string[]>(
    sourceImages.slice(0, 10),
  );
  const [activeImageIndex, setActiveImageIndex] = useState<number>(0);
  const [colors, setColors] = useState<ColorPalette>(stylePresets.cinematic);
  /** Palette sampled from the active still, kept even when a preset is in use. */
  const [heroPalette, setHeroPalette] = useState<ColorPalette | null>(null);
  /** Where the palette comes from; the hero still is re-sampled only for "image". */
  const [paletteSource, setPaletteSourceState] = useState<PaletteSource>("image");
  const paletteSourceRef = useRef<PaletteSource>("image");
  const setPaletteSource = useCallback((source: PaletteSource) => {
    paletteSourceRef.current = source;
    setPaletteSourceState(source);
  }, []);
  const [blocks, setBlocks] = useState<BlockData[]>(() =>
    buildDeckBlocks(deck.title, sourceImageTitles),
  );
  const [selectedBlockId, setSelectedBlockId] = useState<string>("1");
  const [isPreviewMode, setIsPreviewMode] = useState(false);
  const [isExporting, setIsExporting] = useState(false);
  const [draggedBlock, setDraggedBlock] = useState<string | null>(null);
  const [dragOverBlock, setDragOverBlock] = useState<string | null>(null);
  const [styleVariant, setStyleVariant] = useState<StyleVariant>("cinematic");
  const [fontStyle, setFontStyle] = useState<FontStyle>("agency");
  const [layoutVariant, setLayoutVariant] =
    useState<LayoutVariant>("editorial");
  const [scrollFx, setScrollFx] = useState<ScrollFx>("parallax");
  const [overlayStrength, setOverlayStrength] = useState(58);
  const [overlayVariation, setOverlayVariation] = useState(32);
  const [overlaySeed, setOverlaySeed] = useState(0);
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [saveStatus, setSaveStatus] = useState<"idle" | "saving" | "saved" | "error">("idle");
  const [isPreviewOpen, setIsPreviewOpen] = useState(false);
  const hydratedRef = useRef(false);
  const [panel, setPanel] = useState<ComposerPanel>("look");
  const convex = useConvex();
  const updateDeck = useMutation(api.decks.update);
  const generateUploadUrl = useMutation(api.images.generateUploadUrl);
  const uploadMultiple = useMutation(api.images.uploadMultiple);
  const [extraUrlToSlide, setExtraUrlToSlide] = useState<
    Map<string, { imageId: Id<"images">; layout: string }>
  >(() => new Map());
  const [isUploadingImages, setIsUploadingImages] = useState(false);

  const resetToDeckDefaults = useCallback(() => {
    setTitle(deck.title);
    setReferenceImages(sourceImages.slice(0, 10));
    setActiveImageIndex(0);
    setBlocks(buildDeckBlocks(deck.title, sourceImageTitles));
    setStyleVariant("cinematic");
    setColors(stylePresets.cinematic);
    setPaletteSource("image");
    setFontStyle("agency");
    setLayoutVariant("editorial");
    setScrollFx("parallax");
    setOverlayStrength(58);
    setOverlayVariation(32);
    setOverlaySeed(0);
    setSelectedBlockId("1");
  }, [sourceImages, deck.title, sourceImageTitles, setPaletteSource]);

  /** URL for palette sampling: active strip cell, else first filled slot */
  const heroSampleUrl = useMemo(() => {
    const at = referenceImages[activeImageIndex];
    if (at) return at;
    return referenceImages.find(Boolean);
  }, [referenceImages, activeImageIndex]);

  /** Convex dominants matched to the active strip URL (`imageUrl` equality). */
  const activeHeroDominantHexes = useMemo((): string[] | null => {
    const url = referenceImages[activeImageIndex];
    if (!url) return null;
    const matched = sourceSlides.find((s) => s.image?.imageUrl === url);
    const cols = matched?.image?.colors;
    return cols?.length ? cols.filter(Boolean).map(String) : null;
  }, [sourceSlides, referenceImages, activeImageIndex]);

  useEffect(() => {
    ensureDeckFonts();
  }, []);

  // Warm all three faces of the chosen trio so a swap shows at once.
  useEffect(() => {
    void loadCollectionFonts(fontStyle);
  }, [fontStyle]);

  const urlToSlide = useMemo(() => {
    const map = new Map<string, { imageId: Id<"images">; layout: string }>();
    for (const slide of sourceSlides) {
      const url = slide.image?.imageUrl;
      if (!url) continue;
      map.set(url, { imageId: slide.imageId, layout: slide.layout });
    }
    for (const [url, slide] of extraUrlToSlide) {
      if (!map.has(url)) map.set(url, slide);
    }
    return map;
  }, [sourceSlides, extraUrlToSlide]);

  // Load a deck's saved state once per deck. Autosave writes back to Convex,
  // which hands this component a fresh `deck` object; hydrating again on that
  // echo reset whatever was clicked since the last save, so picks "snapped
  // back" (the selected slide, the font, the Look).
  const hydratedDeckIdRef = useRef<string | null>(null);
  useEffect(() => {
    if (hydratedDeckIdRef.current === deck._id) return;
    hydratedDeckIdRef.current = deck._id;
    hydratedRef.current = false;
    setSaveStatus("idle");

    const defaultBlocks = buildDeckBlocks(deck.title, sourceImageTitles);
    const defaultImages = sourceImages.slice(0, 10);
    let uiCache: { activeImageIndex?: number; selectedBlockId?: string } = {};

    try {
      const savedRaw = localStorage.getItem(storageKey);
      if (savedRaw) {
        uiCache = JSON.parse(savedRaw);
      }
    } catch {
      uiCache = {};
    }

    const hasConvexState =
      Boolean(deck.blocks?.length) ||
      Boolean(deck.palette?.length) ||
      deck.templateName ||
      deck.subtitle ||
      deck.scrollFx ||
      deck.overlay !== undefined ||
      deck.fontFamily;

    if (hasConvexState) {
      setTitle(deck.title);
      setReferenceImages(defaultImages);
      setBlocks(
        withDeckLayout(
          blocksFromSchema(deck.blocks, defaultBlocks),
          parseLayoutVariant(deck.subtitle),
        ),
      );
      setStyleVariant(parseStyleVariant(deck.templateName));
      setLayoutVariant(parseLayoutVariant(deck.subtitle));
      setFontStyle(parseFontStyle(deck.fontFamily));
      setScrollFx(parseScrollFx(deck.scrollFx));
      setOverlayStrength(typeof deck.overlay === "number" ? deck.overlay : 58);
      setOverlayVariation(
        typeof deck.overlayVariation === "number" ? deck.overlayVariation : 32,
      );
      setOverlaySeed(typeof deck.overlaySeed === "number" ? deck.overlaySeed : 0);
      setColors(
        paletteFromSchema(deck.palette, stylePresets[parseStyleVariant(deck.templateName)]),
      );
      setPaletteSource(paletteSourceFromSchema(deck.palette));
    } else {
      try {
        const savedRaw = localStorage.getItem(storageKey);
        if (savedRaw) {
          const saved = JSON.parse(savedRaw);
          if (saved.version === STORAGE_VERSION || saved.blocks || saved.referenceImages) {
            setReferenceImages(
              Array.isArray(saved.referenceImages)
                ? saved.referenceImages.slice(0, 10)
                : defaultImages,
            );
            setTitle(typeof saved.title === "string" ? saved.title : deck.title);
            setBlocks(
              Array.isArray(saved.blocks)
                ? saved.blocks.map((block: BlockData) =>
                    saved.version === STORAGE_VERSION || block.type !== "theme"
                      ? block
                      : { ...block, visible: false },
                  )
                : defaultBlocks,
            );
            setStyleVariant(saved.styleVariant ?? "cinematic");
            setFontStyle(parseFontStyle(saved.fontStyle));
            setLayoutVariant(saved.layoutVariant ?? "editorial");
            setScrollFx(saved.scrollFx ?? "parallax");
            setOverlayStrength(
              typeof saved.overlayStrength === "number" ? saved.overlayStrength : 58,
            );
            setOverlayVariation(
              typeof saved.overlayVariation === "number" ? saved.overlayVariation : 32,
            );
            setOverlaySeed(typeof saved.overlaySeed === "number" ? saved.overlaySeed : 0);
          } else {
            resetToDeckDefaults();
          }
        } else {
          resetToDeckDefaults();
        }
      } catch {
        resetToDeckDefaults();
      }
    }

    setActiveImageIndex(
      typeof uiCache.activeImageIndex === "number" ? uiCache.activeImageIndex : 0,
    );
    setSelectedBlockId(
      typeof uiCache.selectedBlockId === "string" ? uiCache.selectedBlockId : "1",
    );

    hydratedRef.current = true;
  }, [
    storageKey,
    resetToDeckDefaults,
    sourceImages,
    sourceImageTitles,
    deck._id,
    deck.title,
    deck.blocks,
    deck.palette,
    deck.templateName,
    deck.subtitle,
    deck.scrollFx,
    deck.overlay,
    deck.overlayVariation,
    deck.overlaySeed,
    deck.fontFamily,
    setPaletteSource,
  ]);

  /**
   * Swatches must match the hero still: sample from the image URL first (with blob
   * fallback if CORS taints the canvas). Convex `images.colors` is only a fallback
   * so stale DB swatches don’t override a correct client read.
   */
  useEffect(() => {
    // Always sample the hero still (Look thumbnails use it); only apply it to
    // the deck when the palette source is "image".
    let cancelled = false;
    const publish = (palette: ColorPalette) => {
      if (cancelled) return;
      setHeroPalette(palette);
      if (paletteSourceRef.current === "image") setColors(palette);
    };

    void (async () => {
      const url = heroSampleUrl;
      if (url?.startsWith("http") || url?.startsWith("data:")) {
        try {
          publish(withAliases(await extractColors(url)));
          return;
        } catch {
          /* try Convex palette */
        }
      }

      if (activeHeroDominantHexes && activeHeroDominantHexes.length >= 3) {
        try {
          publish(withAliases(paletteFromDominantHexes(activeHeroDominantHexes)));
        } catch {
          /* keep preset */
        }
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [
    deck._id,
    heroSampleUrl,
    paletteSource,
    activeHeroDominantHexes?.join("|") ?? "",
  ]);

  // The image lookup is rebuilt each time a save comes back from Convex.
  // Read it through a ref so that echo alone never triggers another save
  // (which looped forever and kept the status on "Unsaved").
  const urlToSlideRef = useRef(urlToSlide);
  useEffect(() => {
    urlToSlideRef.current = urlToSlide;
  }, [urlToSlide]);

  useEffect(() => {
    if (!hydratedRef.current) return;

    setSaveStatus("idle");
    const timer = window.setTimeout(() => {
      void (async () => {
        setSaveStatus("saving");
        try {
          const slides = slidesFromReferenceImages(
            referenceImages,
            urlToSlideRef.current,
          );
          await updateDeck({
            deckId: deck._id,
            title,
            templateName: styleVariant,
            subtitle: layoutVariant,
            scrollFx,
            overlay: overlayStrength,
            overlayVariation,
            overlaySeed,
            palette: paletteToSchema(colors, paletteSource),
            fontFamily: fontStyle,
            blocks: blocksToSchema(blocks),
            slides,
            sourceImageIds: slides.map((slide) => slide.imageId),
          });
          try {
            localStorage.setItem(
              storageKey,
              JSON.stringify({ activeImageIndex, selectedBlockId }),
            );
          } catch {
            // no-op
          }
          setSaveStatus("saved");
        } catch (error) {
          console.error("Failed to save deck", error);
          setSaveStatus("error");
        }
      })();
    }, 800);

    return () => window.clearTimeout(timer);
  }, [
    storageKey,
    deck._id,
    title,
    referenceImages,
    activeImageIndex,
    blocks,
    styleVariant,
    fontStyle,
    layoutVariant,
    scrollFx,
    overlayStrength,
    overlayVariation,
    overlaySeed,
    selectedBlockId,
    colors,
    paletteSource,
    updateDeck,
  ]);

  const handleImageUpload = useCallback(
    async (event: ChangeEvent<HTMLInputElement>) => {
      if (isUploadingImages) return;
      const files = event.target.files;
      if (!files || files.length === 0) return;

      const availableSlots = 10 - referenceImages.length;
      if (availableSlots <= 0) {
        toast.error("Maximum 10 images allowed");
        return;
      }

      const filesToProcess = Array.from(files).slice(0, availableSlots);
      const validFiles = filesToProcess.filter((file) => {
        if (!file.type.startsWith("image/")) {
          toast.error(`Skipped ${file.name}: not an image`);
          return false;
        }
        if (file.size > 10 * 1024 * 1024) {
          toast.error(`Skipped ${file.name}: file too large (10MB max)`);
          return false;
        }
        return true;
      });

      if (validFiles.length === 0) {
        if (fileInputRef.current) fileInputRef.current.value = "";
        return;
      }

      setIsUploadingImages(true);
      try {
        const uploadPayload: Array<{
          storageId: Id<"_storage">;
          originalFileName: string;
          title: string;
          tags: string[];
          category: string;
          source: string;
          variationCount: number;
        }> = [];

        for (const file of validFiles) {
          const uploadUrl = await generateUploadUrl();
          const response = await fetch(uploadUrl, {
            method: "POST",
            headers: { "Content-Type": file.type },
            body: file,
          });
          if (!response.ok) {
            throw new Error(`Failed to upload ${file.name}`);
          }
          const { storageId } = (await response.json()) as {
            storageId: Id<"_storage">;
          };
          const title = file.name.replace(/\.[^/.]+$/, "");
          uploadPayload.push({
            storageId,
            originalFileName: file.name,
            title,
            tags: [],
            category: "General",
            source: "Deck Composer",
            variationCount: 0,
          });
        }

        const imageIds = await uploadMultiple({ uploads: uploadPayload });
        const newUrls: string[] = [];
        const newMappings = new Map<
          string,
          { imageId: Id<"images">; layout: string }
        >();

        for (const imageId of imageIds) {
          const image = await convex.query(api.images.getById, { id: imageId });
          if (image?.imageUrl) {
            newUrls.push(image.imageUrl);
            newMappings.set(image.imageUrl, { imageId, layout: "A" });
          }
        }

        if (newUrls.length === 0) {
          throw new Error("Uploaded images could not be resolved");
        }

        setExtraUrlToSlide((previous) => {
          const merged = new Map(previous);
          for (const [url, slide] of newMappings) merged.set(url, slide);
          return merged;
        });

        const merged = [...referenceImages, ...newUrls].slice(0, 10);
        setReferenceImages(merged);
        setActiveImageIndex(Math.max(0, merged.length - 1));
        toast.success(
          `Added ${newUrls.length} image${newUrls.length === 1 ? "" : "s"}`,
        );

        const sampleNew = newUrls[newUrls.length - 1];
        if (sampleNew) {
          try {
            const extracted = await extractColors(sampleNew);
            setColors(withAliases(extracted));
          } catch {
            // Ignore extraction failure on upload.
          }
        }
      } catch (error) {
        console.error("Deck image upload failed:", error);
        toast.error("Some images failed to upload");
      } finally {
        setIsUploadingImages(false);
        if (fileInputRef.current) fileInputRef.current.value = "";
      }
    },
    [referenceImages, generateUploadUrl, uploadMultiple, convex, isUploadingImages],
  );

  const handleColorChange = useCallback(
    (key: keyof ColorPalette, value: string) => {
      setPaletteSource("custom");
      setColors((previous) =>
        withAliases({
          ...previous,
          // Keep the dark/light aliases in step with the slots they mirror.
          ...(key === "background" ? { dark: value } : {}),
          ...(key === "text" ? { light: value } : {}),
          [key]: value,
        }),
      );
    },
    [setPaletteSource],
  );

  const applyStylePreset = useCallback(
    (variant: StyleVariant) => {
      setStyleVariant(variant);
      setPaletteSource(variant);
      setColors(stylePresets[variant]);
    },
    [setPaletteSource],
  );

  const matchHeroImage = useCallback(() => {
    setPaletteSource("image");
  }, [setPaletteSource]);

  const toggleBlockLock = useCallback((blockId: string) => {
    setBlocks((previous) =>
      previous.map((block) =>
        block.id === blockId ? { ...block, locked: !block.locked } : block,
      ),
    );
  }, []);

  const toggleBlockVisibility = useCallback((blockId: string) => {
    setBlocks((previous) =>
      previous.map((block) =>
        block.id === blockId ? { ...block, visible: !block.visible } : block,
      ),
    );
  }, []);

  const handleDragStart = useCallback((blockId: string) => {
    setDraggedBlock(blockId);
  }, []);

  const handleDragOver = useCallback(
    (event: DragEvent<HTMLDivElement>, blockId: string) => {
      event.preventDefault();
      if (blockId !== draggedBlock) {
        setDragOverBlock(blockId);
      }
    },
    [draggedBlock],
  );

  const handleDrop = useCallback(
    (targetBlockId: string) => {
      if (!draggedBlock || draggedBlock === targetBlockId) return;

      setBlocks((previous) => {
        const draggedIndex = previous.findIndex(
          (block) => block.id === draggedBlock,
        );
        const targetIndex = previous.findIndex(
          (block) => block.id === targetBlockId,
        );
        if (draggedIndex < 0 || targetIndex < 0) return previous;

        const reordered = [...previous];
        const [removed] = reordered.splice(draggedIndex, 1);
        reordered.splice(targetIndex, 0, removed);
        return reordered;
      });

      setDraggedBlock(null);
      setDragOverBlock(null);
    },
    [draggedBlock],
  );

  const handleDragEnd = useCallback(() => {
    setDraggedBlock(null);
    setDragOverBlock(null);
  }, []);

  const resetToDefaults = useCallback(() => {
    localStorage.removeItem(storageKey);
    resetToDeckDefaults();
    toast.info("Reset deck builder state");
  }, [storageKey, resetToDeckDefaults]);

  const exportToPDF = useCallback(async () => {
    if (!previewRef.current || isExporting) return;

    setIsExporting(true);
    const toastId = toast.loading("Preparing PDF…");

    try {
      // Wait for the trio's fonts, then re-render without selection chrome.
      await loadCollectionFonts(fontStyle);
      await nextPaint();

      const slides = Array.from(
        previewRef.current.querySelectorAll<HTMLElement>(".slide-block"),
      ).filter((node) => node.offsetHeight > 0);

      if (slides.length === 0) {
        toast.error("No visible slides to export", { id: toastId });
        return;
      }

      const result = await exportDeckPdf({
        slides,
        fileName: sanitizePdfFileName(title || deck.title || "deck"),
        backgroundColor: colors.background,
        onProgress: (current, total) => {
          toast.loading(`Rendering slide ${current} of ${total}…`, {
            id: toastId,
          });
        },
      });

      toast.success(
        result.missingImages > 0
          ? `PDF exported (${result.pages} pages). ${result.missingImages} image${result.missingImages === 1 ? "" : "s"} could not be embedded.`
          : `PDF exported (${result.pages} pages)`,
        { id: toastId },
      );
    } catch (error) {
      console.error("[deck] PDF export failed", error);
      const reason = error instanceof Error ? error.message : String(error);
      toast.error(`Failed to export PDF: ${reason}`, { id: toastId });
    } finally {
      setIsExporting(false);
    }
  }, [colors.background, deck.title, fontStyle, isExporting, title]);

  const visibleBlocks = useMemo(
    () => blocks.filter((block) => block.visible),
    [blocks],
  );

  const selectedBlock = useMemo(
    () =>
      visibleBlocks.find((block) => block.id === selectedBlockId) ??
      visibleBlocks[0] ??
      null,
    [visibleBlocks, selectedBlockId],
  );

  const slideTheme = useMemo(
    () => ({
      title,
      colors,
      fontStyle,
      layoutVariant,
      overlayStrength,
      referenceImages,
    }),
    [title, colors, fontStyle, layoutVariant, overlayStrength, referenceImages],
  );

  // Present Live renders the very same slides as the editor and the PDF.
  const presentationSlides = useMemo<PresenterSlide[]>(
    () =>
      visibleBlocks.map((block, index) => ({
        key: `${block.id}-presentation`,
        label: block.title || block.type,
        node: (
          <DeckSlide
            {...slideTheme}
            block={block}
            index={index}
            total={visibleBlocks.length}
          />
        ),
      })),
    [slideTheme, visibleBlocks],
  );

  const heroBlock = useMemo(
    () => blocks.find((block) => block.type === "hero") ?? blocks[0] ?? null,
    [blocks],
  );

  // The header names the Look in use, or the trio and title style once edited.
  const activeLookName = useMemo(() => {
    const titleNow: TitleStyle =
      heroBlock?.titleStyle ?? (heroBlock?.layout === "B" ? "split" : "bleed");
    const look = DECK_LOOKS.find((candidate) =>
      lookMatches(candidate, {
        fontStyle,
        titleStyle: titleNow,
        paletteSource,
        layoutVariant,
        scrollFx,
      }),
    );
    if (look) return look.name;
    const titleName =
      TITLE_STYLE_OPTIONS.find((option) => option.id === titleNow)?.name ?? "";
    return `${getTypographyCollection(fontStyle).name} · ${titleName}`;
  }, [heroBlock, fontStyle, paletteSource, layoutVariant, scrollFx]);

  const titleStyle: TitleStyle =
    heroBlock?.titleStyle ?? (heroBlock?.layout === "B" ? "split" : "bleed");

  const setTitleStyle = useCallback((style: TitleStyle) => {
    setBlocks((previous) =>
      previous.map((block) =>
        block.type === "hero"
          ? { ...block, titleStyle: style, layout: style === "split" ? "B" : "A" }
          : block,
      ),
    );
  }, []);

  /** Deck-wide layout: sets every slide but the title slide to A or B. */
  const applyDeckLayout = useCallback((variant: LayoutVariant) => {
    setLayoutVariant(variant);
    const layout = variant === "collage" ? "B" : "A";
    setBlocks((previous) =>
      previous.map((block) =>
        block.type === "hero" ? block : { ...block, layout },
      ),
    );
  }, []);

  const applyLook = useCallback(
    (look: DeckLook) => {
      setFontStyle(look.fontStyle);
      applyDeckLayout(look.layout);
      setTitleStyle(look.title);
      setScrollFx(look.fx);
      setOverlayStrength(look.overlay);
      if (look.palette === "image") {
        setPaletteSource("image");
        if (heroPalette) setColors(heroPalette);
      } else {
        applyStylePreset(look.palette);
      }
      toast.success(`${look.name} applied`, { duration: 1600 });
    },
    [applyDeckLayout, applyStylePreset, heroPalette, setPaletteSource, setTitleStyle],
  );

  // Edits go to the slide the inspector shows, which falls back to the first
  // slide when none is picked yet.
  const selectedId = selectedBlock?.id ?? null;
  const updateSelectedBlock = useCallback(
    (patch: Partial<Pick<BlockData, "title" | "content" | "layout">>) => {
      if (!selectedId) return;
      setBlocks((previous) =>
        previous.map((block) =>
          block.id === selectedId ? { ...block, ...patch } : block,
        ),
      );
    },
    [selectedId],
  );

  const chromeFont = "var(--pd-font-sans)" as const;

  return (
    <div className="deck-scope relative flex h-full min-h-0 w-full flex-1 flex-col overflow-hidden border border-white/10 bg-[#050505] text-white shadow-[0_35px_120px_rgba(0,0,0,0.45)]">
      <input
        ref={fileInputRef}
        type="file"
        accept="image/*"
        multiple
        onChange={(event) => {
          void handleImageUpload(event);
        }}
        className="hidden"
      />
      <div className="flex min-h-0 flex-1 flex-row overflow-hidden">
        <aside
          className={cn(
            "flex min-h-0 w-[328px] shrink-0 flex-col overflow-hidden border-r border-white/8 bg-[#0d0d10] text-white",
            sidebarOpen ? "flex" : "hidden lg:flex",
          )}
          style={{ fontFamily: chromeFont }}
        >
          <div className="border-b border-white/8 px-5 py-4">
            <div className="flex items-start gap-3">
              <button
                type="button"
                onClick={() => setSidebarOpen((value) => !value)}
                className="flex h-8 w-8 shrink-0 items-center justify-center rounded-[4px] border border-white/10 text-white/55 transition-colors hover:text-white lg:hidden"
              >
                ×
              </button>
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                  <button
                    type="button"
                    onClick={onBackToLibrary}
                    className="rounded border border-white/20 bg-white/[0.03] px-2 py-1 text-left text-[10px] font-medium leading-none tracking-wide text-white/90 transition-colors hover:border-white/30 hover:bg-white/[0.05] hover:text-white"
                  >
                    ← Decks
                  </button>
                  <span className="text-[10px] font-medium uppercase tracking-[0.28em] text-white/32">
                    COMPOSER
                  </span>
                </div>
              </div>
            </div>
          </div>

          <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-5 py-6">
            <div className="space-y-8">
              <section className="space-y-3">
                <div className="flex items-center gap-3 border-b border-white/8 pb-2">
                  <span className="text-[10px] font-bold uppercase tracking-[0.28em] text-white/35">
                    Deck Name
                  </span>
                </div>
                <input
                  value={title}
                  onChange={(event) => setTitle(event.target.value)}
                  className="h-11 w-full rounded-[4px] border border-white/10 bg-[#121218] px-4 text-[0.98rem] font-medium text-white outline-none"
                />
              </section>

              <div className="deck-tabs" role="tablist" aria-label="Composer panels">
                {COMPOSER_PANELS.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    role="tab"
                    aria-selected={panel === item.id}
                    onClick={() => setPanel(item.id)}
                    className={cn("deck-tab", panel === item.id && "deck-tab--active")}
                  >
                    {item.label}
                  </button>
                ))}
              </div>

              {panel === "look" ? (
                <>
              <section className="space-y-3">
                <div className="flex items-center justify-between border-b border-white/8 pb-2">
                  <span className="text-[10px] font-bold uppercase tracking-[0.28em] text-white/35">
                    Look
                  </span>
                  <span className="text-[9px] font-semibold uppercase tracking-[0.2em] text-white/30">
                    One click, all editable
                  </span>
                </div>
                <div className="grid grid-cols-1 gap-3">
                  {DECK_LOOKS.map((look) => {
                    const active = lookMatches(look, {
                      fontStyle,
                      titleStyle,
                      paletteSource,
                      layoutVariant,
                      scrollFx,
                    });
                    const lookColors =
                      look.palette === "image"
                        ? (heroPalette ?? colors)
                        : stylePresets[look.palette];
                    return (
                      <button
                        key={look.id}
                        type="button"
                        onClick={() => applyLook(look)}
                        aria-pressed={active}
                        title={look.tagline}
                        className={cn("deck-look", active && "deck-look--active")}
                      >
                        <span className="deck-look__thumb" aria-hidden>
                          {heroBlock ? (
                            <DeckSlide
                              block={{ ...heroBlock, titleStyle: look.title }}
                              index={0}
                              total={visibleBlocks.length}
                              title={title}
                              colors={lookColors}
                              fontStyle={look.fontStyle}
                              layoutVariant={look.layout}
                              overlayStrength={look.overlay}
                              referenceImages={
                                heroSampleUrl ? [heroSampleUrl] : referenceImages
                              }
                            />
                          ) : null}
                        </span>
                        <span className="deck-look__name">{look.name}</span>
                        <span className="deck-look__tagline">{look.tagline}</span>
                      </button>
                    );
                  })}
                </div>
              </section>
                </>
              ) : null}

              {panel === "title" ? (
                <>
              <section className="space-y-3">
                <div className="flex items-center justify-between border-b border-white/8 pb-2">
                  <span className="text-[10px] font-bold uppercase tracking-[0.28em] text-white/35">
                    Title slide
                  </span>
                  <span className="text-[9px] font-semibold uppercase tracking-[0.2em] text-white/30">
                    {TITLE_STYLE_OPTIONS.find((option) => option.id === titleStyle)?.name}
                  </span>
                </div>
                <div className="grid grid-cols-1 gap-3" role="radiogroup" aria-label="Title slide style">
                  {TITLE_STYLE_OPTIONS.map((option) => (
                    <button
                      key={option.id}
                      type="button"
                      role="radio"
                      aria-checked={titleStyle === option.id}
                      onClick={() => setTitleStyle(option.id)}
                      title={option.detail}
                      className={cn("deck-look", titleStyle === option.id && "deck-look--active")}
                    >
                      <span className="deck-look__thumb" aria-hidden>
                        {heroBlock ? (
                          <DeckSlide
                            {...slideTheme}
                            block={{ ...heroBlock, titleStyle: option.id }}
                            index={0}
                            total={visibleBlocks.length}
                          />
                        ) : null}
                      </span>
                      <span className="deck-look__name">{option.name}</span>
                      <span className="deck-look__tagline">{option.detail}</span>
                    </button>
                  ))}
                </div>
              </section>
                </>
              ) : null}

              {panel === "fonts" ? (
                <>
              <section className="space-y-3">
                <div className="border-b border-white/8 pb-2 text-[10px] font-bold uppercase tracking-[0.28em] text-white/35">
                  Typography
                </div>
                <div className="grid grid-cols-3 gap-1.5" role="radiogroup" aria-label="Font collection">
                  {TYPOGRAPHY_COLLECTIONS.map((collection) => {
                    const active = collection.id === fontStyle;
                    return (
                      <button
                        key={collection.id}
                        type="button"
                        role="radio"
                        aria-checked={active}
                        onClick={() => setFontStyle(collection.id)}
                        title={`${collection.faces.join(" + ")} · ${collection.mood}`}
                        className={cn(
                          "deck-font-tile",
                          active && "deck-font-tile--active",
                        )}
                      >
                        <span
                          className="deck-font-tile__sample"
                          style={{
                            fontFamily: collection.display,
                            fontWeight: collection.displayWeight,
                            fontStyle: collection.displayItalic ? "italic" : "normal",
                            letterSpacing: collection.displayTracking,
                          }}
                        >
                          {collection.displayCase === "uppercase" ? "AG" : "Ag"}
                        </span>
                        <span className="deck-font-tile__name">{collection.name}</span>
                        <span
                          className="deck-font-tile__trio"
                          aria-hidden
                        >
                          <span style={{ fontFamily: collection.body }}>Aa</span>
                          <span style={{ fontFamily: collection.mono }}>01</span>
                        </span>
                      </button>
                    );
                  })}
                </div>
                <dl className="deck-trio">
                  {(["Heading", "Body", "Mono"] as const).map((role, roleIndex) => {
                    const trio = getTypographyCollection(fontStyle);
                    const family = [trio.display, trio.body, trio.mono][roleIndex];
                    return (
                      <div key={role} className="deck-trio__row">
                        <dt>{role}</dt>
                        <dd style={{ fontFamily: family }}>{trio.faces[roleIndex]}</dd>
                      </div>
                    );
                  })}
                </dl>
                <p className="text-[9px] leading-relaxed text-white/35">
                  {getTypographyCollection(fontStyle).mood} · trios from fonttrio.xyz
                </p>
              </section>
                </>
              ) : null}

              {panel === "color" ? (
                <>
              <section className="space-y-3">
                <div className="flex items-center justify-between border-b border-white/8 pb-2">
                  <span className="text-[10px] font-bold uppercase tracking-[0.28em] text-zinc-500/90">
                    Colors
                  </span>
                  <span className="text-[9px] font-semibold uppercase tracking-[0.2em] text-[var(--pd-accent-ink)]/80">
                    {paletteSource === "image"
                      ? "From image"
                      : paletteSource === "custom"
                        ? "Custom"
                        : (STYLE_OPTIONS.find((o) => o.id === paletteSource)
                            ?.label ?? "Preset")}
                  </span>
                </div>
                <div
                  className="deck-palette-sources flex flex-wrap gap-1.5"
                  role="radiogroup"
                  aria-label="Palette source"
                >
                  <button
                    type="button"
                    role="radio"
                    aria-checked={paletteSource === "image"}
                    onClick={matchHeroImage}
                    title="Sample colors from the active reference still"
                    className={cn(
                      "deck-chip",
                      paletteSource === "image" && "deck-chip--active",
                    )}
                  >
                    <span
                      className="deck-chip__dot"
                      style={{
                        background: heroSampleUrl
                          ? `url("${heroSampleUrl}") center / cover`
                          : colors.primary,
                      }}
                      aria-hidden
                    />
                    Image
                  </button>
                  {STYLE_OPTIONS.map((option) => {
                    const preset = stylePresets[option.id];
                    return (
                      <button
                        key={option.id}
                        type="button"
                        role="radio"
                        aria-checked={paletteSource === option.id}
                        onClick={() => applyStylePreset(option.id)}
                        title={option.detail}
                        className={cn(
                          "deck-chip",
                          paletteSource === option.id && "deck-chip--active",
                        )}
                      >
                        <span
                          className="deck-chip__dot"
                          style={{
                            background: `linear-gradient(135deg, ${preset.accent} 0 50%, ${preset.primary} 50% 100%)`,
                          }}
                          aria-hidden
                        />
                        {option.label}
                      </button>
                    );
                  })}
                </div>
                <div className="grid grid-cols-4 gap-1.5">
                  {(
                    [
                      { key: "primary", label: "Main" },
                      { key: "secondary", label: "Alt" },
                      { key: "accent", label: "Accent" },
                      { key: "tertiary", label: "Tone" },
                      { key: "background", label: "Base" },
                      { key: "surface", label: "Panel" },
                      { key: "text", label: "Type" },
                      { key: "muted", label: "Muted" },
                    ] as const
                  ).map((swatch) => {
                    const value = colors[swatch.key];
                    return (
                      <label
                        key={swatch.key}
                        className="deck-swatch group relative flex min-w-0 cursor-pointer flex-col overflow-hidden rounded-[4px] border border-white/[0.09] bg-black/30 transition-[border-color,transform] hover:-translate-y-px hover:border-white/25 focus-within:border-[var(--pd-accent)]"
                        title={`${swatch.label} · ${value} — click to edit`}
                      >
                        <span
                          className="block aspect-[1.6/1] w-full"
                          style={{ backgroundColor: value }}
                        />
                        <span className="flex items-center justify-between gap-1 border-t border-black/50 bg-[#0b0b0e] px-1.5 py-1">
                          <span className="truncate text-[8px] font-semibold uppercase tracking-[0.14em] text-zinc-400/90">
                            {swatch.label}
                          </span>
                          <span className="font-mono text-[7.5px] uppercase text-zinc-500/80 opacity-0 transition-opacity group-hover:opacity-100">
                            {value.replace("#", "")}
                          </span>
                        </span>
                        {/* Native picker sits over the swatch so a click always opens it. */}
                        <input
                          type="color"
                          value={/^#[0-9a-f]{6}$/i.test(value) ? value : "#000000"}
                          onChange={(event) =>
                            handleColorChange(swatch.key, event.target.value)
                          }
                          aria-label={`${swatch.label} color`}
                          className="absolute inset-0 h-full w-full cursor-pointer opacity-0"
                        />
                      </label>
                    );
                  })}
                </div>
                <p className="text-[9px] leading-relaxed text-white/30">
                  Click a swatch to set it by hand. Image re-samples the active still.
                </p>
              </section>

              <section className="space-y-3">
                <div className="flex items-center justify-between border-b border-white/8 pb-2">
                  <span className="text-[10px] font-bold uppercase tracking-[0.28em] text-white/30">
                    Overlay
                  </span>
                  <span className="text-[10px] font-bold uppercase tracking-[0.2em] text-white/48">
                    {overlayStrength}%
                  </span>
                </div>
                <div className="rounded-[4px] border border-white/10 bg-[#111117] px-3 py-3.5 shadow-[inset_0_1px_0_rgba(255,255,255,0.03)]">
                  <div className="space-y-3">
                    <div>
                      <div className="mb-2 flex items-center justify-between text-[9px] font-semibold uppercase tracking-[0.18em] text-white/42">
                        <span>Amount</span>
                        <span>{overlayStrength}%</span>
                      </div>
                      <input
                        type="range"
                        min={0}
                        max={100}
                        value={overlayStrength}
                        onChange={(event) =>
                          setOverlayStrength(Number(event.target.value))
                        }
                        className="deck-rect-range w-full"
                        style={{
                          background: `linear-gradient(90deg, var(--pd-accent) 0%, var(--pd-accent) ${overlayStrength}%, rgba(255,255,255,0.09) ${overlayStrength}%, rgba(255,255,255,0.09) 100%)`,
                        }}
                      />
                      <div className="mt-2 flex justify-between text-[9px] uppercase tracking-[0.18em] text-white/25">
                        <span>Show image</span>
                        <span>Dark wash</span>
                      </div>
                    </div>
                  </div>
                </div>
              </section>
                </>
              ) : null}

              {panel === "slides" ? (
                <>
              {selectedBlock ? (
                <section className="space-y-3">
                  <div className="flex items-center justify-between border-b border-white/8 pb-2">
                    <span className="text-[10px] font-bold uppercase tracking-[0.28em] text-white/35">
                      Selected slide
                    </span>
                    <span className="text-[9px] font-semibold uppercase tracking-[0.2em] text-[var(--pd-accent-ink)]/80">
                      {selectedBlock.type}
                    </span>
                  </div>
                  <label className="block space-y-1.5">
                    <span className="text-[9px] font-semibold uppercase tracking-[0.18em] text-white/40">
                      Title
                    </span>
                    <input
                      value={selectedBlock.title}
                      onChange={(event) =>
                        updateSelectedBlock({ title: event.target.value })
                      }
                      className="h-10 w-full rounded-[4px] border border-white/10 bg-[#121218] px-3 text-[0.9rem] text-white outline-none focus:border-[var(--pd-accent)]"
                    />
                  </label>
                  <label className="block space-y-1.5">
                    <span className="text-[9px] font-semibold uppercase tracking-[0.18em] text-white/40">
                      Copy
                    </span>
                    <textarea
                      value={selectedBlock.content}
                      onChange={(event) =>
                        updateSelectedBlock({ content: event.target.value })
                      }
                      rows={4}
                      className="w-full resize-y rounded-[4px] border border-white/10 bg-[#121218] px-3 py-2 text-[0.82rem] leading-relaxed text-white outline-none focus:border-[var(--pd-accent)]"
                    />
                  </label>
                  {selectedBlock.type === "hero" ? (
                    <p className="text-[9px] leading-relaxed text-white/35">
                      Pick how the title is set under Title slide.
                    </p>
                  ) : (
                  <div className="flex items-center gap-1.5" role="radiogroup" aria-label="Slide layout">
                    {(["A", "B"] as const).map((variant) => (
                      <button
                        key={variant}
                        type="button"
                        role="radio"
                        aria-checked={selectedBlock.layout === variant}
                        onClick={() => updateSelectedBlock({ layout: variant })}
                        className={cn(
                          "deck-chip",
                          selectedBlock.layout === variant && "deck-chip--active",
                        )}
                      >
                        Layout {variant}
                      </button>
                    ))}
                    <span className="ml-auto text-[9px] text-white/30">
                      Click any slide to edit it
                    </span>
                  </div>
                  )}
                </section>
              ) : null}

              <section className="space-y-3">
                <div className="border-b border-white/8 pb-2 text-[10px] font-bold uppercase tracking-[0.28em] text-white/35">
                  Layout
                </div>
                <div className="flex flex-col gap-1.5">
                  {LAYOUT_OPTIONS.map((option) => (
                    <button
                      key={option.id}
                      type="button"
                      onClick={() => applyDeckLayout(option.id)}
                      className={cn(
                        "relative w-full rounded-[3px] border px-3 pb-4 pt-2.5 text-left outline-none ring-0 transition-all focus-visible:border-[color:color-mix(in_srgb,var(--pd-accent)_35%,transparent)] focus-visible:ring-2 focus-visible:ring-[color:color-mix(in_srgb,var(--pd-accent)_25%,transparent)]",
                        layoutVariant === option.id
                          ? "border-[color:color-mix(in_srgb,var(--pd-accent)_18%,transparent)] bg-[var(--pd-accent-soft)] text-[var(--pd-accent-ink)] shadow-[inset_0_1px_0_rgba(255,255,255,0.04)]"
                          : "border-white/10 bg-[#111117] text-white/50 hover:border-white/14 hover:text-white/80",
                      )}
                    >
                      <span
                        className={cn(
                          "block text-[11px] font-semibold uppercase tracking-[0.12em]",
                          layoutVariant === option.id
                            ? "text-[var(--pd-accent-ink)]"
                            : "text-white/72",
                        )}
                      >
                        {option.name}
                      </span>
                      <p
                        className={cn(
                          "mt-1.5 w-full pr-6 text-[9px] leading-snug",
                          layoutVariant === option.id
                            ? "text-[var(--pd-accent-ink)]/75"
                            : "text-white/35",
                        )}
                      >
                        {option.detail}
                      </p>
                      <span
                        className={cn(
                          "pointer-events-none absolute bottom-1.5 right-2 font-mono text-[10px] uppercase tracking-[0.18em]",
                          layoutVariant === option.id
                            ? "text-[var(--pd-accent-ink)]/55"
                            : "text-white/22",
                        )}
                        aria-hidden={true}
                      >
                        {option.short}
                      </span>
                    </button>
                  ))}
                </div>
              </section>

              <section className="space-y-3">
                <div className="flex items-center justify-between border-b border-white/8 pb-2">
                  <span className="text-[10px] font-bold uppercase tracking-[0.28em] text-zinc-500/90">
                    Blocks
                  </span>
                  <span className="text-[10px] font-bold uppercase tracking-[0.2em] text-zinc-500/80">
                    {visibleBlocks.length}/{blocks.length} visible
                  </span>
                </div>
                <div className="space-y-2">
                  {blocks.map((block) => (
                    <div
                      key={block.id}
                      draggable
                      onClick={() => setSelectedBlockId(block.id)}
                      onDragStart={() => handleDragStart(block.id)}
                      onDragOver={(event) => handleDragOver(event, block.id)}
                      onDrop={() => handleDrop(block.id)}
                      onDragEnd={handleDragEnd}
                      className={cn(
                        "flex cursor-grab select-none items-center gap-2.5 rounded-[4px] border px-2.5 py-2.5 transition-[border-color,background-color,opacity,box-shadow,transform] active:cursor-grabbing",
                        draggedBlock === block.id && "opacity-50",
                        !block.visible && "opacity-[0.48]",
                        selectedBlockId === block.id
                          ? "border-[color:color-mix(in_srgb,var(--pd-accent)_15%,transparent)] bg-[var(--pd-accent-soft)] shadow-[inset_0_1px_0_rgba(255,255,255,0.04)]"
                          : dragOverBlock === block.id
                            ? "border-[color:color-mix(in_srgb,var(--pd-accent)_22%,transparent)] bg-white/[0.02] translate-y-[-1px]"
                            : "border-white/[0.08] bg-[#0c0c10]",
                      )}
                    >
                      <span
                        className="shrink-0 text-white/22"
                        aria-hidden={true}
                      >
                        <DragHandleDots2Icon className="h-4 w-4" />
                      </span>
                      <span
                        className={cn(
                          "min-w-0 flex-1 text-[10px] font-semibold uppercase tracking-[0.14em] text-zinc-200/78",
                          !block.visible && "text-zinc-500/90",
                        )}
                      >
                        {block.title}
                      </span>
                      <div className="flex shrink-0 items-center gap-0.5">
                        <button
                          type="button"
                          onClick={(event) => {
                            event.stopPropagation();
                            toggleBlockLock(block.id);
                          }}
                          className={cn(
                            "rounded p-1.5 transition-colors",
                            block.locked
                              ? "text-[var(--pd-accent)] hover:text-[var(--pd-accent-ink)]"
                              : "text-zinc-500/90 hover:text-zinc-400/90",
                          )}
                          title={block.locked ? "Unlock block" : "Lock block"}
                        >
                          {block.locked ? (
                            <LockClosedIcon className="h-4 w-4" />
                          ) : (
                            <LockOpen1Icon className="h-4 w-4" />
                          )}
                        </button>
                        <button
                          type="button"
                          onClick={(event) => {
                            event.stopPropagation();
                            toggleBlockVisibility(block.id);
                          }}
                          className={cn(
                            "rounded p-1.5 transition-colors",
                            block.visible
                              ? "text-[var(--pd-accent)] hover:text-[var(--pd-accent-ink)]"
                              : "text-zinc-500/50 hover:text-zinc-400/70",
                          )}
                          title={block.visible ? "Hide block" : "Show block"}
                        >
                          {block.visible ? (
                            <EyeOpenIcon className="h-4 w-4" />
                          ) : (
                            <EyeNoneIcon className="h-4 w-4" />
                          )}
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </section>

              <section className="space-y-3">
                <div className="flex items-center gap-3 border-b border-white/8 pb-2">
                  <span className="text-[10px] font-bold uppercase tracking-[0.28em] text-white/35">
                    Images
                  </span>
                  <span className="text-[10px] font-bold uppercase tracking-[0.2em] text-[var(--pd-accent)]">
                    {referenceImages.filter(Boolean).length}/10
                  </span>
                </div>
                <div className="grid grid-cols-5 gap-2">
                  {Array.from({ length: 10 }).map((_, index) => {
                    const image = referenceImages[index];
                    const isActive =
                      index === activeImageIndex && Boolean(image);
                    return (
                      <button
                        key={index}
                        onClick={() => {
                          if (image) {
                            setActiveImageIndex(index);
                          } else {
                            fileInputRef.current?.click();
                          }
                        }}
                        title={
                          sourceImageTitles[index] || `Reference ${index + 1}`
                        }
                        className={cn(
                          "relative aspect-[4/3] overflow-hidden rounded-[3px] border text-white/30 transition-all",
                          image
                            ? isActive
                              ? "border-[var(--pd-accent)] shadow-[0_0_0_1px_color-mix(in_srgb,var(--pd-accent)_42%,transparent)]"
                              : "border-white/10 hover:border-white/20"
                            : "border-dashed border-white/10 bg-white/[0.02]",
                        )}
                      >
                        {image ? (
                          <img
                            src={image}
                            alt={`Reference ${index + 1}`}
                            className="absolute inset-0 h-full w-full object-cover"
                          />
                        ) : (
                          <span className="absolute inset-0 flex items-center justify-center text-sm">
                            +
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>
              </section>

              <section className="space-y-3">
                <div className="border-b border-white/8 pb-2 text-[10px] font-bold uppercase tracking-[0.28em] text-white/35">
                  Present transition
                </div>
                <div className="flex flex-wrap gap-1.5" role="radiogroup" aria-label="Present Live transition">
                  {SCROLL_FX_OPTIONS.map((option) => (
                    <button
                      key={option.id}
                      type="button"
                      role="radio"
                      aria-checked={scrollFx === option.id}
                      onClick={() => setScrollFx(option.id)}
                      title={option.detail}
                      className={cn(
                        "deck-chip",
                        scrollFx === option.id && "deck-chip--active",
                      )}
                    >
                      {option.label}
                    </button>
                  ))}
                </div>
                <p className="text-[9px] leading-relaxed text-white/35">
                  {SCROLL_FX_OPTIONS.find((o) => o.id === scrollFx)?.detail}
                </p>
              </section>
                </>
              ) : null}
            </div>
          </div>

          <div className="border-t border-white/8 px-5 py-4">
            <button
              onClick={() => setIsPreviewOpen(true)}
              className="flex w-full items-center justify-center gap-2 rounded-[4px] bg-[var(--pd-accent)] px-4 py-4 text-[12px] font-bold uppercase tracking-[0.16em] text-[var(--pd-accent-contrast-text)] shadow-[inset_0_-1px_0_rgba(0,0,0,0.12)] transition-[filter] hover:brightness-105"
            >
              ▶ Present Live
            </button>
            <div className="mt-2 grid grid-cols-2 gap-2">
              <button
                onClick={() => void exportToPDF()}
                disabled={isExporting}
                aria-busy={isExporting}
                className="rounded-[4px] border border-white/12 px-4 py-3 text-[12px] font-semibold text-white/72 transition-colors hover:text-white disabled:opacity-50"
              >
                {isExporting ? "Exporting…" : "Export PDF"}
              </button>
              <button
                onClick={resetToDefaults}
                className="rounded-[4px] border border-white/12 px-4 py-3 text-[12px] font-semibold text-white/72 transition-colors hover:text-white"
              >
                Reset
              </button>
            </div>
          </div>
        </aside>

        <div
          className="flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden"
          style={{ fontFamily: chromeFont }}
        >
          <div className="sticky top-0 z-30 shrink-0 border-b border-white/8 bg-[#09090b]/96 px-5 py-4 backdrop-blur-md">
            <div className="flex flex-wrap items-center gap-3 text-sm">
              <span className="text-white/42">Deck workspace</span>
              <span className="text-white/18">|</span>
              <span className="text-[10px] uppercase tracking-[0.28em] text-white/28">
                DECK /
              </span>
              <span className="text-[1.05rem] font-semibold text-white/88">
                {title}
              </span>
              <span className="border border-white/10 px-3 py-1 text-[11px] font-semibold uppercase tracking-[0.14em] text-white/62">
                {activeLookName}
              </span>
              <span className="border border-[var(--pd-accent)]/45 bg-[var(--pd-accent-soft)] px-3 py-1 text-[11px] font-semibold uppercase tracking-[0.14em] text-[var(--pd-accent)]">
                FX · {scrollFx.toUpperCase()}
              </span>
              <span className="border border-white/10 px-3 py-1 text-[11px] font-semibold uppercase tracking-[0.14em] text-white/62">
                {visibleBlocks.length} BLOCKS
              </span>
              <div className="flex-1" />
              {saveStatus === "saving" ? (
                <span className="text-[10px] uppercase tracking-[0.22em] text-white/45">
                  Saving...
                </span>
              ) : null}
              {saveStatus === "saved" ? (
                <span className="text-[10px] uppercase tracking-[0.22em] text-[var(--pd-accent-ink)]">
                  Saved
                </span>
              ) : null}
              {saveStatus === "error" ? (
                <span className="text-[10px] uppercase tracking-[0.22em] text-red-300/80">
                  Save failed
                </span>
              ) : null}
              {saveStatus === "idle" ? (
                <span className="text-[10px] uppercase tracking-[0.22em] text-white/28">
                  Unsaved
                </span>
              ) : null}
              <button
                onClick={() => setSidebarOpen((value) => !value)}
                className="rounded-[4px] border border-white/12 px-3 py-2 text-[10px] font-semibold uppercase tracking-[0.22em] text-white/72 lg:hidden"
              >
                {sidebarOpen ? "Hide edit" : "Show edit"}
              </button>
              <button
                onClick={() => setIsPreviewMode((value) => !value)}
                className={cn(
                  "rounded-[4px] border px-4 py-2 text-[10px] font-semibold uppercase tracking-[0.22em] transition-colors",
                  isPreviewMode
                    ? "border-[var(--pd-accent)] bg-[var(--pd-accent-soft)] text-[var(--pd-accent-ink)]"
                    : "border-white/12 text-white/62 hover:text-white",
                )}
              >
                {isPreviewMode ? "Edit" : "Preview"}
              </button>
              <button
                onClick={() => setIsPreviewOpen(true)}
                className="rounded-[4px] bg-[var(--pd-accent)] px-4 py-2 text-[10px] font-bold uppercase tracking-[0.22em] text-[var(--pd-accent-contrast-text)] hover:brightness-105"
              >
                Present
              </button>
            </div>
          </div>

          <main className="min-h-0 flex-1 overflow-y-auto overscroll-contain bg-[#050507]">
            <div className="px-6 py-6">
              {selectedBlock && !isPreviewMode ? (
                <div className="deck-selected-bar mx-auto mb-3 flex w-full max-w-[880px] flex-wrap items-center justify-between gap-3 border border-white/8 bg-[#0b0b0d] px-4 py-3 text-[11px] uppercase tracking-[0.18em] text-white/45">
                  <span>
                    Selected ·{" "}
                    <span className="text-white/78">
                      {selectedBlock.title}
                    </span>
                  </span>
                  <span className="font-medium text-[var(--pd-accent)]">
                    {LAYOUT_OPTIONS.find((o) => o.id === layoutVariant)?.name ??
                      "Layout A"}
                  </span>
                </div>
              ) : null}
              <div ref={previewRef} className="deck-preview-frame mx-auto w-full max-w-[880px]">
                <DeckCanvasPage
                  title={title}
                  blocks={blocks}
                  colors={colors}
                  referenceImages={referenceImages}
                  selectedBlockId={isExporting ? "" : selectedBlockId}
                  onSelectBlock={(blockId) => {
                    setSelectedBlockId(blockId);
                    setPanel("slides");
                  }}
                  fontStyle={fontStyle}
                  layoutVariant={layoutVariant}
                  overlayStrength={overlayStrength}
                  editable={!isPreviewMode && !isExporting}
                />
              </div>
            </div>
          </main>
        </div>
      </div>

      {isPreviewOpen && (
        <DeckPresenter
          title={title}
          fx={scrollFx}
          accent={colors.accent}
          background={colors.background}
          onClose={() => setIsPreviewOpen(false)}
          slides={presentationSlides}
        />
      )}
    </div>
  );
}
