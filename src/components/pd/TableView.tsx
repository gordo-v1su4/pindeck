import React, { useEffect, useState, useMemo, useCallback } from "react";
import { useQuery, useMutation } from "convex/react";
import { api } from "../../../convex/_generated/api";
import type { Id } from "../../../convex/_generated/dataModel";
import { PinChip, PinSwatches } from "@/components/ui/pindeck";
import { Tooltip } from "@radix-ui/themes";
import type { LibraryFilters } from "@/lib/libraryFilters";
import {
  applyLibraryFilters,
  normalizeLibraryGroup,
} from "@/lib/libraryFilters";
import { downloadImages } from "@/lib/imageDownload";
import { toast } from "sonner";
import { SmartImage } from "@/components/SmartImage";
import { getPaletteTagColorForLabel } from "@/lib/utils";

type SortDir = "asc" | "desc";
type SortKey =
  | "uploadedAt"
  | "title"
  | "group"
  | "genre"
  | "shot"
  | "style"
  | "tags"
  | "sref"
  | "likes"
  | "views";
type ColumnKey =
  | "date"
  | "group"
  | "genre"
  | "shot"
  | "style"
  | "tags"
  | "palette"
  | "sref"
  | "likes"
  | "views";

/** Deduped numeric tokens for `--sref`-style chips (supports multiple numbers in one cell). */
function parseSrefIds(raw: string | undefined): string[] {
  const s = raw?.trim();
  if (!s) return [];
  const matches = s.match(/\d+/g);
  if (!matches?.length) return [];
  const seen = new Set<string>();
  const out: string[] = [];
  for (const m of matches) {
    if (seen.has(m)) continue;
    seen.add(m);
    out.push(m);
  }
  return out;
}

function hasMissingMetadata(image: any): boolean {
  return !(
    image.group?.trim() &&
    image.genre?.trim() &&
    image.shot?.trim() &&
    image.style?.trim()
  );
}

const oneLineCell: React.CSSProperties = {
  overflow: "hidden",
  textOverflow: "ellipsis",
  whiteSpace: "nowrap",
};

function getImageTimestamp(image: any): number {
  return numberOrZero(image.uploadedAt) || numberOrZero(image._creationTime);
}

function formatImageTimestamp(value: number | undefined) {
  if (!value) return "—";
  const date = new Intl.DateTimeFormat(undefined, {
    month: "short",
    day: "numeric",
  }).format(new Date(value));
  const time = new Intl.DateTimeFormat(undefined, {
    hour: "numeric",
    minute: "2-digit",
  })
    .format(new Date(value))
    .replace(/\s/g, "")
    .replace(/AM$/i, "a")
    .replace(/PM$/i, "p");
  return `${date} ${time}`;
}

function numberOrZero(value: unknown): number {
  return typeof value === "number" && Number.isFinite(value) ? value : 0;
}

function textSortValue(value: unknown): string {
  if (Array.isArray(value)) return value.join(" ");
  return typeof value === "string" ? value.trim().toLowerCase() : "";
}

function getSortValue(image: any, key: SortKey): string | number {
  switch (key) {
    case "uploadedAt":
      return getImageTimestamp(image);
    case "group":
      return normalizeLibraryGroup(image.group).toLowerCase();
    case "tags":
      return textSortValue(image.tags);
    case "likes":
    case "views":
      return numberOrZero(image[key]);
    default:
      return textSortValue(image[key]);
  }
}

interface TableViewProps {
  search: string;
  onOpenImage: (img: any) => void;
  libraryFilter: LibraryFilters;
  /** When provided, avoids a duplicate `images.list` subscription. */
  images?: any[] | undefined;
  visibleColumns: Record<ColumnKey, boolean>;
  columnWidths: Record<string, number>;
  onColumnWidthsChange: React.Dispatch<React.SetStateAction<Record<string, number>>>;
}

const DEFAULT_COLUMN_WIDTHS: Record<"title" | ColumnKey, number> = {
  title: 360, date: 104, group: 118, genre: 78, shot: 120, style: 86,
  tags: 340, palette: 128, sref: 170, likes: 38, views: 46,
};

export function TableView({
  search,
  onOpenImage,
  libraryFilter,
  images: imagesProp,
  visibleColumns,
  columnWidths,
  onColumnWidthsChange,
}: TableViewProps) {
  const tableScrollRef = React.useRef<HTMLDivElement>(null);
  const [tableWidth, setTableWidth] = useState(0);
  const columnDrag = React.useRef<{
    key: string; nextKey: string; x: number; width: number; nextWidth: number; weight: number;
  } | null>(null);
  const queriedImages = useQuery(
    api.images.list,
    imagesProp === undefined ? { limit: 1000 } : "skip",
  );
  const images = imagesProp ?? queriedImages;
  const imagesLoaded = images !== undefined;
  useEffect(() => {
    const element = tableScrollRef.current;
    if (!element) return;
    const observer = new ResizeObserver(() => {
      if (columnDrag.current) return; // skip resize updates during active column drag
      setTableWidth(element.clientWidth);
    });
    observer.observe(element);
    return () => observer.disconnect();
  }, [imagesLoaded]);
  const loggedInUser = useQuery(api.auth.loggedInUser);
  const enqueueMetadataRefresh = useMutation(api.images.enqueueMetadataRefresh);
  const removeMany = useMutation(api.images.removeMany);
  const createBoardFromImages = useMutation(api.boards.createFromImages);
  const createDeckFromImages = useMutation(api.decks.createFromImages);
  const [refreshBusy, setRefreshBusy] = useState(false);
  const [selectionBusy, setSelectionBusy] = useState(false);
  const [refreshStatus, setRefreshStatus] = useState<{
    tone: "working" | "success" | "error";
    copy: string;
    imageIds?: Id<"images">[];
    expectMetadata?: boolean;
    expectPalette?: boolean;
    startedAt?: number;
  } | null>(null);
  const [deleteConfirmOpen, setDeleteConfirmOpen] = useState(false);
  const [selectedIds, setSelectedIds] = useState<Set<Id<"images">>>(new Set());
  const [sort, setSort] = useState<{ by: SortKey; dir: SortDir }>({
    by: "uploadedAt",
    dir: "desc",
  });

  const handleRefreshMetadata = useCallback(async () => {
    const ids = Array.from(selectedIds);
    if (ids.length === 0) {
      setRefreshStatus({
        tone: "error",
        copy: "Select one or more rows before generating metadata and palettes.",
      });
      toast.error("Select rows first.");
      return;
    }
    const targetCopy = `${ids.length} selected image${ids.length === 1 ? "" : "s"}`;
    setRefreshBusy(true);
    setRefreshStatus({
      tone: "working",
      copy: `Generating metadata and sampled palettes for ${targetCopy}...`,
      imageIds: ids,
      expectMetadata: true,
      expectPalette: true,
      startedAt: Date.now(),
    });
    try {
      const selectedImages =
        ids.length && images
          ? ids
              .map((id) => images.find((image) => image._id === id))
              .filter(Boolean)
          : [];
      const missingPaletteBefore = selectedImages.filter(
        (image: any) => !image.colors?.length,
      ).length;

      const r = await enqueueMetadataRefresh({
        onlyMissing: false,
        forceAll: true,
        imageIds: ids,
      });
      const paletteScheduled = r.paletteScheduled;
      const scheduledImageIds = (r.scheduledImageIds ?? []) as Id<"images">[];

      if (paletteScheduled > 0 || r.metadataScheduled > 0) {
        setRefreshStatus({
          tone: "working",
          copy: `Processing ${r.metadataScheduled} metadata and ${r.paletteScheduled} palette job${r.metadataScheduled + r.paletteScheduled === 1 ? "" : "s"} for ${scheduledImageIds.length || ids.length} selected image${(scheduledImageIds.length || ids.length) === 1 ? "" : "s"}...`,
          imageIds: scheduledImageIds.length ? scheduledImageIds : ids,
          expectMetadata: r.metadataScheduled > 0,
          expectPalette: r.paletteScheduled > 0,
          startedAt: Date.now(),
        });
      } else {
        setRefreshStatus({
          tone: missingPaletteBefore ? "error" : "success",
          copy: missingPaletteBefore
            ? `Could not start palette sampling for ${missingPaletteBefore} selected image${missingPaletteBefore === 1 ? "" : "s"}.`
            : `Selected image${selectedImages.length === 1 ? "" : "s"} already have metadata and palettes.`,
        });
      }
    } catch (e) {
      console.error(e);
      setRefreshStatus({
        tone: "error",
        copy: "Could not queue metadata generation. Check sign-in and Convex deploy status.",
      });
      toast.error("Could not schedule refresh (sign in / deploy Convex).");
    } finally {
      setRefreshBusy(false);
    }
  }, [enqueueMetadataRefresh, images, selectedIds]);

  const filtered = useMemo(() => {
    if (!images) return [];
    let data = applyLibraryFilters([...images], libraryFilter);
    if (search) {
      const q = search.toLowerCase();
      data = data.filter(
        (im) =>
          im.title.toLowerCase().includes(q) ||
          im.tags?.some((t: string) => t.toLowerCase().includes(q)) ||
          im.sref?.toLowerCase().includes(q),
      );
    }
    data.sort((a, b) => {
      const dir = sort.dir === "asc" ? 1 : -1;
      const av = getSortValue(a, sort.by);
      const bv = getSortValue(b, sort.by);
      if (typeof av === "number" && typeof bv === "number") {
        return (av - bv) * dir;
      }
      return (
        String(av).localeCompare(String(bv), undefined, {
          numeric: true,
          sensitivity: "base",
        }) * dir
      );
    });
    return data;
  }, [images, libraryFilter, search, sort]);

  const filteredIds = useMemo(
    () => filtered.map((im) => im._id as Id<"images">),
    [filtered],
  );
  const selectedCount = selectedIds.size;
  const isGuest = loggedInUser?.isAnonymous === true;
  const authStateLoading = loggedInUser === undefined;
  const allVisibleSelected =
    filteredIds.length > 0 && filteredIds.every((id) => selectedIds.has(id));

  const toggleSelected = useCallback((id: Id<"images">) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }, []);

  const toggleAllVisible = useCallback(() => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (filteredIds.length > 0 && filteredIds.every((id) => next.has(id))) {
        filteredIds.forEach((id) => next.delete(id));
      } else {
        filteredIds.forEach((id) => next.add(id));
      }
      return next;
    });
  }, [filteredIds]);

  const selectedArray = useCallback(
    () => Array.from(selectedIds),
    [selectedIds],
  );

  useEffect(() => {
    if (
      !refreshStatus ||
      refreshStatus.tone !== "working" ||
      !refreshStatus.imageIds?.length ||
      !images
    )
      return;
    const targets = refreshStatus.imageIds
      .map((id) => images.find((image) => image._id === id))
      .filter(Boolean);
    if (targets.length !== refreshStatus.imageIds.length) return;
    const pending = targets.filter(
      (image: any) => image.aiStatus === "processing",
    );
    const failed = targets.filter(
      (image: any) =>
        image.aiStatus === "failed" &&
        (!image.colors?.length || hasMissingMetadata(image)),
    );
    const missingPalette =
      refreshStatus.expectPalette === false
        ? []
        : targets.filter((image: any) => !image.colors?.length);
    const missingMetadata =
      refreshStatus.expectMetadata === false
        ? []
        : targets.filter(hasMissingMetadata);
    if (
      pending.length === 0 &&
      missingPalette.length === 0 &&
      missingMetadata.length === 0
    ) {
      setRefreshStatus({
        tone: "success",
        copy: `Metadata and palettes updated for ${targets.length} selected image${targets.length === 1 ? "" : "s"}.`,
      });
    } else if (failed.length > 0) {
      setRefreshStatus({
        tone: "error",
        copy: `Metadata or palette generation failed for ${failed.length} selected image${failed.length === 1 ? "" : "s"}. Check the image URL and Convex logs.`,
      });
    } else {
      const elapsed = refreshStatus.startedAt
        ? Date.now() - refreshStatus.startedAt
        : 0;
      if (
        elapsed > 30000 &&
        pending.length === 0 &&
        (missingPalette.length > 0 || missingMetadata.length > 0)
      ) {
        const issue = missingPalette.length
          ? `Palette sampling did not return for ${missingPalette.length} selected image${missingPalette.length === 1 ? "" : "s"}`
          : `Metadata did not fill required fields for ${missingMetadata.length} selected image${missingMetadata.length === 1 ? "" : "s"}`;
        setRefreshStatus({
          tone: "error",
          copy: `${issue}. The server job finished or stalled without updating the row.`,
        });
        return;
      }
      let timeoutId: number | undefined;
      if (
        refreshStatus.startedAt &&
        pending.length === 0 &&
        (missingPalette.length > 0 || missingMetadata.length > 0)
      ) {
        timeoutId = window.setTimeout(
          () => {
            setRefreshStatus((current) => {
              if (!current || current.tone !== "working") return current;
              const issue = missingPalette.length
                ? `Palette sampling did not return for ${missingPalette.length} selected image${missingPalette.length === 1 ? "" : "s"}`
                : `Metadata did not fill required fields for ${missingMetadata.length} selected image${missingMetadata.length === 1 ? "" : "s"}`;
              return {
                tone: "error",
                copy: `${issue}. The server job finished or stalled without updating the row.`,
              };
            });
          },
          Math.max(0, 30000 - elapsed),
        );
      }
      setRefreshStatus((current) => {
        if (!current || current.tone !== "working") return current;
        const pieces = [];
        if (pending.length)
          pieces.push(
            `${pending.length} palette-first job${pending.length === 1 ? "" : "s"} running`,
          );
        if (missingPalette.length)
          pieces.push(`${missingPalette.length} palette pending`);
        if (missingMetadata.length)
          pieces.push(`${missingMetadata.length} metadata pending`);
        const copy = pieces.length
          ? `Processing: ${pieces.join(", ")}...`
          : "Finishing metadata and palette updates...";
        return current.copy === copy ? current : { ...current, copy };
      });
      return () => {
        if (timeoutId !== undefined) window.clearTimeout(timeoutId);
      };
    }
  }, [images, refreshStatus]);

  const handleCreateBoard = useCallback(async () => {
    const ids = selectedArray();
    if (ids.length === 0) return;
    if (isGuest) {
      toast.error("Please sign up or sign in to create a board.");
      return;
    }
    setSelectionBusy(true);
    try {
      const boardId = await createBoardFromImages({ imageIds: ids });
      toast.success(`Created board from ${ids.length} image(s).`);
      console.info("Created board", boardId);
    } catch (e) {
      console.error(e);
      toast.error("Could not create board from selection.");
    } finally {
      setSelectionBusy(false);
    }
  }, [createBoardFromImages, isGuest, selectedArray]);

  const handleCreateDeck = useCallback(async () => {
    const ids = selectedArray();
    if (ids.length === 0) return;
    if (isGuest) {
      toast.error("Please sign up or sign in to create a deck.");
      return;
    }
    setSelectionBusy(true);
    try {
      const deckId = await createDeckFromImages({ imageIds: ids });
      toast.success(`Created deck from ${ids.length} image(s).`);
      console.info("Created deck", deckId);
    } catch (e) {
      console.error(e);
      toast.error("Could not create deck from selection.");
    } finally {
      setSelectionBusy(false);
    }
  }, [createDeckFromImages, isGuest, selectedArray]);

  const handleDeleteSelection = useCallback(async () => {
    const ids = selectedArray();
    if (ids.length === 0) return;
    setSelectionBusy(true);
    try {
      const r = await removeMany({ ids });
      setSelectedIds(new Set());
      setDeleteConfirmOpen(false);
      if (r.removed > 0) {
        toast.success(`Deleted ${r.removed} image(s).`);
      }
      if (r.skipped > 0) {
        toast.warning(
          `${r.skipped} image(s) were skipped — you can only delete images you uploaded unless you are an admin.`,
        );
      }
    } catch (e) {
      console.error(e);
      const message = e instanceof Error ? e.message : "Could not delete selection.";
      toast.error(message.includes("authorized") ? "You can only delete images you uploaded." : message);
    } finally {
      setSelectionBusy(false);
    }
  }, [removeMany, selectedArray]);

  const handleDownloadSelection = useCallback(() => {
    const ids = selectedArray();
    if (!images || ids.length === 0) return;
    const selectedImages = ids
      .map((id) => images.find((image) => image._id === id))
      .filter(Boolean);
    const queued = downloadImages(selectedImages as any[]);
    if (queued === 0) {
      toast.error("No downloadable image URL found for the selected rows.");
    } else {
      toast.success(
        `Started ${queued} high-res download${queued === 1 ? "" : "s"}.`,
      );
    }
  }, [images, selectedArray]);

  const tableUtilityRowHeight = 34;
  const stickyTableHeaderTop = 0;
  const columnKeys = (Object.keys(DEFAULT_COLUMN_WIDTHS) as Array<"title" | ColumnKey>)
    .filter((key) => key === "title" || visibleColumns[key]);
  const columnWeight = (key: "title" | ColumnKey) => {
    const saved = columnWidths[key];
    return Number.isFinite(saved) && saved > 0 ? saved : DEFAULT_COLUMN_WIDTHS[key];
  };
  const totalWeight = columnKeys.reduce((sum, key) => sum + columnWeight(key), 0);
  const columnWidth = (key: "title" | ColumnKey) => {
    const share = columnWeight(key) / totalWeight;
    return tableWidth ? `${Math.max(0, tableWidth - 76) * share}px` : undefined;
  };
  const resizeHandle = (key: "title" | ColumnKey, label: string) => {
    const nextKey = columnKeys[columnKeys.indexOf(key) + 1];
    if (!nextKey) return null;
    return <span
      className="pd-column-resize-handle"
      role="separator"
      aria-label={`Resize ${label} column`}
      aria-orientation="vertical"
      aria-valuenow={Math.round(columnWeight(key))}
      tabIndex={0}
      onClick={(event) => event.stopPropagation()}
      onPointerDown={(event) => {
        if (event.button !== 0) return;
        event.preventDefault();
        event.stopPropagation();
        const cell = event.currentTarget.parentElement!;
        columnDrag.current = { key, nextKey, x: event.clientX,
          width: cell.getBoundingClientRect().width,
          nextWidth: cell.nextElementSibling!.getBoundingClientRect().width,
          weight: columnWeight(key) + columnWeight(nextKey) };
        event.currentTarget.setPointerCapture(event.pointerId);
      }}
      onPointerMove={(event) => {
        const drag = columnDrag.current;
        if (!drag) return;
        const combinedWidth = drag.width + drag.nextWidth;
        const minimum = Math.min(48, combinedWidth / 3);
        const width = Math.max(minimum, Math.min(combinedWidth - minimum,
          drag.width + event.clientX - drag.x));
        const weight = drag.weight * width / combinedWidth;
        onColumnWidthsChange((current) => ({ ...current,
          [drag.key]: weight, [drag.nextKey]: drag.weight - weight }));
      }}
      onPointerUp={(event) => {
        columnDrag.current = null;
        if (event.currentTarget.hasPointerCapture(event.pointerId)) {
          event.currentTarget.releasePointerCapture(event.pointerId);
        }
      }}
      onLostPointerCapture={() => { columnDrag.current = null; }}
      onPointerCancel={() => { columnDrag.current = null; }}
      onKeyDown={(event) => {
        if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return;
        event.preventDefault();
        event.stopPropagation();
        const combined = columnWeight(key) + columnWeight(nextKey);
        const weight = Math.max(combined * 0.05, Math.min(combined * 0.95,
          columnWeight(key) + combined * (event.key === "ArrowRight" ? 0.03 : -0.03)));
        onColumnWidthsChange((current) => ({ ...current, [key]: weight, [nextKey]: combined - weight }));
      }}
    />;
  };

  const headerCell = (label: string, key: SortKey) => (
    <th
      style={{
        padding: "7px 8px",
        textAlign: "left",
        verticalAlign: "bottom",
        fontSize: 10,
        letterSpacing: "0.06em",
        textTransform: "uppercase",
        color: sort.by === key ? "var(--pd-ink)" : "var(--pd-ink-faint)",
        fontWeight: 600,
        fontFamily: "var(--pd-font-mono)",
        borderBottom: "1px solid var(--pd-line-strong)",
        background: "var(--pd-bg-1)",
        position: "sticky",
        top: stickyTableHeaderTop,
        zIndex: 12,
        cursor: "pointer",
        width: columnWidth(key === "uploadedAt" ? "date" : key),
      }}
      onClick={() =>
        setSort({
          by: key,
          dir: sort.by === key && sort.dir === "asc" ? "desc" : "asc",
        })
      }
    >
      <span style={{ display: "inline-flex", alignItems: "center", gap: 5, maxWidth: "100%", overflow: "hidden", whiteSpace: "nowrap" }}>
        {label}
        {sort.by === key ? (
          <span aria-hidden="true" style={{ color: "var(--pd-accent-ink)" }}>
            {sort.dir === "asc" ? "↑" : "↓"}
          </span>
        ) : null}
      </span>
      {resizeHandle(key === "uploadedAt" ? "date" : key, label)}
    </th>
  );

  if (images === undefined) {
    return (
      <div
        className="pd-fade-in"
        style={{
          flex: 1,
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          color: "var(--pd-ink-faint)",
        }}
      >
        Loading…
      </div>
    );
  }

  return (
    <div
      className="pd-fade-in pd-table-view"
      style={{
        flex: 1,
        minHeight: 0,
        overflow: "hidden",
        padding: 0,
        background: "var(--pd-bg)",
        display: "flex",
        flexDirection: "column",
      }}
    >
      <div
        className="pd-table-utility-row"
        style={{
          flexShrink: 0,
          display: "flex",
          flexWrap: "wrap",
          justifyContent: "space-between",
          alignItems: "center",
          gap: 10,
          minHeight: tableUtilityRowHeight,
          padding: "5px 12px",
          borderBottom: "1px solid var(--pd-line)",
          background: "var(--pd-bg-1)",
        }}
      >
        <div
          className="pd-mono"
          style={{
            fontSize: 10,
            color: selectedCount
              ? "var(--pd-accent-ink)"
              : "var(--pd-ink-faint)",
            letterSpacing: "0.05em",
            textTransform: "uppercase",
            flexShrink: 0,
          }}
        >
          {selectedCount
            ? isGuest
              ? `${selectedCount} selected · sign in to save boards/decks`
              : `${selectedCount} selected`
            : "Select rows for batch actions"}
        </div>
        <div
          className="pd-table-action-bar"
          style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: 8, minWidth: 0, maxWidth: "100%" }}
        >
          {[
            {
              label: refreshBusy
                ? "Generating..."
                : "Generate Metadata & Palette",
              onClick: handleRefreshMetadata,
              disabled: selectedCount === 0 || refreshBusy,
              primary: true,
            },
            {
              label: "Download Hi-Res",
              onClick: handleDownloadSelection,
              disabled: selectedCount === 0 || selectionBusy,
            },
            {
              label: "New Board",
              onClick: handleCreateBoard,
              disabled:
                selectedCount === 0 ||
                selectionBusy ||
                authStateLoading ||
                isGuest,
              tooltip: isGuest ? "Please log in to create a board." : undefined,
            },
            {
              label: "New Deck",
              onClick: handleCreateDeck,
              disabled:
                selectedCount === 0 ||
                selectionBusy ||
                authStateLoading ||
                isGuest,
              tooltip: isGuest ? "Please log in to create a deck." : undefined,
            },
            {
              label: "Delete Selection",
              onClick: () => setDeleteConfirmOpen(true),
              disabled: selectedCount === 0 || selectionBusy,
              danger: true,
            },
          ].map((action) => {
            const button = (
              <button
                type="button"
                disabled={action.disabled}
                onClick={(e) => {
                  e.stopPropagation();
                  void action.onClick();
                }}
                style={{
                  display: "inline-flex",
                  alignItems: "center",
                  justifyContent: "center",
                  fontSize: 10.5,
                  flexShrink: 0,
                  whiteSpace: "nowrap",
                  minHeight: 24,
                  padding: "3px 8px",
                  borderRadius: 4,
                  border: action.danger
                    ? "1px solid rgba(239,67,67,0.28)"
                    : action.primary
                      ? "1px solid transparent"
                      : "1px solid transparent",
                  background: action.danger
                    ? "rgba(239,67,67,0.1)"
                    : action.primary
                      ? "var(--pd-accent-soft)"
                      : "rgba(255,255,255,0.025)",
                  color: action.danger
                    ? "rgba(255,190,190,0.9)"
                    : action.primary
                      ? "var(--pd-accent-ink)"
                      : "var(--pd-ink-dim)",
                  cursor: action.disabled ? "not-allowed" : "pointer",
                  opacity: action.disabled ? 0.45 : 1,
                  pointerEvents: action.tooltip ? "none" : undefined,
                }}
              >
                {action.label}
              </button>
            );

            return action.tooltip ? (
              <Tooltip
                key={action.label}
                content={action.tooltip}
                className="pd-tooltip"
              >
                <span style={{ display: "inline-flex" }}>{button}</span>
              </Tooltip>
            ) : (
              <React.Fragment key={action.label}>{button}</React.Fragment>
            );
          })}
        </div>
      </div>
      {(refreshStatus || deleteConfirmOpen) && (
        <div
          style={{
            flexShrink: 0,
            display: "flex",
            alignItems: "center",
            gap: 10,
            padding: "8px 12px",
            borderBottom: "1px solid var(--pd-line)",
            background: deleteConfirmOpen
              ? "rgba(239,67,67,0.08)"
              : refreshStatus?.tone === "error"
                ? "rgba(239,67,67,0.08)"
                : "color-mix(in srgb, var(--pd-accent) 8%, transparent)",
            color:
              refreshStatus?.tone === "error"
                ? "rgba(255,190,190,0.94)"
                : "var(--pd-ink-dim)",
          }}
        >
          <span
            className="pd-mono"
            style={{
              fontSize: 10,
              letterSpacing: "0.06em",
              textTransform: "uppercase",
              color: "var(--pd-ink-faint)",
            }}
          >
            {deleteConfirmOpen
              ? "Confirm delete"
              : refreshStatus?.tone === "working"
                ? "Working"
                : refreshStatus?.tone === "error"
                  ? "Issue"
                  : "Queued"}
          </span>
          <span style={{ flex: 1, fontSize: 12 }}>
            {deleteConfirmOpen
              ? `Delete ${selectedCount} selected image${selectedCount === 1 ? "" : "s"}? This cannot be undone.`
              : refreshStatus?.copy}
          </span>
          {deleteConfirmOpen ? (
            <>
              <button
                type="button"
                className="pd-mono"
                onClick={() => setDeleteConfirmOpen(false)}
                style={{
                  fontSize: 10,
                  color: "var(--pd-ink-dim)",
                  padding: "5px 8px",
                }}
              >
                Cancel
              </button>
              <button
                type="button"
                className="pd-mono"
                disabled={selectionBusy}
                onClick={() => void handleDeleteSelection()}
                style={{
                  fontSize: 10,
                  color: "rgba(255,210,210,0.95)",
                  background: "rgba(239,67,67,0.16)",
                  border: "1px solid rgba(239,67,67,0.3)",
                  borderRadius: 4,
                  padding: "5px 8px",
                }}
              >
                {selectionBusy ? "Deleting..." : "Delete"}
              </button>
            </>
          ) : (
            <button
              type="button"
              aria-label="Dismiss metadata status"
              onClick={() => setRefreshStatus(null)}
              style={{ color: "var(--pd-ink-faint)", padding: "4px 6px" }}
            >
              ×
            </button>
          )}
        </div>
      )}
      <div ref={tableScrollRef} className="pd-scroll pd-table-view-scroll" style={{ flex: 1, minHeight: 0, overflow: "auto" }}>
      <table
        className="pd-data-table"
        style={{
          width: "100%",
          borderCollapse: "separate",
          borderSpacing: 0,
          fontSize: 11.5,
          tableLayout: "fixed",
        }}
      >
        <thead>
          <tr>
            <th
              aria-label="Sort by id"
              style={{
                padding: "7px 6px",
                textAlign: "left",
                verticalAlign: "bottom",
                width: 76,
                minWidth: 76,
                maxWidth: 76,
                fontSize: 10,
                borderBottom: "1px solid var(--pd-line-strong)",
                background: "var(--pd-bg-1)",
                position: "sticky",
                top: stickyTableHeaderTop,
                zIndex: 12,
                cursor: "pointer",
              }}
              onClick={(e) => e.stopPropagation()}
            >
              <label
                className="pd-filter-checkbox"
                style={{
                  display: "inline-flex",
                  alignItems: "center",
                  cursor: "pointer",
                }}
              >
                <input
                  type="checkbox"
                  checked={allVisibleSelected}
                  onChange={toggleAllVisible}
                  aria-label="Select all visible rows"
                />
                <span className="pd-filter-checkbox-box" aria-hidden="true" />
              </label>
            </th>
            {headerCell("Title", "title")}
            {visibleColumns.date && headerCell("Date", "uploadedAt")}
            {visibleColumns.group && headerCell("Type", "group")}
            {visibleColumns.genre && headerCell("Genre", "genre")}
            {visibleColumns.shot && headerCell("Shot", "shot")}
            {visibleColumns.style && headerCell("Style", "style")}
            {visibleColumns.tags && headerCell("Tags", "tags")}
            {visibleColumns.palette && (
              <th
                style={{
                  padding: "7px 8px",
                  textAlign: "left",
                  verticalAlign: "bottom",
                  fontSize: 10,
                  letterSpacing: "0.06em",
                  textTransform: "uppercase",
                  color: "var(--pd-ink-faint)",
                  fontWeight: 600,
                  fontFamily: "var(--pd-font-mono)",
                  borderBottom: "1px solid var(--pd-line-strong)",
                  background: "var(--pd-bg-1)",
                  position: "sticky",
                  top: stickyTableHeaderTop,
                  zIndex: 12,
                  width: columnWidth("palette"),
                }}
              >
                <span style={{ display: "inline-flex", alignItems: "center", gap: 5, maxWidth: "100%", overflow: "hidden", whiteSpace: "nowrap" }}>Palette</span>
                {resizeHandle("palette", "Palette")}
              </th>
            )}
            {visibleColumns.sref && headerCell("Sref", "sref")}
            {visibleColumns.likes && headerCell("♥", "likes")}
            {visibleColumns.views && headerCell("👁", "views")}
          </tr>
        </thead>
        <tbody>
          {filtered.map((im, i) => {
            const imageId = im._id as Id<"images">;
            const isSelected = selectedIds.has(imageId);
            const baseBg = i % 2 ? "transparent" : "rgba(255,255,255,0.012)";
            const selectedBg =
              "color-mix(in srgb, var(--pd-accent) 8%, transparent)";
            const srefIds = parseSrefIds(im.sref);
            const visibleSrefIds = srefIds.slice(0, 3);
            const hiddenSrefCount = Math.max(
              0,
              srefIds.length - visibleSrefIds.length,
            );
            return (
              <tr
                key={im._id}
                onClick={() => onOpenImage(im)}
                style={{
                  cursor: "pointer",
                  background: isSelected ? selectedBg : baseBg,
                }}
                onMouseEnter={(e) => {
                  e.currentTarget.style.background = isSelected
                    ? "color-mix(in srgb, var(--pd-accent) 11%, transparent)"
                    : "rgba(255,255,255,0.032)";
                }}
                onMouseLeave={(e) => {
                  e.currentTarget.style.background = isSelected
                    ? selectedBg
                    : baseBg;
                }}
              >
                <td
                  style={{
                    padding: "4px 8px",
                    borderBottom: "1px solid var(--pd-line)",
                    borderLeft: "2px solid transparent",
                  }}
                >
                  <span
                    style={{
                      display: "inline-flex",
                      alignItems: "center",
                      gap: 8,
                    }}
                  >
                    <label
                      className="pd-filter-checkbox"
                      onClick={(e) => e.stopPropagation()}
                      style={{
                        display: "inline-flex",
                        alignItems: "center",
                        cursor: "pointer",
                      }}
                    >
                      <input
                        type="checkbox"
                        checked={isSelected}
                        onChange={() => toggleSelected(imageId)}
                        aria-label={`Select ${im.title}`}
                      />
                      <span
                        className="pd-filter-checkbox-box"
                        aria-hidden="true"
                      />
                    </label>
                    <div
                      style={{
                        width: 48,
                        height: 32,
                        background: "#000",
                        borderRadius: 2,
                        overflow: "hidden",
                      }}
                    >
                      <SmartImage
                        image={im}
                        variant="dense"
                        alt={im.title}
                        style={{
                          width: "100%",
                          height: "100%",
                          objectFit: "cover",
                        }}
                      />
                    </div>
                  </span>
                </td>
                <td
                  style={{
                    padding: "6px 8px",
                    borderBottom: "1px solid var(--pd-line)",
                    color: "var(--pd-ink)",
                    fontWeight: 500,
                    textAlign: "left",
                    ...oneLineCell,
                  }}
                >
                  {im.title}
                </td>
                {visibleColumns.date && (
                  <td
                    style={{
                      padding: "6px 8px",
                      borderBottom: "1px solid var(--pd-line)",
                      color: "var(--pd-ink-dim)",
                      ...oneLineCell,
                    }}
                    className="pd-mono"
                  >
                    {formatImageTimestamp(getImageTimestamp(im))}
                  </td>
                )}
                {visibleColumns.group && (
                  <td
                    style={{
                      padding: "6px 8px",
                      borderBottom: "1px solid var(--pd-line)",
                      color: "var(--pd-ink-dim)",
                      ...oneLineCell,
                    }}
                  >
                    {normalizeLibraryGroup(im.group) || "—"}
                  </td>
                )}
                {visibleColumns.genre && (
                  <td
                    style={{
                      padding: "6px 8px",
                      borderBottom: "1px solid var(--pd-line)",
                      color: "var(--pd-ink-dim)",
                      ...oneLineCell,
                    }}
                  >
                    {im.genre || "—"}
                  </td>
                )}
                {visibleColumns.shot && (
                  <td
                    style={{
                      padding: "6px 8px",
                      borderBottom: "1px solid var(--pd-line)",
                      color: "var(--pd-ink-dim)",
                      ...oneLineCell,
                    }}
                  >
                    {im.shot || "—"}
                  </td>
                )}
                {visibleColumns.style && (
                  <td
                    style={{
                      padding: "6px 8px",
                      borderBottom: "1px solid var(--pd-line)",
                      color: "var(--pd-ink-dim)",
                      ...oneLineCell,
                    }}
                  >
                    {im.style || "—"}
                  </td>
                )}
                {visibleColumns.tags && (
                  <td
                    style={{
                      padding: "4px 8px",
                      borderBottom: "1px solid var(--pd-line)",
                      maxWidth: 340,
                      verticalAlign: "top",
                    }}
                  >
                    <span
                      style={{
                        display: "inline-flex",
                        gap: 3,
                        flexWrap: "nowrap",
                        maxWidth: "100%",
                        overflow: "hidden",
                        alignItems: "center",
                      }}
                    >
                      {im.tags?.slice(0, 3).map((t: string, ti: number) => (
                        <PinChip
                          key={t}
                          color={getPaletteTagColorForLabel(im.colors, t, ti)}
                        >
                          {t}
                        </PinChip>
                      ))}
                      {im.tags?.length > 3 && (
                        <span
                          className="pd-mono"
                          style={{ fontSize: 10, color: "var(--pd-ink-faint)" }}
                        >
                          +{im.tags.length - 3}
                        </span>
                      )}
                    </span>
                  </td>
                )}
                {visibleColumns.palette && (
                  <td
                    style={{
                      padding: "4px 8px",
                      borderBottom: "1px solid var(--pd-line)",
                      textAlign: "left",
                      verticalAlign: "middle",
                    }}
                  >
                    <span
                      style={{
                        display: "inline-flex",
                        justifyContent: "flex-start",
                        width: "100%",
                      }}
                    >
                      <PinSwatches
                        pad={5}
                        colors={im.colors ?? []}
                        size={11}
                        gap={3}
                      />
                    </span>
                  </td>
                )}
                {visibleColumns.sref && (
                  <td
                    style={{
                      padding: "4px 8px",
                      borderBottom: "1px solid var(--pd-line)",
                      verticalAlign: "top",
                      textAlign: "left",
                      maxWidth: 170,
                    }}
                  >
                    {srefIds.length > 0 ? (
                      <span
                        style={{
                          display: "inline-flex",
                          flexWrap: "nowrap",
                          gap: 6,
                          justifyContent: "flex-start",
                          alignItems: "center",
                          maxWidth: "100%",
                          overflow: "hidden",
                        }}
                      >
                        {visibleSrefIds.map((id) => (
                          <PinChip
                            key={`${String(im._id)}-sref-${id}`}
                            mono
                            tone="softBlue"
                          >
                            {id}
                          </PinChip>
                        ))}
                        {hiddenSrefCount > 0 ? (
                          <span
                            className="pd-mono"
                            style={{
                              fontSize: 10,
                              color: "var(--pd-ink-faint)",
                            }}
                          >
                            +{hiddenSrefCount}
                          </span>
                        ) : null}
                      </span>
                    ) : (
                      <span
                        className="pd-mono"
                        style={{ color: "var(--pd-ink-faint)" }}
                      >
                        —
                      </span>
                    )}
                  </td>
                )}
                {visibleColumns.likes && (
                  <td
                    style={{
                      padding: "6px 8px",
                      borderBottom: "1px solid var(--pd-line)",
                      color: "var(--pd-ink-dim)",
                    }}
                    className="pd-mono"
                  >
                    {im.likes}
                  </td>
                )}
                {visibleColumns.views && (
                  <td
                    style={{
                      padding: "6px 8px",
                      borderBottom: "1px solid var(--pd-line)",
                      color: "var(--pd-ink-dim)",
                    }}
                    className="pd-mono"
                  >
                    {im.views}
                  </td>
                )}
              </tr>
            );
          })}
        </tbody>
      </table>
      </div>
    </div>
  );
}
