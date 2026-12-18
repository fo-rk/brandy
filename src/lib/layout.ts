import {
  resolveStyleLeading,
  resolveStyleSize,
  resolveStyleWeight,
  styleFontCss,
  styleForKind,
  titleTrackingFor,
} from '../data/fonts';
import { getStudioFormat } from '../data/studio';
import { TEXT_KIND_LABELS } from '../types';
import type { Align, Doc, StudioConfig, TextElement, TextKind, TypographyConfig } from '../types';
import { clamp } from './color';

export interface Box {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface LineLayout {
  text: string;
  width: number;
}

export interface TextLayout {
  kind: 'text';
  id: string;
  type: TextKind;
  box: Box;
  lines: LineLayout[];
  fontCss: string;
  fontSize: number;
  lineHeightPx: number;
  trackingPx: number;
  baselineInLine: number;
  align: Align;
  tag: string;
  text: string;
}

export interface ImageLayout {
  kind: 'image';
  id: string;
  assetId: string;
  /** Unrotated bounding box in design pixels (square when clipped to a circle). */
  box: Box;
  center: { x: number; y: number };
  width: number;
  height: number;
  rotation: number;
  radius: number;
  isCircle: boolean;
  tag: string;
  name: string;
}

export type ElementLayout = TextLayout | ImageLayout;

export interface DesignLayout {
  W: number;
  H: number;
  unit: number;
  cols: number;
  rows: number;
  byId: Record<string, ElementLayout>;
  images: ImageLayout[];
  texts: TextLayout[];
}

type MeasureCtx = CanvasRenderingContext2D & { letterSpacing?: string };
let measureCtx: MeasureCtx | null = null;

function getMeasureCtx(): MeasureCtx {
  if (!measureCtx) {
    const c = document.createElement('canvas');
    c.width = 8;
    c.height = 8;
    measureCtx = c.getContext('2d') as MeasureCtx;
  }
  return measureCtx;
}

export function setLetterSpacing(ctx: CanvasRenderingContext2D, px: number): void {
  if ('letterSpacing' in ctx) {
    (ctx as MeasureCtx).letterSpacing = `${px}px`;
  }
}

function wrapText(ctx: MeasureCtx, text: string, maxWidth: number): string[] {
  const paragraphs = text.replace(/\r\n?/g, '\n').split('\n');
  const lines: string[] = [];

  for (const paragraph of paragraphs) {
    const trimmed = paragraph.trim();
    if (!trimmed) {
      lines.push('');
      continue;
    }
    const words = trimmed.split(/\s+/);
    let current = '';
    for (const word of words) {
      const candidate = current ? `${current} ${word}` : word;
      if (!current || ctx.measureText(candidate).width <= maxWidth) {
        current = candidate;
      } else {
        lines.push(current);
        current = word;
      }
    }
    if (current) lines.push(current);
  }

  return lines.length ? lines : [''];
}

function textStyleFor(el: TextElement, typography: TypographyConfig, unit: number) {
  const style = styleForKind(typography, el.kind);
  const weight = resolveStyleWeight(el.weight, style);
  const fontSize = resolveStyleSize(el.size, style) * unit;
  const lineHeightMul = resolveStyleLeading(el.leading, style);

  if (el.kind === 'title') {
    return {
      style,
      weight,
      fontSize,
      trackingEm: titleTrackingFor(style),
      lineHeightMul,
      displayText: el.text,
    };
  }
  if (el.kind === 'subtitle') {
    return {
      style,
      weight,
      fontSize,
      trackingEm: 0,
      lineHeightMul,
      displayText: el.text,
    };
  }
  return {
    style,
    weight,
    fontSize,
    trackingEm: 0.14,
    lineHeightMul,
    displayText: el.text.toUpperCase(),
  };
}

/** Lay out every element in design pixels (not screen pixels). */
export function computeLayout(doc: Doc, studio: StudioConfig): DesignLayout {
  const fmt = getStudioFormat(studio, doc.formatId);
  const W = fmt.w;
  const H = fmt.h;
  const unit = Math.min(W, H);
  const cols = studio.grid.cols;
  const rows = studio.grid.rows;
  const colW = W / cols;
  const rowH = H / rows;
  const ctx = getMeasureCtx();

  const byId: Record<string, ElementLayout> = {};
  const texts: TextLayout[] = [];
  const images: ImageLayout[] = [];

  for (const el of doc.elements) {
    if (el.kind === 'image') {
      const displayedAspect = clamp(el.aspect * (el.crop.w / el.crop.h), 0.04, 50);
      const w = Math.max(1, el.width * unit);
      const isCircle = el.radius >= 0.999;
      // At 100% rounding the image becomes a true circle, as wide as the image layer.
      const h = isCircle ? w : w / displayedAspect;
      const cx = el.x * colW;
      const cy = el.y * rowH;
      const layout: ImageLayout = {
        kind: 'image',
        id: el.id,
        assetId: el.assetId,
        box: { x: cx - w / 2, y: cy - h / 2, w, h },
        center: { x: cx, y: cy },
        width: w,
        height: h,
        rotation: el.rotation,
        radius: el.radius,
        isCircle,
        tag: 'Image',
        name: el.name,
      };
      images.push(layout);
      byId[el.id] = layout;
    } else {
      const style = textStyleFor(el, studio.typography, unit);
      const fontSize = Math.max(1, style.fontSize);
      const fontCssStr = styleFontCss(style.style, style.weight, fontSize);
      const trackingPx = style.trackingEm * fontSize;
      ctx.font = fontCssStr;
      setLetterSpacing(ctx, trackingPx);
      const boxW = clamp(el.width, 1, cols) * colW;
      const wrapped = wrapText(ctx, style.displayText, boxW);
      const lines: LineLayout[] = wrapped.map((lineText) => ({
        text: lineText,
        width: lineText ? ctx.measureText(lineText).width : 0,
      }));
      const metrics = ctx.measureText('Hxg');
      const ascent = metrics.fontBoundingBoxAscent || fontSize * 0.78;
      const descent = metrics.fontBoundingBoxDescent || fontSize * 0.22;
      const lineHeightPx = fontSize * style.lineHeightMul;
      const baselineInLine = (lineHeightPx - (ascent + descent)) / 2 + ascent;
      const boxH = lines.length * lineHeightPx;

      const layout: TextLayout = {
        kind: 'text',
        id: el.id,
        type: el.kind,
        box: { x: el.x * colW, y: el.y * rowH, w: boxW, h: boxH },
        lines,
        fontCss: fontCssStr,
        fontSize,
        lineHeightPx,
        trackingPx,
        baselineInLine,
        align: el.align,
        tag: TEXT_KIND_LABELS[el.kind],
        text: el.text,
      };
      texts.push(layout);
      byId[el.id] = layout;
    }
  }

  return { W, H, unit, cols, rows, byId, images, texts };
}

export function layoutHasContent(layout: ElementLayout): boolean {
  if (layout.kind === 'image') return true;
  return layout.lines.some((l) => l.text.trim().length > 0);
}

function hitsImage(item: ImageLayout, px: number, py: number): boolean {
  const dx = px - item.center.x;
  const dy = py - item.center.y;
  const rad = (item.rotation * Math.PI) / 180;
  const cos = Math.cos(rad);
  const sin = Math.sin(rad);
  const localX = dx * cos + dy * sin;
  const localY = -dx * sin + dy * cos;
  if (item.isCircle) {
    const r = item.width / 2;
    return localX * localX + localY * localY <= r * r;
  }
  return Math.abs(localX) <= item.width / 2 && Math.abs(localY) <= item.height / 2;
}

/** Topmost element under a design-space point (text above images). */
export function hitTest(layout: DesignLayout, px: number, py: number): string | null {
  const inside = (b: Box) => px >= b.x && px <= b.x + b.w && py >= b.y && py <= b.y + b.h;
  for (let i = layout.texts.length - 1; i >= 0; i--) {
    const item = layout.texts[i];
    if (inside(item.box)) return item.id;
  }
  for (let i = layout.images.length - 1; i >= 0; i--) {
    const item = layout.images[i];
    if (hitsImage(item, px, py)) return item.id;
  }
  return null;
}
