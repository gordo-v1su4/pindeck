/**
 * Deck → PDF export.
 *
 * Uses modern-screenshot (SVG foreignObject) instead of html2canvas: the
 * browser itself paints each slide, so Tailwind v4 colors (`oklab()`,
 * `oklch()`, `color-mix()`, `color()`) and container-query units render
 * exactly as on screen. html2canvas 1.x throws on those color functions, which
 * is what made every export fail.
 *
 * Remote images are inlined through `fetch`. When a host refuses CORS the
 * image is replaced with a flat placeholder instead of failing the export or
 * tainting the canvas.
 */

const PAGE_WIDTH = 1920;
const PAGE_HEIGHT = 1080;
const MAX_SCALE = 3;
const JPEG_QUALITY = 0.92;

/** 1×1 dark pixel used where an image could not be fetched. */
const PLACEHOLDER_IMAGE =
  "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=";

export type DeckPdfResult = {
  pages: number;
  missingImages: number;
};

export type DeckPdfOptions = {
  slides: HTMLElement[];
  fileName: string;
  backgroundColor: string;
  onProgress?: (current: number, total: number) => void;
};

export function sanitizePdfFileName(name: string): string {
  const cleaned = name
    .trim()
    .replace(/[\\/:*?"<>|]+/g, "-")
    .replace(/\s+/g, " ")
    .slice(0, 120);
  return `${cleaned || "deck"}.pdf`;
}

/** Wait for the browser to paint pending React updates. */
export function nextPaint(): Promise<void> {
  return new Promise((resolve) => {
    requestAnimationFrame(() => requestAnimationFrame(() => resolve()));
  });
}

async function waitForImages(root: HTMLElement): Promise<void> {
  const pending = Array.from(root.querySelectorAll("img")).filter(
    (img) => !img.complete,
  );
  await Promise.all(
    pending.map(
      (img) =>
        new Promise<void>((resolve) => {
          const done = () => resolve();
          img.addEventListener("load", done, { once: true });
          img.addEventListener("error", done, { once: true });
          window.setTimeout(done, 8000);
        }),
    ),
  );
}

export async function exportDeckPdf({
  slides,
  fileName,
  backgroundColor,
  onProgress,
}: DeckPdfOptions): Promise<DeckPdfResult> {
  if (slides.length === 0) {
    throw new Error("No slides to export");
  }

  const [{ domToCanvas }, { jsPDF }] = await Promise.all([
    import("modern-screenshot"),
    import("jspdf"),
  ]);

  if ("fonts" in document) {
    await document.fonts.ready;
  }

  const pdf = new jsPDF({
    orientation: "landscape",
    unit: "pt",
    format: [PAGE_WIDTH, PAGE_HEIGHT],
    compress: true,
  });

  // jsPDF only understands hex here; slide canvases still get the real value.
  const pageFill = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.test(backgroundColor)
    ? backgroundColor
    : "#000000";
  let missingImages = 0;

  for (let index = 0; index < slides.length; index += 1) {
    const slide = slides[index];
    onProgress?.(index + 1, slides.length);
    await waitForImages(slide);

    const width = slide.offsetWidth || 1;
    const scale = Math.min(MAX_SCALE, Math.max(1, PAGE_WIDTH / width));

    const canvas = await domToCanvas(slide, {
      scale,
      backgroundColor,
      timeout: 30000,
      // Drop the editor's frame border/shadow from the captured root.
      style: { border: "none", boxShadow: "none" },
      fetch: {
        requestInit: { mode: "cors", cache: "force-cache" },
        placeholderImage: () => {
          missingImages += 1;
          return PLACEHOLDER_IMAGE;
        },
      },
    });

    // Slides are 16:9 but rounding can leave them a pixel off: fit, then center.
    const ratio = Math.min(
      PAGE_WIDTH / canvas.width,
      PAGE_HEIGHT / canvas.height,
    );
    const drawWidth = canvas.width * ratio;
    const drawHeight = canvas.height * ratio;
    const x = (PAGE_WIDTH - drawWidth) / 2;
    const y = (PAGE_HEIGHT - drawHeight) / 2;

    if (index > 0) {
      pdf.addPage([PAGE_WIDTH, PAGE_HEIGHT], "landscape");
    }

    pdf.setFillColor(pageFill);
    pdf.rect(0, 0, PAGE_WIDTH, PAGE_HEIGHT, "F");
    pdf.addImage(
      canvas.toDataURL("image/jpeg", JPEG_QUALITY),
      "JPEG",
      x,
      y,
      drawWidth,
      drawHeight,
      undefined,
      "FAST",
    );

    // Release the large backing store before the next slide.
    canvas.width = 0;
    canvas.height = 0;
  }

  pdf.save(fileName);
  return { pages: slides.length, missingImages };
}
