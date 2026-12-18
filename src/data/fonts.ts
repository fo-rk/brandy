import spaceGroteskUrl from '@fontsource-variable/space-grotesk/files/space-grotesk-latin-wght-normal.woff2?url';
import bricolageUrl from '@fontsource-variable/bricolage-grotesque/files/bricolage-grotesque-latin-wght-normal.woff2?url';
import frauncesUrl from '@fontsource-variable/fraunces/files/fraunces-latin-wght-normal.woff2?url';
import playfairUrl from '@fontsource-variable/playfair-display/files/playfair-display-latin-wght-normal.woff2?url';
import instrumentSerifUrl from '@fontsource/instrument-serif/files/instrument-serif-latin-400-normal.woff2?url';
import syneUrl from '@fontsource-variable/syne/files/syne-latin-wght-normal.woff2?url';
import interUrl from '@fontsource-variable/inter/files/inter-latin-wght-normal.woff2?url';
import dmSansUrl from '@fontsource-variable/dm-sans/files/dm-sans-latin-wght-normal.woff2?url';
import manropeUrl from '@fontsource-variable/manrope/files/manrope-latin-wght-normal.woff2?url';
import newsreaderUrl from '@fontsource-variable/newsreader/files/newsreader-latin-wght-normal.woff2?url';
import type { FontsourceMeta, TextKind, TextStyleConfig, TypographyConfig } from '../types';

export interface BundledFont {
  id: string;
  family: string;
  category: string;
  subset: string;
  weights: number[];
  variable: boolean;
  url: string;
  fallback: 'sans-serif' | 'serif';
  minWeight: number;
  maxWeight: number;
  titleTracking: number;
}

/**
 * Ten families ship inside the bundle so the default studio works offline and
 * without a third-party request. Any other Fontsource family is streamed from
 * the Fontsource CDN on demand (see `loadStyleFace` below).
 */
export const BUNDLED_FONTS: BundledFont[] = [
  {
    id: 'space-grotesk',
    family: 'Space Grotesk',
    category: 'sans-serif',
    subset: 'latin',
    weights: [300, 400, 500, 600, 700],
    variable: true,
    url: spaceGroteskUrl,
    fallback: 'sans-serif',
    minWeight: 300,
    maxWeight: 700,
    titleTracking: -0.04,
  },
  {
    id: 'bricolage-grotesque',
    family: 'Bricolage Grotesque',
    category: 'sans-serif',
    subset: 'latin',
    weights: [200, 300, 400, 500, 600, 700, 800],
    variable: true,
    url: bricolageUrl,
    fallback: 'sans-serif',
    minWeight: 200,
    maxWeight: 800,
    titleTracking: -0.035,
  },
  {
    id: 'fraunces',
    family: 'Fraunces',
    category: 'serif',
    subset: 'latin',
    weights: [100, 200, 300, 400, 500, 600, 700, 800, 900],
    variable: true,
    url: frauncesUrl,
    fallback: 'serif',
    minWeight: 100,
    maxWeight: 900,
    titleTracking: -0.025,
  },
  {
    id: 'playfair-display',
    family: 'Playfair Display',
    category: 'serif',
    subset: 'latin',
    weights: [400, 500, 600, 700, 800, 900],
    variable: true,
    url: playfairUrl,
    fallback: 'serif',
    minWeight: 400,
    maxWeight: 900,
    titleTracking: -0.02,
  },
  {
    id: 'instrument-serif',
    family: 'Instrument Serif',
    category: 'serif',
    subset: 'latin',
    weights: [400],
    variable: false,
    url: instrumentSerifUrl,
    fallback: 'serif',
    minWeight: 400,
    maxWeight: 400,
    titleTracking: -0.015,
  },
  {
    id: 'syne',
    family: 'Syne',
    category: 'sans-serif',
    subset: 'latin',
    weights: [400, 500, 600, 700, 800],
    variable: true,
    url: syneUrl,
    fallback: 'sans-serif',
    minWeight: 400,
    maxWeight: 800,
    titleTracking: -0.03,
  },
  {
    id: 'inter',
    family: 'Inter',
    category: 'sans-serif',
    subset: 'latin',
    weights: [100, 200, 300, 400, 500, 600, 700, 800, 900],
    variable: true,
    url: interUrl,
    fallback: 'sans-serif',
    minWeight: 100,
    maxWeight: 900,
    titleTracking: -0.025,
  },
  {
    id: 'dm-sans',
    family: 'DM Sans',
    category: 'sans-serif',
    subset: 'latin',
    weights: [100, 200, 300, 400, 500, 600, 700, 800, 900, 1000],
    variable: true,
    url: dmSansUrl,
    fallback: 'sans-serif',
    minWeight: 100,
    maxWeight: 1000,
    titleTracking: -0.025,
  },
  {
    id: 'manrope',
    family: 'Manrope',
    category: 'sans-serif',
    subset: 'latin',
    weights: [200, 300, 400, 500, 600, 700, 800],
    variable: true,
    url: manropeUrl,
    fallback: 'sans-serif',
    minWeight: 200,
    maxWeight: 800,
    titleTracking: -0.03,
  },
  {
    id: 'newsreader',
    family: 'Newsreader',
    category: 'serif',
    subset: 'latin',
    weights: [200, 300, 400, 500, 600, 700, 800],
    variable: true,
    url: newsreaderUrl,
    fallback: 'serif',
    minWeight: 200,
    maxWeight: 800,
    titleTracking: -0.02,
  },
];

export const BUNDLED_BY_ID: Record<string, BundledFont> = Object.fromEntries(BUNDLED_FONTS.map((font) => [font.id, font]));

export const FONTSOURCE_API = 'https://api.fontsource.org/v1/fonts';
export const FONTSOURCE_CDN = 'https://cdn.jsdelivr.net/fontsource/fonts';

/** CSS family alias used for every configurable style face. */
export function fontAlias(fontId: string): string {
  return `brandy-${fontId.toLowerCase().replace(/[^a-z0-9-]/g, '-')}`;
}

export function styleFontStack(style: Pick<TextStyleConfig, 'fontId' | 'fontCategory'>): string {
  const category = (style.fontCategory || '').toLowerCase();
  const fallback = category.includes('serif') ? 'serif' : category.includes('mono') ? 'monospace' : 'sans-serif';
  return `"${fontAlias(style.fontId)}", ${fallback}`;
}

export function fallbackFontCatalog(): FontsourceMeta[] {
  return BUNDLED_FONTS.map((font) => ({
    id: font.id,
    family: font.family,
    category: font.category,
    subsets: ['latin'],
    defSubset: 'latin',
    weights: font.weights,
    variable: font.variable,
  }));
}

let catalogPromise: Promise<FontsourceMeta[]> | null = null;

/** Fetch the full Fontsource catalogue (2,000+ families) once per tab. */
export function getFontsourceCatalog(): Promise<FontsourceMeta[]> {
  if (catalogPromise) return catalogPromise;
  catalogPromise = (async () => {
    const res = await fetch(FONTSOURCE_API, { headers: { accept: 'application/json' } });
    if (!res.ok) throw new Error(`Fontsource catalogue request failed (${res.status}).`);
    const raw = (await res.json()) as Array<Record<string, unknown>>;
    if (!Array.isArray(raw)) throw new Error('Unexpected Fontsource catalogue response.');
    const seen = new Set<string>();
    const fonts: FontsourceMeta[] = [];
    for (const item of raw) {
      const id = typeof item.id === 'string' ? item.id : '';
      const family = typeof item.family === 'string' ? item.family : '';
      if (!id || !family || seen.has(id)) continue;
      const weights = Array.isArray(item.weights)
        ? item.weights.filter((w): w is number => typeof w === 'number' && Number.isFinite(w) && w > 0).sort((a, b) => a - b)
        : [400];
      const subsets = Array.isArray(item.subsets) ? item.subsets.filter((s): s is string => typeof s === 'string') : ['latin'];
      seen.add(id);
      fonts.push({
        id,
        family,
        category: typeof item.category === 'string' && item.category ? item.category : 'sans-serif',
        subsets: subsets.length ? subsets : ['latin'],
        defSubset: typeof item.defSubset === 'string' && item.defSubset ? item.defSubset : subsets[0] || 'latin',
        weights: weights.length ? weights : [400],
        variable: Boolean(item.variable),
      });
    }
    fonts.sort((a, b) => a.family.localeCompare(b.family));
    return fonts;
  })().catch((error: unknown) => {
    catalogPromise = null;
    throw error;
  });
  return catalogPromise;
}

/** Convert a catalogue entry (or bundled font) into a style seed. */
export function styleFromMeta(
  meta: Pick<FontsourceMeta, 'id' | 'family' | 'category' | 'subsets' | 'defSubset' | 'weights'>,
  previous?: Partial<TextStyleConfig>,
): TextStyleConfig {
  const subset = meta.subsets.includes('latin') ? 'latin' : meta.defSubset || meta.subsets[0] || 'latin';
  const weights = meta.weights.length ? meta.weights : [400];
  const allowedSource = previous?.allowedWeights?.filter((w) => weights.includes(w)) ?? [];
  const allowedWeights = allowedSource.length ? allowedSource : weights.slice();
  const wantedDefault = previous?.defaultWeight ?? weights[Math.min(weights.length - 1, Math.floor(weights.length / 2))];
  const defaultWeight = allowedWeights.includes(wantedDefault as number)
    ? (wantedDefault as number)
    : allowedWeights.includes(400)
      ? 400
      : allowedWeights[0];
  return {
    enabled: previous?.enabled ?? true,
    fontId: meta.id,
    fontFamily: meta.family,
    fontCategory: meta.category,
    fontSubset: subset,
    fontWeights: weights,
    defaultWeight,
    allowedWeights,
    leading: previous?.leading ?? 1.2,
    minLeading: previous?.minLeading ?? 0.85,
    maxLeading: previous?.maxLeading ?? 2,
    minSize: previous?.minSize ?? 0.014,
    maxSize: previous?.maxSize ?? 0.22,
  };
}

/** Clamp an editor-chosen type size (fraction of the canvas short side) to the style range. */
export function resolveStyleSize(
  size: number | undefined,
  style: Pick<TextStyleConfig, 'minSize' | 'maxSize'>,
): number {
  const fallback = (style.minSize + style.maxSize) / 2;
  const value = typeof size === 'number' && Number.isFinite(size) ? size : fallback;
  return Math.min(style.maxSize, Math.max(style.minSize, value));
}

/** Clamp an editor-chosen line-height multiple to the style's leading range. */
export function resolveStyleLeading(
  leading: number | undefined,
  style: Pick<TextStyleConfig, 'leading' | 'minLeading' | 'maxLeading'>,
): number {
  const wanted =
    typeof leading === 'number' && Number.isFinite(leading) ? leading : style.leading;
  return Math.min(style.maxLeading, Math.max(style.minLeading, wanted));
}

const UI_ALIAS = 'Inter Variable';
let uiFontPromise: Promise<void> | null = null;

/** Load the bundled Inter face used by the interface chrome. */
export function loadUiFonts(): Promise<void> {
  if (uiFontPromise) return uiFontPromise;
  uiFontPromise = (async () => {
    try {
      const inter = BUNDLED_BY_ID.inter;
      const face = new FontFace(UI_ALIAS, `url("${inter.url}") format("woff2")`, {
        weight: `${inter.minWeight} ${inter.maxWeight}`,
        style: 'normal',
        display: 'swap',
      });
      const loaded = await face.load();
      document.fonts.add(loaded);
      await document.fonts.ready;
    } catch (error) {
      console.warn('Brandy: the UI font failed to load.', error);
    }
  })();
  return uiFontPromise;
}

const loadedFaces = new Set<string>();
const pendingFaces = new Map<string, Promise<void>>();
const failedFaces = new Set<string>();

function loadFontFace(key: string, alias: string, url: string, weightRange: string): Promise<void> {
  if (loadedFaces.has(key)) return Promise.resolve();
  if (failedFaces.has(key)) return Promise.reject(new Error(`Font face unavailable: ${key}`));
  const pending = pendingFaces.get(key);
  if (pending) return pending;

  const promise = (async () => {
    const face = new FontFace(alias, `url("${url}") format("woff2")`, {
      weight: weightRange,
      style: 'normal',
      display: 'swap',
    });
    const loaded = await face.load();
    document.fonts.add(loaded);
    loadedFaces.add(key);
  })();
  const tracked = promise.catch((error: unknown) => {
    failedFaces.add(key);
    console.warn(`Brandy: Fontsource face failed to load (${key}).`, error);
    throw error;
  });
  pendingFaces.set(key, tracked);
  tracked.then(
    () => {
      if (pendingFaces.get(key) === tracked) pendingFaces.delete(key);
    },
    () => {
      if (pendingFaces.get(key) === tracked) pendingFaces.delete(key);
    },
  );
  return tracked;
}

/** URL for a Fontsource CDN face (non-bundled families). */
export function fontsourceFaceUrl(fontId: string, subset: string, weight: number): string {
  return `${FONTSOURCE_CDN}/${fontId}@latest/${subset}-${weight}-normal.woff2`;
}

async function loadFontFaceFor(
  fontId: string,
  fontSubset: string,
  weight: number,
  alias = fontAlias(fontId),
): Promise<void> {
  const bundled = BUNDLED_BY_ID[fontId];
  if (bundled) {
    const range = bundled.minWeight === bundled.maxWeight ? `${bundled.minWeight}` : `${bundled.minWeight} ${bundled.maxWeight}`;
    await loadFontFace(`bundled:${bundled.id}`, alias, bundled.url, range);
    return;
  }
  const subset = fontSubset || 'latin';
  await loadFontFace(`cdn:${fontId}:${subset}:${weight}`, alias, fontsourceFaceUrl(fontId, subset, weight), `${weight}`);
}

async function loadStyleFace(style: TextStyleConfig, weight: number): Promise<void> {
  await loadFontFaceFor(style.fontId, style.fontSubset || 'latin', weight);
}

/** Weight used for a lightweight picker preview: prefer Regular, otherwise the nearest available weight. */
export function previewWeightFor(meta: Pick<FontsourceMeta, 'weights'>): number {
  const weights = meta.weights.length ? meta.weights : [400];
  if (weights.includes(400)) return 400;
  return weights.reduce((best, weight) => (Math.abs(weight - 400) < Math.abs(best - 400) ? weight : best), weights[0]);
}

export function previewSubsetFor(meta: Pick<FontsourceMeta, 'subsets' | 'defSubset'>): string {
  return meta.subsets.includes('latin') ? 'latin' : meta.defSubset || meta.subsets[0] || 'latin';
}

const MAX_PREVIEW_LOADS = 4;
let activePreviewLoads = 0;
const previewWaiters: Array<() => void> = [];

function runPreviewLoad(task: () => Promise<void>): Promise<void> {
  return new Promise<void>((resolve, reject) => {
    const start = () => {
      activePreviewLoads += 1;
      task()
        .then(resolve, reject)
        .finally(() => {
          activePreviewLoads -= 1;
          const next = previewWaiters.shift();
          if (next) next();
        });
    };
    if (activePreviewLoads < MAX_PREVIEW_LOADS) start();
    else previewWaiters.push(start);
  });
}

/**
 * Load a single face for a font-family picker preview. Callers should only invoke
 * this when the row scrolls into view so a 2,000-family catalogue stays light.
 */
export function loadFontPreview(meta: Pick<FontsourceMeta, 'id' | 'subsets' | 'defSubset' | 'weights'>): Promise<void> {
  const weight = previewWeightFor(meta);
  const subset = previewSubsetFor(meta);
  return runPreviewLoad(() => loadFontFaceFor(meta.id, subset, weight));
}

/** Load every face a style can use (its default plus all allowed weights). */
export async function ensureStyleFonts(style: TextStyleConfig): Promise<void> {
  const weights = Array.from(new Set([style.defaultWeight, ...style.allowedWeights]));
  const results = await Promise.allSettled(weights.map((weight) => loadStyleFace(style, weight)));
  const failed = results.some((result) => result.status === 'rejected');
  if (failed) throw new Error(`Some weights for ${style.fontFamily} could not be loaded.`);
}

export async function ensureTypographyFonts(typography: TypographyConfig): Promise<void> {
  const styles = Object.values(typography);
  const results = await Promise.allSettled(styles.map((style) => ensureStyleFonts(style)));
  if (results.every((result) => result.status === 'rejected')) {
    throw new Error('The configured Fontsource fonts could not be loaded.');
  }
}

export function resolveStyleWeight(weight: number | undefined, style: Pick<TextStyleConfig, 'allowedWeights' | 'defaultWeight'>): number {
  if (typeof weight === 'number' && style.allowedWeights.includes(weight)) return weight;
  if (style.allowedWeights.includes(style.defaultWeight)) return style.defaultWeight;
  return style.allowedWeights[0] ?? style.defaultWeight ?? 400;
}

/** Optical tracking for display titles. */
export function titleTrackingFor(style: TextStyleConfig): number {
  const bundled = BUNDLED_BY_ID[style.fontId];
  if (bundled) return bundled.titleTracking;
  const category = (style.fontCategory || '').toLowerCase();
  if (category.includes('serif')) return -0.015;
  if (category.includes('display')) return -0.012;
  if (category.includes('mono')) return -0.02;
  return -0.025;
}

/** Build the CSS font string used by Canvas and previews. */
export function styleFontCss(style: TextStyleConfig, weight: number, sizePx: number): string {
  const resolved = resolveStyleWeight(weight, style);
  return `${resolved} ${sizePx}px ${styleFontStack(style)}`;
}

export function styleForKind(typography: TypographyConfig, kind: TextKind): TextStyleConfig {
  return typography[kind];
}
