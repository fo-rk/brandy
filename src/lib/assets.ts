import type { AssetInfo, Doc, ImageElement } from '../types';

export const MAX_ASSET_BYTES = 8 * 1024 * 1024;
export const ASSET_ACCEPT = 'image/png,image/jpeg,image/webp,image/gif,image/avif,image/svg+xml';
export const ASSET_DRAG_MIME = 'application/x-brandy-asset';
export const ASSET_MIME = new Set(['image/png', 'image/jpeg', 'image/webp', 'image/gif', 'image/avif', 'image/svg+xml']);

const EXT_TYPES: Record<string, string> = {
  png: 'image/png',
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  webp: 'image/webp',
  gif: 'image/gif',
  avif: 'image/avif',
  svg: 'image/svg+xml',
};

const imageCache = new Map<string, HTMLImageElement>();
const imagePromises = new Map<string, Promise<HTMLImageElement>>();

export function assetUrl(assetId: string): string {
  return `/api/assets/${encodeURIComponent(assetId)}`;
}

export function isSupportedAssetFile(file: File): boolean {
  const type = (file.type || '').toLowerCase();
  if (ASSET_MIME.has(type)) return true;
  const ext = file.name.includes('.') ? file.name.slice(file.name.lastIndexOf('.') + 1).toLowerCase() : '';
  return !!EXT_TYPES[ext];
}

function decodeImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.decoding = 'async';
    let settled = false;
    const finish = (ok: boolean) => {
      if (settled) return;
      settled = true;
      if (ok && img.naturalWidth > 0 && img.naturalHeight > 0) resolve(img);
      else reject(new Error('The image could not be decoded.'));
    };
    img.onload = () => finish(true);
    img.onerror = () => finish(false);
    img.src = src;
    if (typeof img.decode === 'function') {
      img.decode().then(
        () => finish(true),
        () => {
          if (img.complete) finish(img.naturalWidth > 0);
        },
      );
    }
    if (img.complete) finish(img.naturalWidth > 0);
  });
}

/** Load and cache an R2-hosted image for canvas drawing. */
export function loadAssetImage(asset: Pick<AssetInfo, 'id' | 'url'>): Promise<HTMLImageElement> {
  const cached = imageCache.get(asset.id);
  if (cached) return Promise.resolve(cached);
  const pending = imagePromises.get(asset.id);
  if (pending) return pending;

  const promise = decodeImage(asset.url)
    .then((img) => {
      imageCache.set(asset.id, img);
      imagePromises.delete(asset.id);
      return img;
    })
    .catch((error: unknown) => {
      imagePromises.delete(asset.id);
      throw error;
    });
  imagePromises.set(asset.id, promise);
  return promise;
}

export function loadAssetImageById(assetId: string): Promise<HTMLImageElement> {
  return loadAssetImage({ id: assetId, url: assetUrl(assetId) });
}

export function getCachedImage(assetId: string): HTMLImageElement | null {
  return imageCache.get(assetId) ?? null;
}

export function clearCachedImage(assetId: string): void {
  imageCache.delete(assetId);
  imagePromises.delete(assetId);
}

/** Best-effort preload for canvas preview. Export handles failures strictly. */
export async function preloadDocImages(doc: Doc): Promise<number> {
  const ids = Array.from(
    new Set(doc.elements.filter((el): el is ImageElement => el.kind === 'image').map((el) => el.assetId)),
  );
  if (!ids.length) return 0;
  const settled = await Promise.allSettled(ids.map((id) => loadAssetImageById(id)));
  return settled.filter((r) => r.status === 'fulfilled').length;
}

async function readError(res: Response, fallback: string): Promise<string> {
  try {
    const data = (await res.json()) as { error?: string };
    return data.error || fallback;
  } catch {
    return fallback;
  }
}

export async function listAssets(): Promise<AssetInfo[]> {
  let res: Response;
  try {
    res = await fetch('/api/assets', { headers: { accept: 'application/json' } });
  } catch {
    throw new Error('Could not reach the asset service. Check your connection and try again.');
  }
  if (!res.ok) throw new Error(await readError(res, 'Could not load the asset library.'));
  const data = (await res.json()) as { assets?: AssetInfo[] };
  return Array.isArray(data.assets) ? data.assets : [];
}

function readFileDimensions(file: File): Promise<{ width: number; height: number }> {
  const url = URL.createObjectURL(file);
  return decodeImage(url)
    .then((img) => ({
      width: img.naturalWidth || 1,
      height: img.naturalHeight || 1,
    }))
    .catch(() => {
      throw new Error(`${file.name} could not be read as an image.`);
    })
    .finally(() => URL.revokeObjectURL(url));
}

export async function uploadAssetFile(file: File): Promise<AssetInfo> {
  if (!isSupportedAssetFile(file)) {
    throw new Error(`${file.name} is not a supported image. Use PNG, JPG, WebP, GIF, AVIF or SVG.`);
  }
  if (file.size === 0) throw new Error(`${file.name} is empty.`);
  if (file.size > MAX_ASSET_BYTES) throw new Error(`${file.name} is larger than 8 MB.`);

  // Read dimensions before uploading so the library and canvas know the aspect ratio.
  const dims = await readFileDimensions(file);
  const form = new FormData();
  form.append('file', file, file.name);
  form.append('width', String(dims.width));
  form.append('height', String(dims.height));

  let res: Response;
  try {
    res = await fetch('/api/assets', { method: 'POST', body: form });
  } catch {
    throw new Error('Could not reach the asset service. Check your connection and try again.');
  }
  if (!res.ok) throw new Error(await readError(res, `Could not upload ${file.name}.`));

  const raw = (await res.json()) as AssetInfo;
  const asset: AssetInfo = {
    ...raw,
    url: raw.url || assetUrl(raw.id),
    width: raw.width || dims.width,
    height: raw.height || dims.height,
  };

  // Warm the canvas cache immediately; a decode failure leaves the asset safely in R2.
  try {
    await loadAssetImage(asset);
  } catch {
    /* preview will show a placeholder */
  }
  return asset;
}

export async function deleteAssetById(assetId: string): Promise<void> {
  let res: Response;
  try {
    res = await fetch(assetUrl(assetId), { method: 'DELETE' });
  } catch {
    throw new Error('Could not reach the asset service. Check your connection and try again.');
  }
  if (!res.ok && res.status !== 404) throw new Error(await readError(res, 'Could not delete the asset.'));
  clearCachedImage(assetId);
}
