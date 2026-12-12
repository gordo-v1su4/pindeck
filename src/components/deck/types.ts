export interface BlockData {
  id: string;
  type: BlockType;
  title: string;
  content: string;
  layout: 'A' | 'B';
  /** Title slide only: how the deck title is set. */
  titleStyle?: TitleStyle;
  visible: boolean;
  locked?: boolean;
}

export type TitleStyle =
  | 'bleed'
  | 'split'
  | 'poster'
  | 'framed'
  | 'credits'
  | 'outline'
  | 'chapter'
  | 'corners'
  | 'spread'
  | 'grid';

export type BlockType =
  | 'hero'
  | 'logline'
  | 'story'
  | 'world'
  | 'character'
  | 'tone'
  | 'motif'
  | 'theme'
  | 'stakes'
  | 'closing'
  | 'divider';

export type StyleVariant = 'cinematic' | 'bold' | 'minimal' | 'noir' | 'neon' | 'acid' | 'crimson' | 'blaze';

export type FontStyle =
  | 'headline'
  | 'poster'
  | 'impact'
  | 'dossier'
  | 'brutalist'
  | 'agency'
  | 'editorial'
  | 'newspaper'
  | 'gazette'
  | 'novel'
  | 'classic'
  | 'literary'
  | 'swiss'
  | 'studio'
  | 'creative'
  | 'beacon'
  | 'technical'
  | 'minimal'
  | 'folio'
  | 'architect'
  | 'venture'
  | 'playful';

export type LayoutVariant = 'editorial' | 'collage';

// Style-specific visual treatments
export interface StyleConfig {
  // Typography
  titleSize: 'sm' | 'md' | 'lg' | 'xl';
  titleWeight: 'light' | 'normal' | 'medium' | 'bold';
  titleTracking: 'tight' | 'normal' | 'wide' | 'wider';
  bodySize: 'sm' | 'md' | 'lg';

  // Spacing
  padding: 'compact' | 'normal' | 'spacious';

  // Visual treatment
  borders: 'none' | 'subtle' | 'bold' | 'accent';
  dividerStyle: 'gradient' | 'line' | 'block' | 'fade' | 'geometric';
  overlayIntensity: 'light' | 'medium' | 'heavy';

  // Decorations
  showSectionNumbers: boolean;
  showAccentLines: boolean;
  showCornerFrames: boolean;
  letterboxBars: boolean;
}

export interface ColorPalette {
  primary: string;
  secondary: string;
  accent: string;
  tertiary: string;
  background: string;
  surface: string;
  text: string;
  muted: string;
  border: string;
  // Legacy aliases kept for compatibility with older rendering helpers.
  dark: string;
  light: string;
}

export interface PitchDeckState {
  projectTitle: string;
  referenceImages: string[];
  colors: ColorPalette;
  blocks: BlockData[];
}
