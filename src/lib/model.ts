import { resolveStyleLeading, resolveStyleSize, resolveStyleWeight } from '../data/fonts';
import { getStudioFormat } from '../data/studio';
import { allowedTextColors, createDefaultStudioConfig, getStudioPalette, pickAllowedColor, preferredTextColor } from '../data/studio';
import { COLOR_ROLES } from '../types';
import type {
  Align,
  AssetInfo,
  ColorRole,
  DesignElement,
  Doc,
  GridConfig,
  ImageElement,
  StudioConfig,
  TextElement,
  TextKind,
} from '../types';
import { clamp } from './color';

export const STORAGE_KEY = 'brandy.doc.v1';
export const SCALE_KEY = 'brandy.exportScale';
export const THEME_KEY = 'brandy.theme';
// Keys used by earlier Framely saves; read once so existing local projects survive the rename.
export const LEGACY_STORAGE_KEY = 'framely.doc.v1';
export const LEGACY_SCALE_KEY = 'framely.exportScale';
export const MIN_GRID = 3;
export const MAX_GRID = 24;
/** Image layers may be scaled well past the artboard, up to this fraction of the short side. */
export const IMAGE_MAX_WIDTH = 4;
export const IMAGE_MIN_WIDTH = 0.05;
export const IMAGE_CENTER_MIN = -MAX_GRID * 2;
export const IMAGE_CENTER_MAX = MAX_GRID * 3;

export function createId(): string {
  if (typeof crypto !== 'undefined' && 'randomUUID' in crypto) {
    return crypto.randomUUID().replace(/-/g, '').slice(0, 10);
  }
  return Math.random().toString(36).slice(2, 12);
}

const COLOR_ROLE_SET = new Set<ColorRole>(COLOR_ROLES);
const TEXT_KINDS: TextKind[] = ['title', 'subtitle', 'label'];
const ALIGNS: Align[] = ['left', 'center', 'right'];

function defaultTextStyleWeight(studio: StudioConfig, kind: TextKind): number {
  return resolveStyleWeight(undefined, studio.typography[kind]);
}

/** Build the sample project for whatever grid, formats and colours the studio currently uses. */
export function createDefaultDoc(studio: StudioConfig = createDefaultStudioConfig()): Doc {
  const grid = { cols: clamp(Math.round(studio.grid.cols), MIN_GRID, MAX_GRID), rows: clamp(Math.round(studio.grid.rows), MIN_GRID, MAX_GRID) };
  const enabled = studio.formats.filter((format) => format.enabled);
  const format = enabled.find((item) => item.id === 'ig-post') ?? enabled[0] ?? studio.formats[0];
  const palette = getStudioPalette(studio, studio.defaultPaletteId);
  const bgRole: ColorRole = COLOR_ROLE_SET.has(studio.defaultBackgroundRole) ? studio.defaultBackgroundRole : 'base';
  const allowed = allowedTextColors(studio, bgRole);
  const text = (kind: TextKind, color: ColorRole) => pickAllowedColor(preferredTextColor(kind) ?? color, allowed);

  const elements: DesignElement[] = [];
  const isClassicGrid = grid.cols === 12 && grid.rows === 12;
  const sampleSize = (kind: TextKind, preferred: number) => resolveStyleSize(preferred, studio.typography[kind]);
  const sampleLeading = (kind: TextKind) => resolveStyleLeading(undefined, studio.typography[kind]);

  if (isClassicGrid) {
    elements.push(
      {
        id: createId(),
        kind: 'label',
        text: 'Studio notes — Vol. 04',
        x: 1,
        y: 1,
        width: 8,
        size: sampleSize('label', 0.024),
        color: text('label', 'accent'),
        align: 'left',
        weight: defaultTextStyleWeight(studio, 'label'),
        leading: sampleLeading('label'),
      },
      {
        id: createId(),
        kind: 'title',
        text: 'Make room for better ideas.',
        x: 1,
        y: 3,
        width: 10,
        size: sampleSize('title', 0.125),
        color: text('title', 'ink'),
        align: 'left',
        weight: defaultTextStyleWeight(studio, 'title'),
        leading: sampleLeading('title'),
      },
      {
        id: createId(),
        kind: 'subtitle',
        text: 'A quiet morning ritual for people who ship. Clearer thinking, better work.',
        x: 1,
        y: 8,
        width: 9,
        size: sampleSize('subtitle', 0.036),
        color: text('subtitle', 'soft'),
        align: 'left',
        weight: defaultTextStyleWeight(studio, 'subtitle'),
        leading: sampleLeading('subtitle'),
      },
    );
  } else {
    const { cols, rows } = grid;
    const small = cols <= 8;
    const titleY = clamp(Math.round(rows * 0.25), 1, Math.max(1, rows - 3));
    const titleW = small ? Math.max(3, cols - 1) : Math.min(10, cols - 2);
    const subtitleY = clamp(Math.round(rows * 0.68), Math.min(rows - 2, titleY + 3), Math.max(0, rows - 2));
    const subtitleW = small ? Math.max(3, cols - 2) : Math.min(9, cols - 1);
    const labelY = Math.max(0, titleY - 1);
    elements.push(
      {
        id: createId(),
        kind: 'label',
        text: 'Studio notes — Vol. 04',
        x: 1,
        y: labelY,
        width: Math.max(3, Math.min(cols, cols - 3)),
        size: sampleSize('label', small ? 0.022 : 0.024),
        color: text('label', 'accent'),
        align: 'left',
        weight: defaultTextStyleWeight(studio, 'label'),
        leading: sampleLeading('label'),
      },
      {
        id: createId(),
        kind: 'title',
        text: 'Make room for better ideas.',
        x: 1,
        y: titleY,
        width: titleW,
        size: sampleSize('title', small ? (cols <= 6 ? 0.095 : 0.112) : 0.125),
        color: text('title', 'ink'),
        align: 'left',
        weight: defaultTextStyleWeight(studio, 'title'),
        leading: sampleLeading('title'),
      },
      {
        id: createId(),
        kind: 'subtitle',
        text: 'A quiet morning ritual for people who ship. Clearer thinking, better work.',
        x: 1,
        y: subtitleY,
        width: subtitleW,
        size: sampleSize('subtitle', small ? 0.032 : 0.036),
        color: text('subtitle', 'soft'),
        align: 'left',
        weight: defaultTextStyleWeight(studio, 'subtitle'),
        leading: sampleLeading('subtitle'),
      },
    );
  }

  return {
    version: 1,
    name: 'Morning Ritual',
    formatId: format?.id ?? 'ig-post',
    paletteId: palette.id,
    bgRole,
    elements,
    showGrid: true,
    snapToGrid: true,
    gridCols: grid.cols,
    gridRows: grid.rows,
  };
}

/** An empty single-layer-free project on the studio's default format, palette and background. */
export function createBlankDoc(studio: StudioConfig = createDefaultStudioConfig()): Doc {
  const enabled = studio.formats.filter((item) => item.enabled);
  const format = enabled.find((item) => item.id === 'ig-post') ?? enabled[0] ?? studio.formats[0];
  const palette = getStudioPalette(studio, studio.defaultPaletteId);
  const bgRole: ColorRole = COLOR_ROLE_SET.has(studio.defaultBackgroundRole) ? studio.defaultBackgroundRole : 'base';
  return {
    version: 1,
    name: 'Untitled design',
    formatId: format?.id ?? 'ig-post',
    paletteId: palette.id,
    bgRole,
    elements: [],
    showGrid: true,
    snapToGrid: true,
    gridCols: clamp(Math.round(studio.grid.cols), MIN_GRID, MAX_GRID),
    gridRows: clamp(Math.round(studio.grid.rows), MIN_GRID, MAX_GRID),
  };
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

function finite(value: unknown, fallback: number): number {
  return typeof value === 'number' && Number.isFinite(value) ? value : fallback;
}

export function normalizeRotation(degrees: number): number {
  const wrapped = ((((degrees + 180) % 360) + 360) % 360) - 180;
  return wrapped === -180 && degrees > 0 ? 180 : wrapped;
}

function sanitizeElement(raw: unknown): DesignElement | null {
  if (!isRecord(raw)) return null;
  const id = typeof raw.id === 'string' && raw.id ? raw.id.slice(0, 32) : createId();
  const color = COLOR_ROLE_SET.has(raw.color as ColorRole) ? (raw.color as ColorRole) : 'ink';
  const rawX = finite(raw.x, 1);
  const rawY = finite(raw.y, 1);
  const x = clamp(rawX, 0, MAX_GRID);
  const y = clamp(rawY, 0, MAX_GRID);
  const size = clamp(finite(raw.size, 0.1), 0.005, 0.8);

  if (raw.kind === 'image') {
    const assetId = typeof raw.assetId === 'string' ? raw.assetId.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 64) : '';
    if (!assetId) return null;
    const cropSource = isRecord(raw.crop) ? raw.crop : {};
    const cropW = clamp(finite(cropSource.w, 1), 0.05, 1);
    const cropH = clamp(finite(cropSource.h, 1), 0.05, 1);
    return {
      id,
      kind: 'image',
      assetId,
      name: typeof raw.name === 'string' && raw.name.trim() ? raw.name.slice(0, 80) : 'Image',
      aspect: clamp(finite(raw.aspect, 1), 0.05, 20),
      x: clamp(rawX, IMAGE_CENTER_MIN, IMAGE_CENTER_MAX),
      y: clamp(rawY, IMAGE_CENTER_MIN, IMAGE_CENTER_MAX),
      width: clamp(finite(raw.width, 0.45), IMAGE_MIN_WIDTH, IMAGE_MAX_WIDTH),
      rotation: normalizeRotation(finite(raw.rotation, 0)),
      radius: clamp(finite(raw.radius, 0), 0, 1),
      crop: {
        x: clamp(finite(cropSource.x, 0), 0, 1 - cropW),
        y: clamp(finite(cropSource.y, 0), 0, 1 - cropH),
        w: cropW,
        h: cropH,
      },
    };
  }

  // Shape ("decor") layers from older documents are no longer part of the studio and are dropped.
  if (!TEXT_KINDS.includes(raw.kind as TextKind)) return null;
  const weight = finite(raw.weight, NaN);
  const leading = finite(raw.leading, NaN);
  return {
    id,
    kind: raw.kind as TextKind,
    text: typeof raw.text === 'string' ? raw.text.slice(0, 600) : '',
    x,
    y,
    width: clamp(finite(raw.width, 8), 1, MAX_GRID),
    size,
    color,
    align: ALIGNS.includes(raw.align as Align) ? (raw.align as Align) : 'left',
    ...(Number.isFinite(weight) ? { weight } : {}),
    ...(Number.isFinite(leading) ? { leading: clamp(leading, 0.4, 4) } : {}),
  };
}

/** Validate anything read from localStorage and return a safe document. */
export function parseStoredDoc(raw: string | null): Doc | null {
  if (!raw) return null;
  try {
    const data: unknown = JSON.parse(raw);
    if (!isRecord(data) || data.version !== 1 || !Array.isArray(data.elements)) return null;
    const fallback = createDefaultDoc();
    const elements = data.elements.map(sanitizeElement).filter((e): e is DesignElement => e !== null);
    const seen = new Set<string>();
    const unique = elements.map((el) => {
      if (seen.has(el.id)) el.id = createId();
      seen.add(el.id);
      return el;
    });
    const name = typeof data.name === 'string' && data.name.trim() ? data.name.slice(0, 40) : fallback.name;
    const clampGrid = (value: unknown, def: number) => {
      const n = Math.round(finite(value, def));
      return clamp(n, MIN_GRID, MAX_GRID);
    };
    return {
      version: 1,
      name,
      formatId:
        typeof data.formatId === 'string' && /^[a-zA-Z0-9_-]{2,48}$/.test(data.formatId) ? data.formatId : fallback.formatId,
      paletteId:
        typeof data.paletteId === 'string' && /^[a-zA-Z0-9_-]{1,40}$/.test(data.paletteId) ? data.paletteId : fallback.paletteId,
      bgRole: COLOR_ROLE_SET.has(data.bgRole as ColorRole) ? (data.bgRole as ColorRole) : fallback.bgRole,
      elements: unique,
      showGrid: typeof data.showGrid === 'boolean' ? data.showGrid : true,
      snapToGrid: typeof data.snapToGrid === 'boolean' ? data.snapToGrid : true,
      // Documents saved before configurable grids were always on a 12 × 12 grid.
      gridCols: clampGrid(data.gridCols, fallback.gridCols),
      gridRows: clampGrid(data.gridRows, fallback.gridRows),
    };
  } catch {
    return null;
  }
}

export function loadStoredDoc(): Doc | null {
  try {
    return parseStoredDoc(localStorage.getItem(STORAGE_KEY) ?? localStorage.getItem(LEGACY_STORAGE_KEY));
  } catch {
    return null;
  }
}

/** Convert element coordinates from the document's grid to a new grid size. */
export function rescaleDocToGrid(doc: Doc, cols: number, rows: number): Doc {
  const nextCols = clamp(Math.round(cols), MIN_GRID, MAX_GRID);
  const nextRows = clamp(Math.round(rows), MIN_GRID, MAX_GRID);
  if (doc.gridCols === nextCols && doc.gridRows === nextRows) return doc;
  const oldCols = clamp(doc.gridCols || 12, MIN_GRID, MAX_GRID);
  const oldRows = clamp(doc.gridRows || 12, MIN_GRID, MAX_GRID);
  const elements = doc.elements.map((el): DesignElement => {
    const x = clamp(Math.round((el.x / oldCols) * nextCols), 0, nextCols);
    const y = clamp(Math.round((el.y / oldRows) * nextRows), 0, nextRows);
    if (el.kind === 'image') {
      return { ...el, x, y };
    }
    return {
      ...el,
      x: clamp(x, 0, nextCols - 1),
      y: clamp(y, 0, nextRows - 1),
      width: clamp(Math.round((el.width / oldCols) * nextCols), 1, nextCols),
    };
  });
  return { ...doc, gridCols: nextCols, gridRows: nextRows, elements };
}

/**
 * Keep a document valid against the studio configuration: enabled format,
 * existing palette, current grid, valid background role, allowed text colors
 * and allowed weights.
 */
export function normalizeDocForStudio(doc: Doc, studio: StudioConfig): Doc {
  const format = getStudioFormat(studio, doc.formatId);
  const paletteExists = studio.palettes.some((palette) => palette.id === doc.paletteId);
  const palette = paletteExists ? null : getStudioPalette(studio, studio.defaultPaletteId);
  const bgRole: ColorRole = COLOR_ROLE_SET.has(doc.bgRole) ? doc.bgRole : studio.defaultBackgroundRole || 'base';
  const allowed = allowedTextColors(studio, bgRole);

  let next: Doc = doc;
  if (format.id !== next.formatId) next = { ...next, formatId: format.id };
  if (!paletteExists && palette) next = { ...next, paletteId: palette.id };
  if (bgRole !== next.bgRole) next = { ...next, bgRole };
  if (next.gridCols !== studio.grid.cols || next.gridRows !== studio.grid.rows) {
    next = rescaleDocToGrid(next, studio.grid.cols, studio.grid.rows);
  }

  const elements = next.elements.map((el): DesignElement => {
    if (el.kind === 'image') return el;
    const style = studio.typography[el.kind];
    const color = allowed.includes(el.color) ? el.color : pickAllowedColor(el.color, allowed);
    const weight = resolveStyleWeight(el.weight, style);
    const size = resolveStyleSize(el.size, style);
    const leading = resolveStyleLeading(el.leading, style);
    if (color === el.color && weight === el.weight && size === el.size && leading === el.leading) return el;
    return { ...el, color, weight, size, leading };
  });
  next = { ...next, elements };
  return JSON.stringify(next) === JSON.stringify(doc) ? doc : next;
}

/** Change the canvas background role and snap existing text colors to the new allowed set. */
export function applyBackgroundRole(doc: Doc, studio: StudioConfig, bgRole: ColorRole): Doc {
  const allowed = allowedTextColors(studio, bgRole);
  const elements = doc.elements.map((el): DesignElement => {
    if (el.kind === 'image') return el;
    const color = allowed.includes(el.color) ? el.color : pickAllowedColor(el.color, allowed);
    return color === el.color ? el : { ...el, color };
  });
  return { ...doc, bgRole, elements };
}

export function findFreeSpot(
  elements: DesignElement[],
  xOptions: number[],
  yOptions: number[],
  spread = 1.8,
  ySpread = 1.15,
): { x: number; y: number } {
  for (const y of yOptions) {
    for (const x of xOptions) {
      const clash = elements.some((el) => Math.abs(el.x - x) < spread && Math.abs(el.y - y) < ySpread);
      if (!clash) return { x, y };
    }
  }
  return { x: xOptions[0], y: yOptions[0] };
}

function scaleList(values: number[], size: number, maxIndex: number): number[] {
  return Array.from(new Set(values.map((value) => clamp(Math.round((value / 12) * size), 0, maxIndex))));
}

/** Create a new text layer at a free spot scaled to the current grid. */
export function makeTextElement(doc: Doc, kind: TextKind, studio: StudioConfig): TextElement {
  const { cols, rows } = studio.grid;
  const allowed = allowedTextColors(studio, COLOR_RULES_FALLBACK_BG(doc));
  const style = studio.typography[kind];
  const weight = defaultTextStyleWeight(studio, kind);
  const leading = resolveStyleLeading(undefined, style);
  const sizeFor = (preferred: number) => resolveStyleSize(preferred, style);
  const base = {
    color: pickAllowedColor(preferredTextColor(kind), allowed),
    weight,
    leading,
    align: 'left' as Align,
  };
  const widthFor = (twelve: number) => clamp(Math.round((twelve / 12) * cols), 1, cols);

  if (kind === 'title') {
    const spot = findFreeSpot(doc.elements, [Math.min(1, cols - 1)], scaleList([6, 5, 7, 10, 4, 9, 2, 8, 3, 1], rows, rows - 1));
    return { id: createId(), kind, text: 'Your headline', ...spot, width: widthFor(10), size: sizeFor(0.12), ...base };
  }
  if (kind === 'subtitle') {
    const spot = findFreeSpot(doc.elements, [Math.min(1, cols - 1)], scaleList([10, 9, 7, 6, 5, 4, 2, 3, 8, 1], rows, rows - 1));
    return { id: createId(), kind, text: 'Add a short supporting line.', ...spot, width: widthFor(8), size: sizeFor(0.036), ...base };
  }
  const spot = findFreeSpot(doc.elements, [Math.min(1, cols - 1)], scaleList([11, 10, 9, 6, 5, 4, 2, 3, 7, 8, 1], rows, rows - 1), 1.5, 0.5);
  return { id: createId(), kind, text: 'New drop', ...spot, width: widthFor(6), size: sizeFor(0.024), ...base };
}

function COLOR_RULES_FALLBACK_BG(doc: Doc): ColorRole {
  return COLOR_ROLE_SET.has(doc.bgRole) ? doc.bgRole : 'base';
}

const IMAGE_CENTERS: Array<[number, number]> = [
  [6, 6],
  [5, 6],
  [7, 6],
  [6, 5],
  [5, 5],
  [7, 5],
  [6, 7],
  [5, 7],
  [7, 7],
  [4, 5],
  [8, 5],
  [4, 7],
  [8, 7],
];

/**
 * Create an image layer from a library asset. The layer stores its own copy of
 * the natural aspect and crop, so layout never has to wait for the bitmap.
 */
export function makeImageElement(
  doc: Doc,
  asset: AssetInfo,
  dropCenter: { x: number; y: number } | null | undefined,
  studio: StudioConfig,
): ImageElement {
  const fmt = getStudioFormat(studio, doc.formatId);
  const { cols, rows } = studio.grid;
  const unit = Math.min(fmt.w, fmt.h);
  const aspect = asset.width > 0 && asset.height > 0 ? clamp(asset.width / asset.height, 0.05, 20) : 1;

  const maxW = fmt.w * 0.5;
  const maxH = fmt.h * 0.55;
  let boxW = maxW;
  let boxH = boxW / aspect;
  if (boxH > maxH) {
    boxH = maxH;
    boxW = boxH * aspect;
  }

  const scaleX = (value: number) => clamp(Math.round((value / 12) * cols), 0, cols);
  const scaleY = (value: number) => clamp(Math.round((value / 12) * rows), 0, rows);
  const centers = Array.from(new Set(IMAGE_CENTERS.map(([cx, cy]) => `${scaleX(cx)},${scaleY(cy)}`))).map(
    (key) => key.split(',').map(Number) as [number, number],
  );

  let center: { x: number; y: number };
  if (dropCenter) {
    center = { x: dropCenter.x, y: dropCenter.y };
  } else {
    const existingImages = doc.elements.filter((el) => el.kind === 'image');
    const spot =
      centers.find(([cx, cy]) => !existingImages.some((el) => Math.abs(el.x - cx) < 1.5 && Math.abs(el.y - cy) < 1.5)) ??
      centers[0];
    center = { x: spot[0], y: spot[1] };
  }

  if (doc.snapToGrid) {
    center = { x: clamp(Math.round(center.x), 0, cols), y: clamp(Math.round(center.y), 0, rows) };
  } else {
    center = {
      x: clamp(Math.round(center.x * 100) / 100, 0, cols),
      y: clamp(Math.round(center.y * 100) / 100, 0, rows),
    };
  }

  return {
    id: createId(),
    kind: 'image',
    assetId: asset.id,
    name: asset.name.trim() || 'Image',
    aspect: Math.round(aspect * 1000) / 1000,
    x: center.x,
    y: center.y,
    width: clamp(Math.round((boxW / unit) * 1000) / 1000, 0.05, 1.5),
    rotation: 0,
    radius: 0,
    crop: { x: 0, y: 0, w: 1, h: 1 },
  };
}

export function snapDocElements(elements: DesignElement[], grid: GridConfig): DesignElement[] {
  return elements.map((el) => {
    const isImage = el.kind === 'image';
    return {
      ...el,
      x: clamp(Math.round(el.x), 0, isImage ? grid.cols : grid.cols - 1),
      y: clamp(Math.round(el.y), 0, isImage ? grid.rows : grid.rows - 1),
    };
  });
}

export function formatCoord(value: number): string {
  const rounded = Math.round(value * 100) / 100;
  return Number.isInteger(rounded) ? `${rounded}` : rounded.toFixed(2).replace(/0+$/, '').replace(/\.$/, '');
}

export function slugify(value: string): string {
  return (
    value
      .toLowerCase()
      .normalize('NFKD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 48) || 'brandy-design'
  );
}

export function exportFileName(doc: Doc, formatName: string, scale: number): string {
  return `${slugify(doc.name)}-${slugify(formatName)}@${scale}x.png`;
}
