import { useLayoutEffect, useMemo, useRef } from 'react';
import { getStudioFormat, getStudioPalette } from '../data/studio';
import { computeLayout } from '../lib/layout';
import { renderExport } from '../lib/render';
import type { Doc, StudioConfig } from '../types';

interface TemplatePreviewProps {
  doc: Doc;
  studio: StudioConfig;
  fontTick: number;
  imageTick: number;
  className?: string;
}

/**
 * Renders artwork through the same paint pipeline as PNG export so template
 * thumbnails stay WYSIWYG with the current studio palette, grid and fonts.
 */
export function TemplatePreview({ doc, studio, fontTick, imageTick, className }: TemplatePreviewProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const layout = useMemo(() => computeLayout(doc, studio), [doc, studio, fontTick]);

  useLayoutEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const format = getStudioFormat(studio, doc.formatId);
    const palette = getStudioPalette(studio, doc.paletteId);
    const baseColor = palette.colors[doc.bgRole] ?? palette.colors.base;
    renderExport(canvas, doc, layout, 420 / format.w, palette, baseColor);
  }, [doc, studio, layout, fontTick, imageTick]);

  return <canvas ref={canvasRef} className={`template-preview-canvas ${className ?? ''}`} aria-hidden="true" />;
}
