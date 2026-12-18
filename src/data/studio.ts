import { BUNDLED_BY_ID, styleFromMeta } from './fonts';
import { FORMATS } from './formats';
import { PALETTES } from './palettes';
import { COLOR_ROLES, GRID_UNITS } from '../types';
import type {
  ColorRole,
  ColorRules,
  Doc,
  FontsourceMeta,
  GridConfig,
  PaletteDef,
  StudioConfig,
  StudioFormat,
  TextKind,
  TextStyleConfig,
  TypographyConfig,
} from '../types';
import { contrastRatio, isLight, parseHex, toHex } from '../lib/color';

export const BRAND_ICON_LIMIT = 320 * 1024;
/** Visual order for six-swatch strips in the editor and designer pages. */
export const SWATCH_ORDER: ColorRole[] = ['base', 'ink', 'accent', 'accent2', 'surface', 'soft'];
const GRID_MIN = 3;
const GRID_MAX = 24;
const COLOR_ROLE_SET = new Set<ColorRole>(COLOR_ROLES);
const HEX_RE = /^#([0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/;
const FONT_ID_RE = /^[a-z0-9][a-z0-9-]*$/;
const STYLE_LABELS: Record<TextKind, string> = { title: 'Title', subtitle: 'Subtitle', label: 'Label' };

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function clonePalette(palette: PaletteDef): PaletteDef {
  return { ...palette, colors: { ...palette.colors } };
}

export function cleanColor(value: unknown, fallback: string): string {
  return typeof value === 'string' && HEX_RE.test(value.trim()) ? toHex(parseHex(value.trim())) : fallback;
}

function gcd(a: number, b: number): number {
  let x = Math.abs(a);
  let y = Math.abs(b);
  while (y) [x, y] = [y, x % y];
  return x || 1;
}

export function formatRatio(w: number, h: number): string {
  const d = gcd(w, h);
  const rw = w / d;
  const rh = h / d;
  if (rw > 40 || rh > 40) return `${(w / h).toFixed(2)}:1`;
  return `${rw}:${rh}`;
}

function styleFromBundled(
  id: string,
  options: { allowedWeights: number[]; defaultWeight: number; enabled?: boolean },
): TextStyleConfig {
  const bundled = BUNDLED_BY_ID[id] ?? BUNDLED_BY_ID.inter;
  const meta: FontsourceMeta = {
    id: bundled.id,
    family: bundled.family,
    category: bundled.category,
    subsets: ['latin'],
    defSubset: 'latin',
    weights: bundled.weights,
    variable: bundled.variable,
  };
  const style = styleFromMeta(meta, {
    enabled: options.enabled ?? true,
    allowedWeights: options.allowedWeights.filter((w) => bundled.weights.includes(w)),
    defaultWeight: options.defaultWeight,
  });
  // Keep the curated default when the style is built for the first time.
  return {
    ...style,
    enabled: options.enabled ?? true,
    defaultWeight: style.allowedWeights.includes(options.defaultWeight) ? options.defaultWeight : style.defaultWeight,
  };
}

export const STUDIO_REFERENCE_UNIT = 1080;
export const MIN_STYLE_SIZE = 0.004;
export const MAX_STYLE_SIZE = 0.6;
export const MIN_LEADING = 0.6;
export const MAX_LEADING = 3;

/** Default size range (fractions of the canvas short side) and leading per text kind. */
const KIND_METRICS: Record<TextKind, Pick<TextStyleConfig, 'leading' | 'minLeading' | 'maxLeading' | 'minSize' | 'maxSize'>> = {
  title: { leading: 0.98, minLeading: 0.8, maxLeading: 1.4, minSize: 0.07, maxSize: 0.22 },
  subtitle: { leading: 1.45, minLeading: 1, maxLeading: 2.2, minSize: 0.022, maxSize: 0.07 },
  label: { leading: 1.2, minLeading: 0.9, maxLeading: 2, minSize: 0.014, maxSize: 0.045 },
};

export function styleMetricDefaults(kind: TextKind) {
  return KIND_METRICS[kind];
}

export function defaultTypography(): TypographyConfig {
  return {
    title: {
      ...styleFromBundled('space-grotesk', { allowedWeights: [500, 600, 700], defaultWeight: 600 }),
      ...KIND_METRICS.title,
    },
    subtitle: {
      ...styleFromBundled('inter', { allowedWeights: [300, 400, 500, 600], defaultWeight: 400 }),
      ...KIND_METRICS.subtitle,
    },
    label: {
      ...styleFromBundled('inter', { allowedWeights: [500, 600, 700], defaultWeight: 600 }),
      ...KIND_METRICS.label,
    },
  };
}

/** Pick readable text roles for every background role using the palette's real contrast. */
export function autoColorRules(palette: PaletteDef, minimumContrast = 3): ColorRules {
  const rules = {} as ColorRules;
  for (const bg of COLOR_ROLES) {
    const bgLum = palette.colors[bg];
    // Keep the canonical role order for predictable swatches in the editor.
    const allowed = COLOR_ROLES.filter(
      (role) => role !== bg && contrastRatio(bgLum, palette.colors[role]) >= minimumContrast,
    );
    if (allowed.length) {
      rules[bg] = allowed;
      continue;
    }
    const best = COLOR_ROLES.filter((role) => role !== bg)
      .map((role) => ({ role, ratio: contrastRatio(bgLum, palette.colors[role]) }))
      .sort((a, b) => b.ratio - a.ratio)[0];
    rules[bg] = [best.role];
  }
  return rules;
}

export function defaultPalettes(): PaletteDef[] {
  return PALETTES.map(clonePalette);
}

export function defaultFormats(): StudioFormat[] {
  return FORMATS.map((format) => ({ ...format, enabled: true, custom: false }));
}

export function createDefaultStudioConfig(): StudioConfig {
  const palettes = defaultPalettes();
  return {
    version: 1,
    brand: { name: 'Brandy', icon: null },
    grid: { cols: GRID_UNITS, rows: GRID_UNITS },
    formats: defaultFormats(),
    palettes,
    defaultPaletteId: palettes[0].id,
    defaultBackgroundRole: 'base',
    typography: defaultTypography(),
    colorRules: autoColorRules(palettes[0]),
  };
}

function sanitizeWeights(value: unknown, fallback: number[]): number[] {
  if (!Array.isArray(value)) return fallback;
  const weights = Array.from(
    new Set(
      value
        .map((w) => (typeof w === 'number' ? w : Number(w)))
        .filter((w) => Number.isFinite(w) && w >= 1 && w <= 1000)
        .map((w) => Math.round(w)),
    ),
  ).sort((a, b) => a - b);
  return weights.length ? weights : fallback;
}

function sanitizeStyle(raw: unknown, fallback: TextStyleConfig): TextStyleConfig {
  if (!isRecord(raw)) return fallback;
  const fontId = typeof raw.fontId === 'string' && FONT_ID_RE.test(raw.fontId) ? raw.fontId.slice(0, 80) : fallback.fontId;
  const fontFamily =
    typeof raw.fontFamily === 'string' && raw.fontFamily.trim() ? raw.fontFamily.trim().slice(0, 80) : fallback.fontFamily;
  const bundled = BUNDLED_BY_ID[fontId];
  const fontWeights = sanitizeWeights(raw.fontWeights, bundled ? bundled.weights : fallback.fontWeights);
  const allowedInput = sanitizeWeights(raw.allowedWeights, []);
  const allowedWeights = allowedInput.filter((w) => fontWeights.includes(w));
  const finalAllowed = allowedWeights.length ? allowedWeights : fontWeights.slice();
  const wantedDefault = typeof raw.defaultWeight === 'number' && Number.isFinite(raw.defaultWeight) ? raw.defaultWeight : NaN;
  const defaultWeight = finalAllowed.includes(wantedDefault)
    ? wantedDefault
    : finalAllowed.includes(fallback.defaultWeight)
      ? fallback.defaultWeight
      : finalAllowed[0];

  const clampNumber = (value: unknown, min: number, max: number, def: number) => {
    const n = typeof value === 'number' ? value : Number(value);
    return Number.isFinite(n) && value !== null && value !== '' ? Math.min(max, Math.max(min, n)) : def;
  };
  const minLeading = clampNumber(raw.minLeading, MIN_LEADING, MAX_LEADING, fallback.minLeading);
  const maxLeading = Math.max(minLeading, clampNumber(raw.maxLeading, MIN_LEADING, MAX_LEADING, fallback.maxLeading));
  const wantedLeading = clampNumber(raw.leading, minLeading, maxLeading, fallback.leading);
  const minSize = clampNumber(raw.minSize, MIN_STYLE_SIZE, MAX_STYLE_SIZE, fallback.minSize);
  const maxSize = Math.max(minSize, clampNumber(raw.maxSize, MIN_STYLE_SIZE, MAX_STYLE_SIZE, fallback.maxSize));

  return {
    enabled: typeof raw.enabled === 'boolean' ? raw.enabled : fallback.enabled,
    fontId,
    fontFamily,
    fontCategory:
      typeof raw.fontCategory === 'string' && raw.fontCategory ? raw.fontCategory.slice(0, 40) : bundled?.category ?? fallback.fontCategory,
    fontSubset: typeof raw.fontSubset === 'string' && raw.fontSubset ? raw.fontSubset.slice(0, 40) : bundled?.subset ?? 'latin',
    fontWeights,
    defaultWeight,
    allowedWeights: finalAllowed,
    leading: wantedLeading,
    minLeading,
    maxLeading,
    minSize,
    maxSize,
  };
}

function sanitizeTypography(raw: unknown, fallback: TypographyConfig): TypographyConfig {
  if (!isRecord(raw)) return fallback;
  return {
    title: sanitizeStyle(raw.title, fallback.title),
    subtitle: sanitizeStyle(raw.subtitle, fallback.subtitle),
    label: sanitizeStyle(raw.label, fallback.label),
  };
}

function sanitizePalettes(raw: unknown, fallback: PaletteDef[]): PaletteDef[] {
  if (!Array.isArray(raw)) return fallback;
  const seen = new Set<string>();
  const result: PaletteDef[] = [];
  const baseFallback = fallback[0] ?? PALETTES[0];
  for (const item of raw) {
    if (!isRecord(item) || typeof item.id !== 'string' || !item.id.trim()) continue;
    const id = item.id.trim().replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 40) || `palette-${result.length + 1}`;
    if (seen.has(id)) continue;
    const colors = isRecord(item.colors) ? item.colors : {};
    const base = cleanColor(colors.base, baseFallback.colors.base);
    const palette: PaletteDef = {
      id,
      name: typeof item.name === 'string' && item.name.trim() ? item.name.trim().slice(0, 36) : `Palette ${result.length + 1}`,
      note: typeof item.note === 'string' ? item.note.slice(0, 90) : '',
      dark: !isLight(base),
      colors: {
        base,
        ink: cleanColor(colors.ink, baseFallback.colors.ink),
        soft: cleanColor(colors.soft, baseFallback.colors.soft),
        accent: cleanColor(colors.accent, baseFallback.colors.accent),
        accent2: cleanColor(colors.accent2, baseFallback.colors.accent2),
        surface: cleanColor(colors.surface, baseFallback.colors.surface),
      },
    };
    seen.add(id);
    result.push(palette);
  }
  return result.length ? result : fallback;
}

function sanitizeFormats(raw: unknown, fallback: StudioFormat[]): StudioFormat[] {
  if (!Array.isArray(raw)) return fallback;
  const builtinById = Object.fromEntries(FORMATS.map((format) => [format.id, format]));
  const seen = new Set<string>();
  const result: StudioFormat[] = [];
  for (const item of raw) {
    if (!isRecord(item)) continue;
    const id = typeof item.id === 'string' && /^[a-zA-Z0-9_-]{2,48}$/.test(item.id) ? item.id : '';
    const name = typeof item.name === 'string' && item.name.trim() ? item.name.trim().slice(0, 40) : '';
    const w = Math.round(Number(item.w));
    const h = Math.round(Number(item.h));
    if (!id || !name || seen.has(id)) continue;
    if (!Number.isFinite(w) || !Number.isFinite(h) || w < 64 || h < 64 || w > 8000 || h > 8000) continue;
    const builtin = builtinById[id];
    seen.add(id);
    result.push({
      id,
      name,
      w,
      h,
      short: builtin ? builtin.short : name.slice(0, 18),
      platform: builtin ? builtin.platform : 'Custom',
      ratio: builtin ? builtin.ratio : formatRatio(w, h),
      enabled: typeof item.enabled === 'boolean' ? item.enabled : true,
      custom: builtin ? false : item.custom !== false,
    });
  }
  if (!result.length) return fallback;
  if (!result.some((format) => format.enabled)) result[0].enabled = true;
  return result;
}

function sanitizeColorRules(raw: unknown, fallback: ColorRules): ColorRules {
  const source = isRecord(raw) ? raw : {};
  const rules = {} as ColorRules;
  for (const bg of COLOR_ROLES) {
    const rawList = source[bg];
    const list = Array.isArray(rawList) ? rawList.filter((role): role is ColorRole => COLOR_ROLE_SET.has(role as ColorRole) && role !== bg) : [];
    const unique = Array.from(new Set(list));
    rules[bg] = unique.length ? unique : fallback[bg].filter((role) => role !== bg);
    if (!rules[bg].length) rules[bg] = [bg === 'ink' ? 'base' : 'ink'];
  }
  return rules;
}

/** Deep-validate any config read from R2 (or edited in the designer pages). */
export function sanitizeStudioConfig(raw: unknown): StudioConfig {
  const fallback = createDefaultStudioConfig();
  if (!isRecord(raw)) return fallback;

  const brandRaw = isRecord(raw.brand) ? raw.brand : {};
  const brandName =
    typeof brandRaw.name === 'string' && brandRaw.name.trim() ? brandRaw.name.trim().slice(0, 32) : fallback.brand.name;
  const icon =
    typeof brandRaw.icon === 'string' && brandRaw.icon.startsWith('data:image/') && brandRaw.icon.length <= BRAND_ICON_LIMIT * 1.5
      ? brandRaw.icon
      : null;

  const gridRaw = isRecord(raw.grid) ? raw.grid : {};
  const clampGrid = (value: unknown, def: number) => {
    const n = Math.round(Number(value));
    return Number.isFinite(n) ? Math.min(GRID_MAX, Math.max(GRID_MIN, n)) : def;
  };
  const grid: GridConfig = { cols: clampGrid(gridRaw.cols, GRID_UNITS), rows: clampGrid(gridRaw.rows, GRID_UNITS) };

  const palettes = sanitizePalettes(raw.palettes, fallback.palettes);
  const defaultPaletteId =
    typeof raw.defaultPaletteId === 'string' && palettes.some((p) => p.id === raw.defaultPaletteId)
      ? raw.defaultPaletteId
      : palettes[0].id;
  const defaultBackgroundRole = COLOR_ROLE_SET.has(raw.defaultBackgroundRole as ColorRole)
    ? (raw.defaultBackgroundRole as ColorRole)
    : 'base';
  const formats = sanitizeFormats(raw.formats, fallback.formats);
  const typography = sanitizeTypography(raw.typography, fallback.typography);
  const baseForRules = palettes.find((p) => p.id === defaultPaletteId) ?? palettes[0];
  const colorRules = sanitizeColorRules(raw.colorRules, autoColorRules(baseForRules));

  return {
    version: 1,
    brand: { name: brandName, icon },
    grid,
    formats,
    palettes,
    defaultPaletteId,
    defaultBackgroundRole,
    typography,
    colorRules,
    ...(typeof raw.updatedAt === 'string' ? { updatedAt: raw.updatedAt.slice(0, 40) } : {}),
  };
}

export function getEnabledFormats(studio: StudioConfig): StudioFormat[] {
  const enabled = studio.formats.filter((format) => format.enabled);
  return enabled.length ? enabled : [studio.formats[0] ?? { ...FORMATS[0], enabled: true }];
}

export function getStudioFormat(studio: StudioConfig, formatId: string): StudioFormat {
  const enabled = getEnabledFormats(studio);
  return enabled.find((format) => format.id === formatId) ?? enabled[0];
}

export function getStudioPalette(studio: StudioConfig, paletteId: string): PaletteDef {
  return (
    studio.palettes.find((palette) => palette.id === paletteId) ??
    studio.palettes.find((palette) => palette.id === studio.defaultPaletteId) ??
    studio.palettes[0] ??
    PALETTES[0]
  );
}

export function backgroundRole(doc: Pick<Doc, 'bgRole'>): ColorRole {
  return COLOR_ROLE_SET.has(doc.bgRole) ? doc.bgRole : 'base';
}

/** Text colors editors may pick for a given canvas background role. */
export function allowedTextColors(studio: StudioConfig, bgRole: ColorRole): ColorRole[] {
  const bg = COLOR_ROLE_SET.has(bgRole) ? bgRole : 'base';
  const configured = studio.colorRules[bg];
  if (Array.isArray(configured)) {
    const clean = configured.filter((role): role is ColorRole => COLOR_ROLE_SET.has(role as ColorRole) && role !== bg);
    if (clean.length) return clean;
  }
  const fallbackPalette = getStudioPalette(studio, studio.defaultPaletteId);
  return autoColorRules(fallbackPalette)[bg].filter((role) => role !== bg);
}

export function pickAllowedColor(preferred: ColorRole, allowed: ColorRole[]): ColorRole {
  if (allowed.includes(preferred)) return preferred;
  return allowed[0] ?? (preferred === 'ink' ? 'base' : 'ink');
}

export function preferredTextColor(kind: TextKind): ColorRole {
  return kind === 'title' ? 'ink' : kind === 'subtitle' ? 'soft' : 'accent';
}

export function styleLabel(kind: TextKind): string {
  return STYLE_LABELS[kind];
}
