import { ImagePlus, LayoutGrid, Magnet, Maximize2, Minus, Plus } from 'lucide-react';
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import type { DragEvent as ReactDragEvent, MouseEvent as ReactMouseEvent, PointerEvent as ReactPointerEvent } from 'react';
import type { DesignElement, Doc, FormatDef, GridPoint, PaletteDef, StudioConfig } from '../types';
import { ASSET_DRAG_MIME } from '../lib/assets';
import { clamp } from '../lib/color';
import { computeLayout, hitTest } from '../lib/layout';
import type { ImageLayout } from '../lib/layout';
import { IMAGE_MAX_WIDTH, IMAGE_MIN_WIDTH } from '../lib/model';
import { renderPreview } from '../lib/render';

interface WorkspaceProps {
  doc: Doc;
  studio: StudioConfig;
  format: FormatDef;
  palette: PaletteDef;
  baseColor: string;
  selectedId: string | null;
  fontTick: number;
  imageTick: number;
  onSelect: (id: string | null) => void;
  onTransient: (updater: (doc: Doc) => Doc) => void;
  onCommit: (before: Doc) => void;
  onToggleGrid: (value: boolean) => void;
  onToggleSnap: (value: boolean) => void;
  onOpenCrop: (elementId: string) => void;
  onDropAsset: (assetId: string, point: GridPoint | null) => void;
  onDropFiles: (files: File[], point: GridPoint | null) => void;
}

interface MoveDragState {
  pointerId: number;
  id: string;
  startX: number;
  startY: number;
  elemX: number;
  elemY: number;
  lastX: number;
  lastY: number;
  before: Doc;
  moved: boolean;
  isImage: boolean;
}

interface ResizeDragState {
  pointerId: number;
  id: string;
  before: Doc;
  moved: boolean;
  startX: number;
  startY: number;
  isCircle: boolean;
  center: { x: number; y: number };
  width: number;
  height: number;
  rotation: number;
  sx: number;
  sy: number;
  oppWorld: { x: number; y: number };
  diagWorld: { x: number; y: number };
  unit: number;
  colW: number;
  rowH: number;
  lastWidth: number;
  lastX: number;
  lastY: number;
}

/** Padding (CSS px) kept around the artboard so selection handles are never clipped by the canvas. */
const ART_PAD = 32;
/** Pointer hit radius (CSS px) for image corner handles. */
const HANDLE_HIT = 12;

const ASSET_MIME = ASSET_DRAG_MIME;

function hasType(dataTransfer: DataTransfer | null, type: string): boolean {
  if (!dataTransfer) return false;
  return Array.from(dataTransfer.types || []).includes(type);
}

const ZOOM_MIN = 0.5;
const ZOOM_MAX = 2;
const ZOOM_STEP = 1.2;

/** Corner handles for an image layer in design pixels, matching the renderer's placement. */
function imageHandlePoints(item: ImageLayout): Array<{ x: number; y: number; sx: number; sy: number }> {
  const rad = (item.rotation * Math.PI) / 180;
  const cos = Math.cos(rad);
  const sin = Math.sin(rad);
  const circlePoints: Array<[number, number, number, number]> = [
    [0, -1, 0, -1],
    [1, 0, 1, 0],
    [0, 1, 0, 1],
    [-1, 0, -1, 0],
  ];
  const rectPoints: Array<[number, number, number, number]> = [
    [-1, -1, -1, -1],
    [1, -1, 1, -1],
    [-1, 1, -1, 1],
    [1, 1, 1, 1],
  ];
  const radius = Math.min(item.width, item.height) / 2;
  return (item.isCircle ? circlePoints : rectPoints).map(([dirX, dirY, sx, sy]) => {
    const ox = item.isCircle ? dirX * radius : sx * (item.width / 2);
    const oy = item.isCircle ? dirY * radius : sy * (item.height / 2);
    return {
      x: item.center.x + ox * cos - oy * sin,
      y: item.center.y + ox * sin + oy * cos,
      sx,
      sy,
    };
  });
}

function findImageHandle(item: ImageLayout, px: number, py: number, tolerance: number): number {
  let best = -1;
  let bestDist = tolerance;
  imageHandlePoints(item).forEach((point, index) => {
    const dist = Math.hypot(px - point.x, py - point.y);
    if (dist <= bestDist) {
      bestDist = dist;
      best = index;
    }
  });
  return best;
}

function resizeCursorFor(px: number, py: number, center: { x: number; y: number }): string {
  const angle = (((Math.atan2(py - center.y, px - center.x) * 180) / Math.PI) + 180) % 180;
  if (angle < 22.5 || angle >= 157.5) return 'ew-resize';
  if (angle >= 67.5 && angle < 112.5) return 'ns-resize';
  return angle < 90 ? 'nwse-resize' : 'nesw-resize';
}

const round3 = (value: number) => Math.round(value * 1000) / 1000;
const round2 = (value: number) => Math.round(value * 100) / 100;

function resizedImageGeometry(resize: ResizeDragState, px: number, py: number) {
  const { unit, colW, rowH } = resize;
  const minW = IMAGE_MIN_WIDTH * unit;
  const maxW = IMAGE_MAX_WIDTH * unit;

  if (resize.isCircle) {
    // Circles keep their center and scale symmetrically from any cardinal handle.
    const w = clamp(Math.hypot(px - resize.center.x, py - resize.center.y) * 2, minW, maxW);
    return {
      width: clamp(round3(w / unit), IMAGE_MIN_WIDTH, IMAGE_MAX_WIDTH),
      x: round2(resize.center.x / colW),
      y: round2(resize.center.y / rowH),
    };
  }

  // Rectangular images lock their aspect ratio and stay anchored at the opposite corner.
  const dx = px - resize.oppWorld.x;
  const dy = py - resize.oppWorld.y;
  const denom = resize.diagWorld.x ** 2 + resize.diagWorld.y ** 2;
  const scale = denom > 0 ? (dx * resize.diagWorld.x + dy * resize.diagWorld.y) / denom : 1;
  const newW = clamp(resize.width * scale, minW, maxW);
  const width = clamp(round3(newW / unit), IMAGE_MIN_WIDTH, IMAGE_MAX_WIDTH);
  const actualW = width * unit;
  const actualH = actualW * (resize.height / resize.width);
  const rad = (resize.rotation * Math.PI) / 180;
  const cos = Math.cos(rad);
  const sin = Math.sin(rad);
  const ox = (resize.sx * actualW) / 2;
  const oy = (resize.sy * actualH) / 2;
  const cx = resize.oppWorld.x + ox * cos - oy * sin;
  const cy = resize.oppWorld.y + ox * sin + oy * cos;
  return { width, x: round2(cx / colW), y: round2(cy / rowH) };
}

export function Workspace({
  doc,
  studio,
  format,
  palette,
  baseColor,
  selectedId,
  fontTick,
  imageTick,
  onSelect,
  onTransient,
  onCommit,
  onToggleGrid,
  onToggleSnap,
  onOpenCrop,
  onDropAsset,
  onDropFiles,
}: WorkspaceProps) {
  const stageRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const dragRef = useRef<MoveDragState | null>(null);
  const resizeRef = useRef<ResizeDragState | null>(null);
  const [stageSize, setStageSize] = useState({ w: 0, h: 0 });
  const [zoom, setZoom] = useState(1);
  const [guides, setGuides] = useState<{ x: number; y: number } | null>(null);
  const [fileDragOver, setFileDragOver] = useState(false);
  const [assetDragOver, setAssetDragOver] = useState(false);
  const assetDragDepth = useRef(0);
  const dropFilesRef = useRef(onDropFiles);
  dropFilesRef.current = onDropFiles;
  const dropAssetRef = useRef(onDropAsset);
  dropAssetRef.current = onDropAsset;

  // Recompute metrics when the document or studio settings change, or Fontsource faces finish loading.
  const layout = useMemo(() => computeLayout(doc, studio), [doc, studio, fontTick]);
  const layoutRef = useRef(layout);
  layoutRef.current = layout;
  const docRef = useRef(doc);
  docRef.current = doc;
  const selectedRef = useRef(selectedId);
  selectedRef.current = selectedId;

  const prevFormat = useRef(doc.formatId);
  useEffect(() => {
    if (prevFormat.current !== doc.formatId) {
      prevFormat.current = doc.formatId;
      setZoom(1);
    }
  }, [doc.formatId]);

  useLayoutEffect(() => {
    const node = stageRef.current;
    if (!node) return;
    const measure = () => {
      const rect = node.getBoundingClientRect();
      setStageSize((prev) =>
        Math.abs(prev.w - rect.width) < 0.5 && Math.abs(prev.h - rect.height) < 0.5
          ? prev
          : { w: rect.width, h: rect.height },
      );
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(node);
    return () => observer.disconnect();
  }, []);

  const compact = stageSize.w > 0 && stageSize.w < 620;
  const basePadX = compact ? ART_PAD : 36;
  const basePadTop = compact ? 44 : 48;
  const basePadBottom = 82;
  const availW = Math.max(60, stageSize.w - basePadX * 2);
  const availH = Math.max(60, stageSize.h - basePadTop - basePadBottom);
  const fitScale = stageSize.w > 0 ? Math.min(availW / format.w, availH / format.h) : 0.4;
  const cssW = format.w * fitScale * zoom;
  const cssH = format.h * fitScale * zoom;
  const zoomPct = Math.round((cssW / format.w) * 100);

  /**
   * How far the selected layer (its outline, tag and handles) reaches past each
   * artboard edge, in CSS pixels. The canvas and stage padding grow on that side
   * so handles are never masked by the artboard, while the artboard itself stays put.
   */
  const chrome = useMemo(() => {
    const none = { left: ART_PAD, right: ART_PAD, top: ART_PAD, bottom: ART_PAD, canvasPad: ART_PAD };
    if (!selectedId) return none;
    const item = layout.byId[selectedId];
    if (!item) return none;
    const s = cssW / layout.W;
    let minX: number;
    let maxX: number;
    let minY: number;
    let maxY: number;
    if (item.kind === 'image') {
      const points = imageHandlePoints(item);
      const xs = points.map((point) => point.x * s);
      const ys = points.map((point) => point.y * s);
      minX = Math.min(...xs);
      maxX = Math.max(...xs);
      minY = Math.min(...ys) - 30;
      maxY = Math.max(...ys);
    } else {
      const box = item.box;
      minX = box.x * s;
      maxX = (box.x + box.w) * s;
      minY = box.y * s - 30;
      maxY = (box.y + box.h) * s;
    }
    const limit = 2400;
    const left = Math.min(limit, Math.max(ART_PAD, Math.ceil(-minX + 14)));
    const right = Math.min(limit, Math.max(ART_PAD, Math.ceil(maxX - cssW + 14)));
    const top = Math.min(limit, Math.max(ART_PAD, Math.ceil(-minY + 14)));
    const bottom = Math.min(limit, Math.max(ART_PAD, Math.ceil(maxY - cssH + 14)));
    return { left, right, top, bottom, canvasPad: Math.max(left, right, top, bottom) };
  }, [selectedId, layout, cssW, cssH]);

  // Margins the artboard would have when nothing overflows (matches the previous flex centering).
  const fitsX = stageSize.w >= cssW + basePadX * 2;
  const fitsY = stageSize.h >= cssH + basePadTop + basePadBottom;
  const baseLeft = fitsX ? (stageSize.w - cssW) / 2 : basePadX;
  const baseRight = baseLeft;
  const baseTop = fitsY ? (stageSize.h - cssH + basePadTop - basePadBottom) / 2 : basePadTop;
  const baseBottom = fitsY ? (stageSize.h - cssH - basePadTop + basePadBottom) / 2 : basePadBottom;
  const padLeft = Math.max(baseLeft, chrome.left);
  const padRight = Math.max(baseRight, chrome.right);
  const padTop = Math.max(baseTop, chrome.top);
  const padBottom = Math.max(baseBottom, chrome.bottom);
  const innerW = padLeft + cssW + padRight;
  const innerH = padTop + cssH + padBottom;
  const canvasPad = chrome.canvasPad;

  const viewRef = useRef({ cssW, cssH, pad: canvasPad });
  viewRef.current = { cssW, cssH, pad: canvasPad };

  useLayoutEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || stageSize.w === 0) return;
    renderPreview(canvas, doc, layout, {
      cssWidth: cssW,
      cssHeight: cssH,
      selectedId,
      guides,
      palette,
      baseColor,
      padding: canvasPad,
    });
  }, [doc, layout, cssW, cssH, selectedId, guides, palette, baseColor, fontTick, imageTick, stageSize.w, canvasPad]);

  const cols = studio.grid.cols;
  const rows = studio.grid.rows;

  /** Convert a screen point to design pixels, accounting for the canvas margin around the artboard. */
  const pointToDesign = useCallback((clientX: number, clientY: number) => {
    const canvas = canvasRef.current;
    if (!canvas) return { px: 0, py: 0 };
    const rect = canvas.getBoundingClientRect();
    const view = viewRef.current;
    return {
      px: ((clientX - rect.left - view.pad) / view.cssW) * format.w,
      py: ((clientY - rect.top - view.pad) / view.cssH) * format.h,
    };
  }, [format.w, format.h]);

  /** Convert a screen point to grid units if it is inside the artboard. */
  const pointFromClient = useCallback((clientX: number, clientY: number): GridPoint | null => {
    const canvas = canvasRef.current;
    if (!canvas) return null;
    const rect = canvas.getBoundingClientRect();
    const view = viewRef.current;
    if (rect.width === 0 || rect.height === 0) return null;
    const xCss = clientX - rect.left - view.pad;
    const yCss = clientY - rect.top - view.pad;
    if (xCss < 0 || xCss > view.cssW || yCss < 0 || yCss > view.cssH) return null;
    return {
      x: (xCss / view.cssW) * cols,
      y: (yCss / view.cssH) * rows,
    };
  }, [cols, rows]);

  // Operating-system file drops anywhere on the page are uploaded to R2 and placed on the canvas.
  useEffect(() => {
    let depth = 0;
    const hasFiles = (event: DragEvent) => hasType(event.dataTransfer, 'Files');
    const modalOpen = () => !!document.querySelector('.modal');
    const onEnter = (event: DragEvent) => {
      if (!hasFiles(event) || modalOpen()) return;
      event.preventDefault();
      depth += 1;
      setFileDragOver(true);
    };
    const onOver = (event: DragEvent) => {
      if (!hasFiles(event)) return;
      event.preventDefault();
      if (!modalOpen() && event.dataTransfer) event.dataTransfer.dropEffect = 'copy';
    };
    const onLeave = (event: DragEvent) => {
      if (!hasFiles(event)) return;
      depth = Math.max(0, depth - 1);
      if (depth === 0) setFileDragOver(false);
    };
    const onDrop = (event: DragEvent) => {
      if (!hasFiles(event)) return;
      event.preventDefault();
      depth = 0;
      setFileDragOver(false);
      // Never upload behind an open dialog (export/crop).
      if (modalOpen()) return;
      const files = event.dataTransfer ? Array.from(event.dataTransfer.files) : [];
      if (files.length) dropFilesRef.current(files, pointFromClient(event.clientX, event.clientY));
    };

    window.addEventListener('dragenter', onEnter);
    window.addEventListener('dragover', onOver);
    window.addEventListener('dragleave', onLeave);
    window.addEventListener('drop', onDrop);
    return () => {
      window.removeEventListener('dragenter', onEnter);
      window.removeEventListener('dragover', onOver);
      window.removeEventListener('dragleave', onLeave);
      window.removeEventListener('drop', onDrop);
    };
  }, [pointFromClient]);

  // Clear the library-drag overlay even when a drag is cancelled or dropped elsewhere.
  useEffect(() => {
    const clear = () => {
      assetDragDepth.current = 0;
      setAssetDragOver(false);
    };
    window.addEventListener('dragend', clear);
    return () => window.removeEventListener('dragend', clear);
  }, []);

  const onWorkspaceDragEnter = (event: ReactDragEvent<HTMLElement>) => {
    if (!hasType(event.dataTransfer, ASSET_MIME)) return;
    event.preventDefault();
    assetDragDepth.current += 1;
    setAssetDragOver(true);
  };

  const onWorkspaceDragOver = (event: ReactDragEvent<HTMLElement>) => {
    if (!hasType(event.dataTransfer, ASSET_MIME)) return;
    event.preventDefault();
    event.dataTransfer.dropEffect = 'copy';
    if (!assetDragOver) setAssetDragOver(true);
  };

  const onWorkspaceDragLeave = (event: ReactDragEvent<HTMLElement>) => {
    if (!hasType(event.dataTransfer, ASSET_MIME)) return;
    assetDragDepth.current = Math.max(0, assetDragDepth.current - 1);
    if (assetDragDepth.current === 0) setAssetDragOver(false);
  };

  const onWorkspaceDrop = (event: ReactDragEvent<HTMLElement>) => {
    if (!hasType(event.dataTransfer, ASSET_MIME)) return;
    event.preventDefault();
    assetDragDepth.current = 0;
    setAssetDragOver(false);
    const assetId = event.dataTransfer.getData(ASSET_MIME);
    if (assetId) dropAssetRef.current(assetId, pointFromClient(event.clientX, event.clientY));
  };

  const onDoubleClick = (event: ReactMouseEvent<HTMLCanvasElement>) => {
    const { px, py } = pointToDesign(event.clientX, event.clientY);
    const id = hitTest(layoutRef.current, px, py);
    if (!id) return;
    const el = docRef.current.elements.find((item) => item.id === id);
    if (el && el.kind === 'image') onOpenCrop(id);
  };

  const onPointerDown = (event: ReactPointerEvent<HTMLCanvasElement>) => {
    if (event.pointerType === 'mouse' && event.button !== 0) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const { px, py } = pointToDesign(event.clientX, event.clientY);
    const currentLayout = layoutRef.current;
    const s = viewRef.current.cssW / currentLayout.W;

    // A selected image's corner handles take priority over moving the layer (even outside the artboard).
    const activeId = selectedRef.current;
    const activeItem = activeId ? currentLayout.byId[activeId] : null;
    if (activeId && activeItem && activeItem.kind === 'image') {
      const corner = findImageHandle(activeItem, px, py, HANDLE_HIT / s);
      if (corner >= 0) {
        const point = imageHandlePoints(activeItem)[corner];
        const currentDoc = docRef.current;
        const rad = (activeItem.rotation * Math.PI) / 180;
        const cos = Math.cos(rad);
        const sin = Math.sin(rad);
        const oppLocalX = (-point.sx * activeItem.width) / 2;
        const oppLocalY = (-point.sy * activeItem.height) / 2;
        const diagLocalX = point.sx * activeItem.width;
        const diagLocalY = point.sy * activeItem.height;
        resizeRef.current = {
          pointerId: event.pointerId,
          id: activeId,
          before: currentDoc,
          moved: false,
          startX: event.clientX,
          startY: event.clientY,
          isCircle: activeItem.isCircle,
          center: { ...activeItem.center },
          width: activeItem.width,
          height: activeItem.height,
          rotation: activeItem.rotation,
          sx: point.sx,
          sy: point.sy,
          oppWorld: {
            x: activeItem.center.x + oppLocalX * cos - oppLocalY * sin,
            y: activeItem.center.y + oppLocalX * sin + oppLocalY * cos,
          },
          diagWorld: {
            x: diagLocalX * cos - diagLocalY * sin,
            y: diagLocalX * sin + diagLocalY * cos,
          },
          unit: currentLayout.unit,
          colW: currentLayout.W / currentLayout.cols,
          rowH: currentLayout.H / currentLayout.rows,
          lastWidth: activeItem.width / currentLayout.unit,
          lastX: activeItem.center.x / (currentLayout.W / currentLayout.cols),
          lastY: activeItem.center.y / (currentLayout.H / currentLayout.rows),
        };
        dragRef.current = null;
        canvas.style.cursor = resizeCursorFor(point.x, point.y, activeItem.center);
        try {
          canvas.setPointerCapture(event.pointerId);
        } catch {
          /* pointer capture is a nice-to-have */
        }
        event.preventDefault();
        return;
      }
    }

    const id = hitTest(currentLayout, px, py);
    canvas.focus({ preventScroll: true });

    if (!id) {
      onSelect(null);
      return;
    }

    onSelect(id);
    const currentDoc = docRef.current;
    const el = currentDoc.elements.find((item) => item.id === id);
    if (!el) return;

    dragRef.current = {
      pointerId: event.pointerId,
      id,
      startX: event.clientX,
      startY: event.clientY,
      elemX: el.x,
      elemY: el.y,
      lastX: el.x,
      lastY: el.y,
      before: currentDoc,
      moved: false,
      isImage: el.kind === 'image',
    };
    try {
      canvas.setPointerCapture(event.pointerId);
    } catch {
      /* pointer capture is a nice-to-have */
    }
    event.preventDefault();
  };

  const onPointerMove = (event: ReactPointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const resize = resizeRef.current;
    const drag = dragRef.current;

    if (!resize && !drag) {
      const { px, py } = pointToDesign(event.clientX, event.clientY);
      const currentLayout = layoutRef.current;
      const view = viewRef.current;
      const s = view.cssW / currentLayout.W;
      const activeId = selectedRef.current;
      const activeItem = activeId ? currentLayout.byId[activeId] : null;
      if (activeItem && activeItem.kind === 'image') {
        const corner = findImageHandle(activeItem, px, py, HANDLE_HIT / s);
        if (corner >= 0) {
          const point = imageHandlePoints(activeItem)[corner];
          canvas.style.cursor = resizeCursorFor(point.x, point.y, activeItem.center);
          return;
        }
      }
      canvas.style.cursor = hitTest(currentLayout, px, py) ? 'grab' : 'default';
      return;
    }

    if (resize && resize.pointerId === event.pointerId) {
      const deltaX = event.clientX - resize.startX;
      const deltaY = event.clientY - resize.startY;
      if (!resize.moved && Math.hypot(deltaX, deltaY) < 2) return;
      resize.moved = true;
      const { px, py } = pointToDesign(event.clientX, event.clientY);
      const next = resizedImageGeometry(resize, px, py);
      canvas.style.cursor = resizeCursorFor(px, py, {
        x: resize.center.x,
        y: resize.center.y,
      });
      if (next.width === resize.lastWidth && next.x === resize.lastX && next.y === resize.lastY) return;
      resize.lastWidth = next.width;
      resize.lastX = next.x;
      resize.lastY = next.y;
      const id = resize.id;
      onTransient((prev) => ({
        ...prev,
        elements: prev.elements.map((el) =>
          el.id === id && el.kind === 'image' ? ({ ...el, width: next.width, x: next.x, y: next.y } as DesignElement) : el,
        ),
      }));
      return;
    }

    if (!drag || drag.pointerId !== event.pointerId) return;

    const deltaX = event.clientX - drag.startX;
    const deltaY = event.clientY - drag.startY;
    if (!drag.moved && Math.hypot(deltaX, deltaY) < 3) return;
    if (!drag.moved) {
      drag.moved = true;
      canvas.style.cursor = 'grabbing';
    }

    const view = viewRef.current;
    const snapping = docRef.current.snapToGrid;
    let gx = drag.elemX + (deltaX / view.cssW) * cols;
    let gy = drag.elemY + (deltaY / view.cssH) * rows;

    if (snapping) {
      gx = clamp(Math.round(gx), 0, drag.isImage ? cols : cols - 1);
      gy = clamp(Math.round(gy), 0, drag.isImage ? rows : rows - 1);
    } else {
      gx = clamp(gx, 0, drag.isImage ? cols : cols - 0.25);
      gy = clamp(gy, 0, drag.isImage ? rows : rows - 0.25);
    }
    gx = Math.round(gx * 100) / 100;
    gy = Math.round(gy * 100) / 100;

    if (snapping) {
      setGuides((prev) => (prev && prev.x === gx && prev.y === gy ? prev : { x: gx, y: gy }));
    } else {
      setGuides((prev) => (prev === null ? prev : null));
    }

    if (gx === drag.lastX && gy === drag.lastY) return;
    drag.lastX = gx;
    drag.lastY = gy;

    const id = drag.id;
    onTransient((prev) => ({
      ...prev,
      elements: prev.elements.map((el) => (el.id === id ? ({ ...el, x: gx, y: gy } as DesignElement) : el)),
    }));
  };

  const finishDrag = (event: ReactPointerEvent<HTMLCanvasElement>) => {
    const resize = resizeRef.current;
    const drag = dragRef.current;
    const canvas = canvasRef.current;
    resizeRef.current = null;
    dragRef.current = null;
    setGuides(null);
    if (canvas) {
      canvas.style.cursor = 'grab';
      try {
        canvas.releasePointerCapture(event.pointerId);
      } catch {
        /* already released */
      }
    }
    if (resize && resize.moved) onCommit(resize.before);
    if (drag && drag.moved) onCommit(drag.before);
  };

  const onPointerCancel = (event: ReactPointerEvent<HTMLCanvasElement>) => {
    const resize = resizeRef.current;
    const drag = dragRef.current;
    if (resize && resize.moved) {
      const id = resize.id;
      const beforeEl = resize.before.elements.find((el) => el.id === id);
      if (beforeEl && beforeEl.kind === 'image') {
        onTransient((prev) => ({
          ...prev,
          elements: prev.elements.map((el) =>
            el.id === id && el.kind === 'image'
              ? ({ ...el, x: beforeEl.x, y: beforeEl.y, width: beforeEl.width } as DesignElement)
              : el,
          ),
        }));
      }
    }
    if (drag && drag.moved) {
      // Restore the pre-drag position cleanly.
      const id = drag.id;
      const beforeEl = drag.before.elements.find((el) => el.id === id);
      if (beforeEl) {
        onTransient((prev) => ({
          ...prev,
          elements: prev.elements.map((el) => (el.id === id ? ({ ...el, x: beforeEl.x, y: beforeEl.y } as DesignElement) : el)),
        }));
      }
    }
    resizeRef.current = null;
    dragRef.current = null;
    setGuides(null);
    const canvas = canvasRef.current;
    if (canvas) {
      canvas.style.cursor = 'default';
      try {
        canvas.releasePointerCapture(event.pointerId);
      } catch {
        /* already released */
      }
    }
  };

  const onPointerLeave = () => {
    if (!dragRef.current && !resizeRef.current && canvasRef.current) canvasRef.current.style.cursor = 'default';
  };

  return (
    <section
      className="workspace"
      aria-label="Canvas workspace"
      onDragEnter={onWorkspaceDragEnter}
      onDragOver={onWorkspaceDragOver}
      onDragLeave={onWorkspaceDragLeave}
      onDrop={onWorkspaceDrop}
    >
      <div className="stage-scroll" ref={stageRef}>
        <div
          className="stage-inner"
          style={{
            width: innerW,
            height: innerH,
            padding: `${padTop}px ${padRight}px ${padBottom}px ${padLeft}px`,
          }}
        >
          <div className="artboard" style={{ width: cssW, height: cssH }}>
            <canvas
              ref={canvasRef}
              className="artboard-canvas"
              style={{
                left: `${-canvasPad}px`,
                top: `${-canvasPad}px`,
                width: `${cssW + canvasPad * 2}px`,
                height: `${cssH + canvasPad * 2}px`,
              }}
              tabIndex={0}
              role="img"
              aria-label={`${doc.name || 'Untitled design'} — ${format.name} artboard, ${format.w} by ${format.h} pixels. Drag elements to position them on the ${cols} by ${rows} grid.`}
              onPointerDown={onPointerDown}
              onPointerMove={onPointerMove}
              onPointerUp={finishDrag}
              onPointerCancel={onPointerCancel}
              onPointerLeave={onPointerLeave}
              onDoubleClick={onDoubleClick}
            />
          </div>
        </div>
      </div>

      {fileDragOver || assetDragOver ? (
        <div className="drop-overlay" aria-hidden="true">
          <div className="drop-card">
            <span className="drop-icon">
              <ImagePlus size={22} />
            </span>
            <strong>{fileDragOver ? 'Drop to upload & place' : 'Drop to place on canvas'}</strong>
            <span>
              {fileDragOver
                ? 'Saved to your R2 asset library, then added to the design'
                : 'Release on the artboard to place it at that spot'}
            </span>
          </div>
        </div>
      ) : null}

      <div className="stage-status" aria-hidden="true">
        <span className="stage-status-dot" />
        <span>{format.name}</span>
        <span className="stage-status-sep">·</span>
        <span className="mono">{format.w} × {format.h} px</span>
      </div>

      <div className="canvas-toolbar" role="toolbar" aria-label="Canvas controls">
        <button
          type="button"
          className="tool-icon"
          onClick={() => setZoom((z) => clamp(z / ZOOM_STEP, ZOOM_MIN, ZOOM_MAX))}
          disabled={zoom <= ZOOM_MIN + 0.001}
          aria-label="Zoom out"
          title="Zoom out"
        >
          <Minus size={15} />
        </button>
        <span className="zoom-value" title="Zoom relative to full size">{zoomPct}%</span>
        <button
          type="button"
          className="tool-icon"
          onClick={() => setZoom((z) => clamp(z * ZOOM_STEP, ZOOM_MIN, ZOOM_MAX))}
          disabled={zoom >= ZOOM_MAX - 0.001}
          aria-label="Zoom in"
          title="Zoom in"
        >
          <Plus size={15} />
        </button>
        <button
          type="button"
          className={`tool-btn tool-fit ${zoom === 1 ? 'is-on' : ''}`}
          onClick={() => setZoom(1)}
          aria-pressed={zoom === 1}
          title="Fit to screen"
        >
          <Maximize2 size={14} aria-hidden="true" />
          <span className="tool-label">Fit</span>
        </button>
        <span className="tool-divider" aria-hidden="true" />
        <button
          type="button"
          className={`tool-btn ${doc.showGrid ? 'is-on' : ''}`}
          onClick={() => onToggleGrid(!doc.showGrid)}
          aria-pressed={doc.showGrid}
          title={`Show or hide the ${cols} × ${rows} grid`}
        >
          <LayoutGrid size={14} aria-hidden="true" />
          <span className="tool-label">Grid</span>
        </button>
        <button
          type="button"
          className={`tool-btn ${doc.snapToGrid ? 'is-on' : ''}`}
          onClick={() => onToggleSnap(!doc.snapToGrid)}
          aria-pressed={doc.snapToGrid}
          title={`Snap moves to the ${cols} × ${rows} grid`}
        >
          <Magnet size={14} aria-hidden="true" />
          <span className="tool-label">Snap</span>
        </button>
      </div>
    </section>
  );
}
