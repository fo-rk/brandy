import type { PaletteDef } from '../types';
import type { ColorRole, Doc, ImageElement } from '../types';
import { getCachedImage } from './assets';
import { alpha, clamp, isLight } from './color';
import type { Box, DesignLayout, ImageLayout, TextLayout } from './layout';
import { layoutHasContent, setLetterSpacing } from './layout';

const TAU = Math.PI * 2;
export const SELECTION_COLOR = '#2F6BFF';
const UI_FONT = '600 11px "Inter Variable", ui-sans-serif, system-ui, -apple-system, "Segoe UI", sans-serif';

function roleColor(palette: PaletteDef, role: ColorRole): string {
  return palette.colors[role];
}

function roundRectPath(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number): void {
  const radius = Math.max(0, Math.min(r, w / 2, h / 2));
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + w, y, x + w, y + h, radius);
  ctx.arcTo(x + w, y + h, x, y + h, radius);
  ctx.arcTo(x, y + h, x, y, radius);
  ctx.arcTo(x, y, x + w, y, radius);
  ctx.closePath();
}

function imageShapePath(ctx: CanvasRenderingContext2D, w: number, h: number, radius: number, isCircle: boolean): void {
  if (isCircle) {
    ctx.beginPath();
    ctx.arc(0, 0, Math.min(w, h) / 2, 0, TAU);
  } else {
    roundRectPath(ctx, -w / 2, -h / 2, w, h, radius * 0.5 * Math.min(w, h));
  }
}

function drawImageElement(
  ctx: CanvasRenderingContext2D,
  layout: ImageLayout,
  el: ImageElement,
  palette: PaletteDef,
): void {
  const image = getCachedImage(el.assetId);
  const { width: w, height: h } = layout;

  ctx.save();
  ctx.translate(layout.center.x, layout.center.y);
  ctx.rotate((layout.rotation * Math.PI) / 180);
  imageShapePath(ctx, w, h, layout.radius, layout.isCircle);
  ctx.clip();

  if (image) {
    const nw = image.naturalWidth || image.width;
    const nh = image.naturalHeight || image.height;
    const sx = clamp(el.crop.x, 0, 1) * nw;
    const sy = clamp(el.crop.y, 0, 1) * nh;
    const sw = Math.min(clamp(el.crop.w, 0.001, 1) * nw, nw - sx);
    const sh = Math.min(clamp(el.crop.h, 0.001, 1) * nh, nh - sy);
    if (sw > 0 && sh > 0) {
      if (layout.isCircle) {
        // Circle mode fills the layer width and center-crops the source to a square.
        const side = Math.min(sw, sh);
        const squareX = sx + (sw - side) / 2;
        const squareY = sy + (sh - side) / 2;
        ctx.drawImage(image, squareX, squareY, side, side, -w / 2, -h / 2, w, h);
      } else {
        ctx.drawImage(image, sx, sy, sw, sh, -w / 2, -h / 2, w, h);
      }
    }
  } else {
    // Placeholder while the R2 bitmap is still loading (or if it was removed).
    ctx.fillStyle = alpha(palette.colors.ink, 0.11);
    ctx.fillRect(-w / 2, -h / 2, w, h);
    ctx.strokeStyle = alpha(palette.colors.ink, 0.26);
    ctx.lineWidth = Math.max(1, Math.min(w, h) * 0.012);
    ctx.beginPath();
    ctx.moveTo(-w / 2, -h / 2);
    ctx.lineTo(w / 2, h / 2);
    ctx.moveTo(w / 2, -h / 2);
    ctx.lineTo(-w / 2, h / 2);
    ctx.stroke();
  }
  ctx.restore();
}

function drawText(ctx: CanvasRenderingContext2D, layout: TextLayout, color: string): void {
  ctx.save();
  ctx.font = layout.fontCss;
  ctx.fillStyle = color;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
  setLetterSpacing(ctx, layout.trackingPx);

  const baseline = layout.box.y + layout.baselineInLine;
  layout.lines.forEach((line, index) => {
    if (!line.text) return;
    let x = layout.box.x;
    if (layout.align === 'center') x = layout.box.x + (layout.box.w - line.width) / 2;
    else if (layout.align === 'right') x = layout.box.x + layout.box.w - line.width;
    ctx.fillText(line.text, x, baseline + index * layout.lineHeightPx);
  });
  ctx.restore();
}

/** Paint the finished artwork in design-space pixels. Shared by preview and export. */
export function drawDesign(
  ctx: CanvasRenderingContext2D,
  doc: Doc,
  layout: DesignLayout,
  palette: PaletteDef,
  baseColor: string,
): void {
  const { W, H } = layout;
  ctx.save();

  // The canvas background is always a flat fill using the selected palette color.
  ctx.fillStyle = baseColor;
  ctx.fillRect(0, 0, W, H);

  ctx.beginPath();
  ctx.rect(0, 0, W, H);
  ctx.clip();

  for (const image of layout.images) {
    const el = doc.elements.find((e) => e.id === image.id);
    if (el && el.kind === 'image') drawImageElement(ctx, image, el, palette);
  }
  for (const text of layout.texts) {
    const el = doc.elements.find((e) => e.id === text.id);
    if (el && el.kind !== 'image') drawText(ctx, text, roleColor(palette, el.color));
  }
  ctx.restore();
}

function boxToCss(box: Box, s: number): Box {
  return { x: box.x * s, y: box.y * s, w: box.w * s, h: box.h * s };
}

function drawImageSelection(
  ctx: CanvasRenderingContext2D,
  item: ImageLayout,
  s: number,
  cssWidth: number,
  cssHeight: number,
  pad: number,
): void {
  const cx = item.center.x * s;
  const cy = item.center.y * s;
  const w = item.width * s;
  const h = item.height * s;
  const minSide = Math.min(w, h);
  const rad = (item.rotation * Math.PI) / 180;
  const outerTransform = ctx.getTransform();

  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(rad);

  const strokeOutline = (color: string, lineWidth: number) => {
    imageShapePath(ctx, w, h, item.radius, item.isCircle);
    ctx.strokeStyle = color;
    ctx.lineWidth = lineWidth;
    ctx.stroke();
  };
  strokeOutline('rgba(255, 255, 255, 0.95)', 3);
  strokeOutline(SELECTION_COLOR, 1.5);

  // Handles always remain square on screen, positioned on the rotated shape.
  const hs = 8;
  const points: Array<[number, number]> = item.isCircle
    ? [
        [0, -minSide / 2],
        [minSide / 2, 0],
        [0, minSide / 2],
        [-minSide / 2, 0],
      ]
    : [
        [-w / 2, -h / 2],
        [w / 2, -h / 2],
        [-w / 2, h / 2],
        [w / 2, h / 2],
      ];
  const cos = Math.cos(rad);
  const sin = Math.sin(rad);
  for (const [px, py] of points) {
    const wx = cx + px * cos - py * sin;
    const wy = cy + px * sin + py * cos;
    ctx.save();
    ctx.setTransform(outerTransform);
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(wx - hs / 2, wy - hs / 2, hs, hs);
    ctx.strokeStyle = SELECTION_COLOR;
    ctx.lineWidth = 1.5;
    ctx.strokeRect(wx - hs / 2, wy - hs / 2, hs, hs);
    ctx.restore();
  }
  ctx.restore();

  // Tag floats above the topmost point of the rotated image.
  const topLocalY = (item.isCircle ? -minSide / 2 : -h / 2) - 6;
  const tagX = cx - topLocalY * sin;
  const tagY = cy + topLocalY * cos;

  ctx.save();
  ctx.font = UI_FONT;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  setLetterSpacing(ctx, 0);
  const tag = item.tag;
  const tw = ctx.measureText(tag).width + 16;
  const minX = -pad + 4;
  const maxX = Math.max(minX, cssWidth + pad - tw - 4);
  const minY = -pad + 4;
  const maxY = Math.max(minY, cssHeight + pad - 24);
  const tx = clamp(tagX - tw / 2, minX, maxX);
  let ty = tagY - 24;
  if (ty < minY) ty = Math.min(maxY, tagY + 12);
  roundRectPath(ctx, tx, ty, tw, 20, 5);
  ctx.fillStyle = SELECTION_COLOR;
  ctx.fill();
  ctx.fillStyle = '#ffffff';
  ctx.fillText(tag, tx + 8, ty + 10.5);
  ctx.restore();
}

export interface PreviewOptions {
  cssWidth: number;
  cssHeight: number;
  pixelRatio?: number;
  selectedId: string | null;
  guides?: { x: number; y: number } | null;
  palette: PaletteDef;
  /** Resolved hex color for the canvas background (any palette role). */
  baseColor: string;
  /**
   * Extra CSS-pixel margin painted around the artboard so selection outlines,
   * handles and tags remain visible even when they sit outside the artwork.
   */
  padding?: number;
}

/** Render the artboard plus editor overlays (grid, snap guides, selection). */
export function renderPreview(canvas: HTMLCanvasElement, doc: Doc, layout: DesignLayout, options: PreviewOptions): void {
  const { cssWidth, cssHeight, selectedId, guides, palette } = options;
  const pad = Math.max(0, options.padding ?? 0);
  const pixelRatio = options.pixelRatio ?? Math.min(2.5, Math.max(1.5, window.devicePixelRatio || 1));
  const W = layout.W;
  const H = layout.H;
  const bw = Math.max(1, Math.round((cssWidth + pad * 2) * pixelRatio));
  const bh = Math.max(1, Math.round((cssHeight + pad * 2) * pixelRatio));
  if (canvas.width !== bw) canvas.width = bw;
  if (canvas.height !== bh) canvas.height = bh;

  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.clearRect(0, 0, bw, bh);

  // 1. Artwork in design units, clipped to the artboard rect inside the padded canvas.
  ctx.setTransform(pixelRatio * (cssWidth / W), 0, 0, pixelRatio * (cssHeight / H), pad * pixelRatio, pad * pixelRatio);
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  drawDesign(ctx, doc, layout, palette, options.baseColor);

  // 2. Editor chrome in CSS pixels, origin at the artboard's top-left corner.
  ctx.setTransform(pixelRatio, 0, 0, pixelRatio, pad * pixelRatio, pad * pixelRatio);
  const s = cssWidth / W;

  if (doc.showGrid) {
    const lightBase = isLight(options.baseColor);
    ctx.save();
    ctx.strokeStyle = lightBase ? 'rgba(15, 23, 42, 0.12)' : 'rgba(255, 255, 255, 0.18)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (let i = 1; i < layout.cols; i++) {
      const x = Math.round(((i / layout.cols) * W) * s) + 0.5;
      ctx.moveTo(x, 0);
      ctx.lineTo(x, cssHeight);
    }
    for (let j = 1; j < layout.rows; j++) {
      const y = Math.round(((j / layout.rows) * H) * s) + 0.5;
      ctx.moveTo(0, y);
      ctx.lineTo(cssWidth, y);
    }
    ctx.stroke();
    ctx.restore();
  }

  if (guides) {
    ctx.save();
    ctx.strokeStyle = SELECTION_COLOR;
    ctx.lineWidth = 1.25;
    ctx.beginPath();
    const gx = clamp((guides.x / layout.cols) * W, 0, W) * s;
    const gy = clamp((guides.y / layout.rows) * H, 0, H) * s;
    ctx.moveTo(gx, 0);
    ctx.lineTo(gx, cssHeight);
    ctx.moveTo(0, gy);
    ctx.lineTo(cssWidth, gy);
    ctx.stroke();
    ctx.restore();
  }

  if (selectedId) {
    const item = layout.byId[selectedId];
    if (item && item.kind === 'image') {
      drawImageSelection(ctx, item, s, cssWidth, cssHeight, pad);
    } else if (item) {
      const box = boxToCss(item.box, s);
      ctx.save();
      // Halo for legibility over any artwork
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.95)';
      ctx.lineWidth = 3;
      ctx.strokeRect(box.x, box.y, box.w, box.h);
      ctx.strokeStyle = SELECTION_COLOR;
      ctx.lineWidth = 1.5;
      ctx.strokeRect(box.x, box.y, box.w, box.h);

      // Corner handles (visual anchors)
      const hs = 8;
      const corners: Array<[number, number]> = [
        [box.x, box.y],
        [box.x + box.w, box.y],
        [box.x, box.y + box.h],
        [box.x + box.w, box.y + box.h],
      ];
      for (const [cx, cy] of corners) {
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(cx - hs / 2, cy - hs / 2, hs, hs);
        ctx.strokeStyle = SELECTION_COLOR;
        ctx.lineWidth = 1.5;
        ctx.strokeRect(cx - hs / 2, cy - hs / 2, hs, hs);
      }

      if (layoutHasContent(item)) {
        ctx.font = UI_FONT;
        ctx.textAlign = 'left';
        ctx.textBaseline = 'middle';
        setLetterSpacing(ctx, 0);
        const tag = item.tag;
        const tw = ctx.measureText(tag).width + 16;
        const minX = -pad + 4;
        const maxX = Math.max(minX, cssWidth + pad - tw - 4);
        const minY = -pad + 4;
        const maxY = Math.max(minY, cssHeight + pad - 24);
        const tx = clamp(box.x, minX, maxX);
        let ty = box.y - 26;
        if (ty < minY) ty = Math.min(maxY, box.y + box.h + 6);
        roundRectPath(ctx, tx, ty, tw, 20, 5);
        ctx.fillStyle = SELECTION_COLOR;
        ctx.fill();
        ctx.fillStyle = '#ffffff';
        ctx.fillText(tag, tx + 8, ty + 10.5);
      }
      ctx.restore();
    }
  }
}

/** Paint the artwork at an exact output pixel size. Never includes editor chrome. */
export function renderExport(
  canvas: HTMLCanvasElement,
  doc: Doc,
  layout: DesignLayout,
  scale: number,
  palette: PaletteDef,
  baseColor: string,
): void {
  const W = layout.W;
  const H = layout.H;
  canvas.width = Math.round(W * scale);
  canvas.height = Math.round(H * scale);
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas 2D is not available in this browser.');
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  ctx.setTransform(canvas.width / W, 0, 0, canvas.height / H, 0, 0);
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  drawDesign(ctx, doc, layout, palette, baseColor);
}
