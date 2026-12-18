import { Crop, LoaderCircle, RotateCcw, X } from 'lucide-react';
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import type { CSSProperties, PointerEvent as ReactPointerEvent } from 'react';
import type { ImageCrop, ImageElement } from '../types';
import { loadAssetImageById } from '../lib/assets';
import { clamp } from '../lib/color';

type DragMode = 'move' | 'n' | 's' | 'e' | 'w' | 'ne' | 'nw' | 'se' | 'sw';

interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

interface DragState {
  mode: DragMode;
  startClientX: number;
  startClientY: number;
  startRect: Rect;
}

interface AspectPreset {
  id: string;
  label: string;
  value: number | null;
}

const MIN_FRACTION = 0.08;

const ASPECTS: AspectPreset[] = [
  { id: 'free', label: 'Free', value: null },
  { id: 'square', label: 'Square', value: 1 },
  { id: 'portrait', label: '4:5', value: 0.8 },
  { id: 'landscape', label: '16:9', value: 16 / 9 },
];

const HANDLE_DEFS: Array<{ mode: DragMode; left: string; top: string; cursor: string; label: string }> = [
  { mode: 'nw', left: '0%', top: '0%', cursor: 'nwse-resize', label: 'Crop from top left' },
  { mode: 'n', left: '50%', top: '0%', cursor: 'ns-resize', label: 'Crop from top' },
  { mode: 'ne', left: '100%', top: '0%', cursor: 'nesw-resize', label: 'Crop from top right' },
  { mode: 'e', left: '100%', top: '50%', cursor: 'ew-resize', label: 'Crop from right' },
  { mode: 'se', left: '100%', top: '100%', cursor: 'nwse-resize', label: 'Crop from bottom right' },
  { mode: 's', left: '50%', top: '100%', cursor: 'ns-resize', label: 'Crop from bottom' },
  { mode: 'sw', left: '0%', top: '100%', cursor: 'nesw-resize', label: 'Crop from bottom left' },
  { mode: 'w', left: '0%', top: '50%', cursor: 'ew-resize', label: 'Crop from left' },
];

function clampCrop(crop: ImageCrop): ImageCrop {
  const w = clamp(crop.w, 0.05, 1);
  const h = clamp(crop.h, 0.05, 1);
  return {
    x: clamp(crop.x, 0, 1 - w),
    y: clamp(crop.y, 0, 1 - h),
    w,
    h,
  };
}

function toPx(crop: ImageCrop, W: number, H: number): Rect {
  return { x: crop.x * W, y: crop.y * H, w: crop.w * W, h: crop.h * H };
}

function toCrop(rect: Rect, W: number, H: number): ImageCrop {
  return clampCrop({ x: rect.x / W, y: rect.y / H, w: rect.w / W, h: rect.h / H });
}

function moveRect(start: Rect, dx: number, dy: number, W: number, H: number): Rect {
  return {
    x: clamp(start.x + dx, 0, W - start.w),
    y: clamp(start.y + dy, 0, H - start.h),
    w: start.w,
    h: start.h,
  };
}

function resizeRect(start: Rect, mode: DragMode, dx: number, dy: number, W: number, H: number, aspect: number | null): Rect {
  const minDim = Math.min(W, H) * MIN_FRACTION;

  if (!aspect) {
    let left = start.x;
    let top = start.y;
    let right = start.x + start.w;
    let bottom = start.y + start.h;
    if (mode.includes('w')) left = clamp(start.x + dx, 0, right - minDim);
    if (mode.includes('e')) right = clamp(start.x + start.w + dx, left + minDim, W);
    if (mode.includes('n')) top = clamp(start.y + dy, 0, bottom - minDim);
    if (mode.includes('s')) bottom = clamp(start.y + start.h + dy, top + minDim, H);
    return { x: left, y: top, w: right - left, h: bottom - top };
  }

  const isCorner = mode.length === 2;
  if (isCorner) {
    const right = start.x + start.w;
    const bottom = start.y + start.h;
    let anchorX = start.x;
    let anchorY = start.y;
    let dirX = 1;
    let dirY = 1;
    let cornerX = right;
    let cornerY = bottom;
    if (mode === 'sw') {
      anchorX = right;
      anchorY = start.y;
      dirX = -1;
      cornerX = start.x;
    } else if (mode === 'ne') {
      anchorY = bottom;
      dirY = -1;
      cornerY = start.y;
    } else if (mode === 'nw') {
      anchorX = right;
      anchorY = bottom;
      dirX = -1;
      dirY = -1;
      cornerX = start.x;
      cornerY = start.y;
    }

    const tx = cornerX + dx - anchorX;
    const ty = cornerY + dy - anchorY;
    const desiredW = Math.max(tx * dirX, ty * dirY * aspect);
    const maxWX = dirX > 0 ? W - anchorX : anchorX;
    const maxWY = (dirY > 0 ? H - anchorY : anchorY) * aspect;
    const maxW = Math.max(1, Math.min(maxWX, maxWY));
    const minW = Math.max(minDim, minDim * aspect);
    const width = clamp(desiredW, Math.min(minW, maxW), maxW);
    const height = width / aspect;
    return {
      x: dirX > 0 ? anchorX : anchorX - width,
      y: dirY > 0 ? anchorY : anchorY - height,
      w: width,
      h: height,
    };
  }

  if (mode === 'e' || mode === 'w') {
    const centerY = start.y + start.h / 2;
    const anchorX = mode === 'e' ? start.x : start.x + start.w;
    const rawW = mode === 'e' ? start.x + start.w + dx - anchorX : anchorX - (start.x + dx);
    const maxWX = mode === 'e' ? W - anchorX : anchorX;
    const maxWY = 2 * Math.min(centerY, H - centerY) * aspect;
    const maxW = Math.max(1, Math.min(maxWX, maxWY));
    const minW = Math.max(minDim, minDim * aspect);
    const width = clamp(rawW, Math.min(minW, maxW), maxW);
    const height = width / aspect;
    return {
      x: mode === 'e' ? anchorX : anchorX - width,
      y: clamp(centerY - height / 2, 0, H - height),
      w: width,
      h: height,
    };
  }

  // 'n' or 's'
  const centerX = start.x + start.w / 2;
  const anchorY = mode === 's' ? start.y : start.y + start.h;
  const rawH = mode === 's' ? start.y + start.h + dy - anchorY : anchorY - (start.y + dy);
  const maxHX = (2 * Math.min(centerX, W - centerX)) / aspect;
  const maxHY = mode === 's' ? H - anchorY : anchorY;
  const maxH = Math.max(1, Math.min(maxHX, maxHY));
  const minH = Math.max(minDim, minDim / aspect);
  const height = clamp(rawH, Math.min(minH, maxH), maxH);
  const width = height * aspect;
  return {
    x: clamp(centerX - width / 2, 0, W - width),
    y: mode === 's' ? anchorY : anchorY - height,
    w: width,
    h: height,
  };
}

function fitAspect(rect: Rect, aspect: number, W: number, H: number): Rect {
  let w = rect.w;
  let h = rect.h;
  if (w / h > aspect) w = h * aspect;
  else h = w / aspect;
  return {
    x: clamp(rect.x + (rect.w - w) / 2, 0, W - w),
    y: clamp(rect.y + (rect.h - h) / 2, 0, H - h),
    w,
    h,
  };
}

function detectAspect(rect: Rect): number | null {
  const ratio = rect.w / rect.h;
  for (const preset of ASPECTS) {
    if (preset.value !== null && Math.abs(ratio - preset.value) < 0.015) return preset.value;
  }
  return null;
}

interface CropDialogProps {
  element: ImageElement;
  onApply: (crop: ImageCrop) => void;
  onClose: () => void;
}

export function CropDialog({ element, onApply, onClose }: CropDialogProps) {
  const [image, setImage] = useState<HTMLImageElement | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [crop, setCrop] = useState<ImageCrop>(() => clampCrop(element.crop));
  const [aspect, setAspect] = useState<number | null>(null);
  const [drag, setDrag] = useState<DragState | null>(null);
  const [viewport, setViewport] = useState({ w: 0, h: 0 });
  const dialogRef = useRef<HTMLDivElement>(null);
  const viewportRef = useRef<HTMLDivElement>(null);
  const prevFocus = useRef<HTMLElement | null>(null);
  const initializedAspect = useRef(false);

  const imgW = image ? image.naturalWidth || image.width : 1;
  const imgH = image ? image.naturalHeight || image.height : 1;

  useEffect(() => {
    let cancelled = false;
    loadAssetImageById(element.assetId)
      .then((img) => {
        if (!cancelled) setImage(img);
      })
      .catch(() => {
        if (!cancelled) setLoadError('This image could not be loaded from the asset library.');
      });
    return () => {
      cancelled = true;
    };
  }, [element.assetId]);

  // Focus management + Tab trap, mirroring the export dialog.
  useEffect(() => {
    prevFocus.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const dialog = dialogRef.current;
    dialog?.focus({ preventScroll: true });
    const trapFocus = (event: KeyboardEvent) => {
      if (event.key !== 'Tab' || !dialog) return;
      const focusable = Array.from(
        dialog.querySelectorAll<HTMLElement>('button:not([disabled]), [href], input:not([disabled]), [tabindex]:not([tabindex="-1"])'),
      ).filter((node) => node.offsetParent !== null);
      if (!focusable.length) return;
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      const active = document.activeElement;
      if (event.shiftKey) {
        if (active === first || !dialog.contains(active)) {
          event.preventDefault();
          last.focus();
        }
      } else if (active === last || !dialog.contains(active)) {
        event.preventDefault();
        first.focus();
      }
    };
    document.addEventListener('keydown', trapFocus);
    return () => {
      document.removeEventListener('keydown', trapFocus);
      const previous = prevFocus.current;
      if (previous && document.contains(previous)) previous.focus({ preventScroll: true });
    };
  }, []);

  useLayoutEffect(() => {
    const node = viewportRef.current;
    if (!node) return;
    const measure = () => {
      const rect = node.getBoundingClientRect();
      setViewport((prev) =>
        Math.abs(prev.w - rect.width) < 0.5 && Math.abs(prev.h - rect.height) < 0.5 ? prev : { w: rect.width, h: rect.height },
      );
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(node);
    return () => observer.disconnect();
  }, []);

  // Once we know the image and crop, highlight a matching aspect preset.
  useEffect(() => {
    if (!image || initializedAspect.current) return;
    initializedAspect.current = true;
    setAspect(detectAspect(toPx(crop, imgW, imgH)));
  }, [image, crop, imgW, imgH]);

  const scale = useMemo(() => {
    if (!image || viewport.w <= 0 || viewport.h <= 0) return 0;
    return Math.min(viewport.w / imgW, viewport.h / imgH, 3);
  }, [image, viewport.w, viewport.h, imgW, imgH]);

  // Drag listeners live on window so the pointer can leave the crop box while resizing.
  useEffect(() => {
    if (!drag || !image || scale <= 0) return;
    const onMove = (event: PointerEvent) => {
      const dx = (event.clientX - drag.startClientX) / scale;
      const dy = (event.clientY - drag.startClientY) / scale;
      const next =
        drag.mode === 'move'
          ? moveRect(drag.startRect, dx, dy, imgW, imgH)
          : resizeRect(drag.startRect, drag.mode, dx, dy, imgW, imgH, aspect);
      setCrop(toCrop(next, imgW, imgH));
    };
    const onUp = () => setDrag(null);
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointercancel', onUp);
    return () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('pointercancel', onUp);
    };
  }, [drag, image, scale, aspect, imgW, imgH]);

  const startDrag = (mode: DragMode) => (event: ReactPointerEvent<HTMLElement>) => {
    if (!image || scale <= 0) return;
    event.preventDefault();
    event.stopPropagation();
    setDrag({
      mode,
      startClientX: event.clientX,
      startClientY: event.clientY,
      startRect: toPx(crop, imgW, imgH),
    });
  };

  const chooseAspect = (preset: AspectPreset) => {
    setAspect(preset.value);
    if (preset.value !== null && image) {
      const fitted = fitAspect(toPx(crop, imgW, imgH), preset.value, imgW, imgH);
      setCrop(toCrop(fitted, imgW, imgH));
    }
  };

  const handleReset = () => {
    setAspect(null);
    setCrop({ x: 0, y: 0, w: 1, h: 1 });
  };

  const px = toPx(crop, imgW, imgH);
  const dispW = imgW * scale;
  const dispH = imgH * scale;
  const outW = Math.max(1, Math.round(crop.w * imgW));
  const outH = Math.max(1, Math.round(crop.h * imgH));

  const handleBackdrop = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (event.target === event.currentTarget && !drag) onClose();
  };

  return (
    <div className="modal-backdrop" onPointerDown={handleBackdrop}>
      <div
        ref={dialogRef}
        className="modal crop-modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="crop-title"
        tabIndex={-1}
      >
        <header className="modal-head">
          <div>
            <h2 id="crop-title">
              <Crop size={16} aria-hidden="true" /> Crop image
            </h2>
            <p className="crop-file-name" title={element.name}>
              {element.name}
            </p>
          </div>
          <button
            type="button"
            className="icon-btn"
            onClick={onClose}
            aria-label="Close crop dialog"
            title="Close (Esc)"
          >
            <X size={17} />
          </button>
        </header>

        <div className="crop-toolbar">
          <div className="crop-presets" role="group" aria-label="Crop aspect ratio">
            {ASPECTS.map((preset) => {
              const active = aspect === preset.value;
              return (
                <button
                  key={preset.id}
                  type="button"
                  className={`crop-preset ${active ? 'is-active' : ''}`}
                  aria-pressed={active}
                  onClick={() => chooseAspect(preset)}
                >
                  {preset.label}
                </button>
              );
            })}
          </div>
          <span className="crop-readout mono">
            {outW} × {outH} px
          </span>
        </div>

        <div className="crop-viewport">
          <div className="crop-pad" ref={viewportRef}>
            {loadError ? (
              <p className="crop-error" role="alert">
                {loadError}
              </p>
            ) : image && scale > 0 ? (
              <div className="crop-stage" style={{ width: dispW, height: dispH }}>
                <div className="crop-clip">
                  <img className="crop-image" src={image.src} alt="" draggable={false} />
                  <span
                    className="crop-shade"
                    style={{
                      left: px.x * scale,
                      top: px.y * scale,
                      width: px.w * scale,
                      height: px.h * scale,
                    }}
                    aria-hidden="true"
                  />
                </div>
                <div
                  className={`crop-box ${drag ? 'is-dragging' : ''}`}
                  style={{
                    left: px.x * scale,
                    top: px.y * scale,
                    width: px.w * scale,
                    height: px.h * scale,
                  }}
                  onPointerDown={startDrag('move')}
                  role="presentation"
                >
                  <span className="crop-grid crop-grid-v1" />
                  <span className="crop-grid crop-grid-v2" />
                  <span className="crop-grid crop-grid-h1" />
                  <span className="crop-grid crop-grid-h2" />
                  {HANDLE_DEFS.map((handle) => (
                    <span
                      key={handle.mode}
                      className={`crop-handle crop-handle-${handle.mode}`}
                      style={{ left: handle.left, top: handle.top, cursor: handle.cursor } as CSSProperties}
                      onPointerDown={startDrag(handle.mode)}
                      title={handle.label}
                      aria-hidden="true"
                    />
                  ))}
                </div>
              </div>
            ) : (
              <div className="crop-loading">
                <LoaderCircle size={20} className="spin" aria-hidden="true" />
                <span>Loading image…</span>
              </div>
            )}
          </div>
        </div>

        <p className="crop-hint">
          Drag the frame to reposition the crop, or pull any handle to resize. At 100% rounding the image becomes a true circle, centered on the current crop.
        </p>

        <footer className="modal-foot crop-foot">
          <button type="button" className="btn btn-secondary crop-reset" onClick={handleReset} disabled={!image}>
            <RotateCcw size={13} aria-hidden="true" />
            Reset
          </button>
          <button type="button" className="btn btn-secondary" onClick={onClose}>
            Cancel
          </button>
          <button
            type="button"
            className="btn btn-primary"
            onClick={() => onApply(clampCrop(crop))}
            disabled={!image || !!loadError}
          >
            Apply crop
          </button>
        </footer>
      </div>
    </div>
  );
}
