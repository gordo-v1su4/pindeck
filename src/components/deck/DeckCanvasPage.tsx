import type {
  BlockData,
  ColorPalette,
  FontStyle,
  LayoutVariant,
} from "./types";
import { DeckSlide } from "./DeckSlide";

type DeckCanvasPageProps = {
  title: string;
  blocks: BlockData[];
  colors: ColorPalette;
  referenceImages: string[];
  selectedBlockId: string;
  onSelectBlock: (blockId: string) => void;
  fontStyle: FontStyle;
  layoutVariant: LayoutVariant;
  overlayStrength: number;
  editable?: boolean;
};

/** The editor's vertical stack of slides; each slide is a `DeckSlide`. */
export function DeckCanvasPage({
  title,
  blocks,
  colors,
  referenceImages,
  selectedBlockId,
  onSelectBlock,
  fontStyle,
  layoutVariant,
  overlayStrength,
  editable = true,
}: DeckCanvasPageProps) {
  const visible = blocks.filter((block) => block.visible);
  if (visible.length === 0) {
    return (
      <div className="flex min-h-[42rem] items-center justify-center border border-white/10 bg-black text-sm text-white/45">
        No visible blocks. Turn sections on from the block list.
      </div>
    );
  }

  return (
    <div className="deck-canvas-page flex flex-col gap-3 bg-[#050507]">
      {visible.map((block, index) => (
        <DeckSlide
          key={block.id}
          block={block}
          index={index}
          total={visible.length}
          title={title}
          colors={colors}
          fontStyle={fontStyle}
          layoutVariant={layoutVariant}
          overlayStrength={overlayStrength}
          referenceImages={referenceImages}
          selected={block.id === selectedBlockId}
          editable={editable}
          onSelect={onSelectBlock}
        />
      ))}
    </div>
  );
}
