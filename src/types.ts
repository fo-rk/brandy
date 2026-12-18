export type TextKind = 'title' | 'subtitle' | 'label';
export type ElementKind = TextKind | 'image';
export type ColorRole = 'base' | 'ink' | 'soft' | 'accent' | 'accent2' | 'surface';
export type Align = 'left' | 'center' | 'right';
export type FontRole = 'display' | 'body';

export interface TextElement {
  id: string;
  kind: TextKind;
  text: string;
  /** Top-left X in 12-column grid units (0–12). */
  x: number;
  /** Top-left Y in 12-row grid units (0–12). */
  y: number;
  /** Text box width in grid columns (1–12). */
  width: number;
  /** Font size as a fraction of min(canvas width, canvas height). */
  size: number;
  color: ColorRole;
  align: Align;
  /** Legacy font-role field kept optional for old saved documents; rendering now uses studio typography. */
  font?: FontRole;
  /** Weight chosen from the style's allowed weights; falls back to the style default. */
  weight?: number;
  /** Line-height multiple chosen from the style's allowed leading; falls back to the style default. */
  leading?: number;
}

export interface ImageCrop {
  /** Normalized crop rectangle in source-image coordinates. */
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface ImageElement {
  id: string;
  kind: 'image';
  assetId: string;
  name: string;
  /** Natural width / natural height of the source image. */
  aspect: number;
  /** Center X in 12-column grid units (0–12). */
  x: number;
  /** Center Y in 12-row grid units (0–12). */
  y: number;
  /** Unrotated box width as a fraction of min(canvas width, canvas height). */
  width: number;
  /** Clockwise rotation in degrees (-180–180). */
  rotation: number;
  /** 0 = square corners, 1 = clipped to a full circle. */
  radius: number;
  crop: ImageCrop;
}

/** Center point in 12 × 12 grid units, used for canvas drop placement. */
export interface GridPoint {
  x: number;
  y: number;
}

export interface AssetInfo {
  id: string;
  name: string;
  url: string;
  contentType: string;
  size: number;
  width: number;
  height: number;
  createdAt: string;
}

export type DesignElement = TextElement | ImageElement;

export interface Doc {
  version: 1;
  name: string;
  formatId: string;
  paletteId: string;
  /** Palette role used as the canvas background color. */
  bgRole: ColorRole;
  /** Legacy typography fields kept optional for old saved documents. */
  displayFontId?: string;
  bodyFontId?: string;
  elements: DesignElement[];
  showGrid: boolean;
  snapToGrid: boolean;
  /** Grid the element coordinates were saved against. */
  gridCols: number;
  gridRows: number;
}

export interface GridConfig {
  cols: number;
  rows: number;
}

export interface StudioFormat extends FormatDef {
  enabled: boolean;
  custom?: boolean;
}

export interface TextStyleConfig {
  enabled: boolean;
  fontId: string;
  fontFamily: string;
  fontCategory: string;
  fontSubset: string;
  /** Weights the selected Fontsource family supports. */
  fontWeights: number[];
  defaultWeight: number;
  /** Weights designers allow editors to pick for this style. */
  allowedWeights: number[];
  /** Default line-height multiple for this style. */
  leading: number;
  /** Allowed line-height range editors may pick for this style. */
  minLeading: number;
  maxLeading: number;
  /** Allowed font-size range as a fraction of min(canvas width, canvas height). */
  minSize: number;
  maxSize: number;
}

export type TypographyConfig = Record<TextKind, TextStyleConfig>;
export type ColorRules = Record<ColorRole, ColorRole[]>;

export interface BrandConfig {
  name: string;
  icon: string | null;
}

export interface StudioConfig {
  version: 1;
  brand: BrandConfig;
  grid: GridConfig;
  formats: StudioFormat[];
  palettes: PaletteDef[];
  defaultPaletteId: string;
  defaultBackgroundRole: ColorRole;
  typography: TypographyConfig;
  colorRules: ColorRules;
  updatedAt?: string;
}

/** Saved artwork that future editors can start from. */
export interface TemplateRecord {
  id: string;
  name: string;
  createdAt: string;
  doc: Doc;
}

/** Entry from the Fontsource catalogue API. */
export interface FontsourceMeta {
  id: string;
  family: string;
  category: string;
  subsets: string[];
  defSubset: string;
  weights: number[];
  variable: boolean;
}

export interface FormatDef {
  id: string;
  name: string;
  short: string;
  platform: string;
  ratio: string;
  w: number;
  h: number;
}

export interface PaletteDef {
  id: string;
  name: string;
  note: string;
  dark: boolean;
  colors: Record<ColorRole, string>;
}

export const COLOR_ROLES: ColorRole[] = ['ink', 'soft', 'accent', 'accent2', 'surface', 'base'];

export const COLOR_ROLE_LABELS: Record<ColorRole, string> = {
  base: 'Canvas',
  ink: 'Ink',
  soft: 'Soft',
  accent: 'Accent',
  accent2: 'Accent 2',
  surface: 'Surface',
};

export const TEXT_KIND_LABELS: Record<TextKind, string> = {
  title: 'Title',
  subtitle: 'Subtitle',
  label: 'Label',
};

export const GRID_UNITS = 12;
