import { ensureTypographyFonts } from '../data/fonts';
import { getStudioFormat, getStudioPalette } from '../data/studio';
import type { Doc, ImageElement, StudioConfig } from '../types';
import { loadAssetImageById } from './assets';
import { computeLayout } from './layout';
import { exportFileName } from './model';
import { renderExport } from './render';

export interface ExportResult {
  blob: Blob;
  width: number;
  height: number;
  filename: string;
}

/** Render the document off-screen at `scale`× and encode a lossless PNG. */
export async function exportPng(doc: Doc, scale: number, studio: StudioConfig): Promise<ExportResult> {
  // Make sure every configured Fontsource style face is ready before painting.
  await ensureTypographyFonts(studio.typography);

  // Every image layer must be decoded from the R2 library before we paint.
  const imageLayers = doc.elements.filter((el): el is ImageElement => el.kind === 'image');
  const uniqueAssets = new Map<string, ImageElement>();
  for (const layer of imageLayers) {
    if (!uniqueAssets.has(layer.assetId)) uniqueAssets.set(layer.assetId, layer);
  }
  await Promise.all(
    Array.from(uniqueAssets.values(), async (layer) => {
      try {
        await loadAssetImageById(layer.assetId);
      } catch {
        throw new Error(`Could not load “${layer.name}” from the asset library. It may have been removed.`);
      }
    }),
  );

  const format = getStudioFormat(studio, doc.formatId);
  const palette = getStudioPalette(studio, doc.paletteId);
  const baseColor = palette.colors[doc.bgRole] ?? palette.colors.base;
  const layout = computeLayout(doc, studio);
  const canvas = document.createElement('canvas');

  try {
    renderExport(canvas, doc, layout, scale, palette, baseColor);
  } catch {
    throw new Error('This browser could not create the export canvas. Try a lower scale.');
  }

  const blob = await new Promise<Blob | null>((resolve) => {
    try {
      canvas.toBlob(resolve, 'image/png');
    } catch {
      resolve(null);
    }
  });

  if (!blob) {
    throw new Error('The PNG could not be encoded at this resolution. Try a lower scale.');
  }

  return {
    blob,
    width: Math.round(format.w * scale),
    height: Math.round(format.h * scale),
    filename: exportFileName(doc, format.name, scale),
  };
}

export function downloadBlob(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.rel = 'noopener';
  link.style.display = 'none';
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 4000);
}

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}
