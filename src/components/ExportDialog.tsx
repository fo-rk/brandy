import { BookmarkPlus, Download, LoaderCircle, X } from 'lucide-react';
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { PALETTE_SWATCH_ORDER } from '../data/palettes';
import { TEXT_KIND_LABELS } from '../types';
import type { Doc, FormatDef, PaletteDef, StudioConfig, TextKind } from '../types';
import { downloadBlob, exportPng } from '../lib/export';
import type { ExportResult } from '../lib/export';
import { computeLayout } from '../lib/layout';
import { exportFileName } from '../lib/model';
import { renderExport } from '../lib/render';

interface ExportDialogProps {
  doc: Doc;
  studio: StudioConfig;
  format: FormatDef;
  palette: PaletteDef;
  baseColor: string;
  initialScale: number;
  fontTick: number;
  onScaleChange: (scale: number) => void;
  onClose: () => void;
  onExported: (result: ExportResult) => void;
  onSaveTemplate?: () => void;
}

const SCALES: Array<{ value: number; label: string; note: string }> = [
  { value: 1, label: 'Standard', note: '1×' },
  { value: 2, label: 'Retina', note: '2×' },
  { value: 3, label: 'Ultra', note: '3×' },
  { value: 4, label: 'Max', note: '4×' },
];

function ExportThumb({
  doc,
  studio,
  format,
  palette,
  baseColor,
  fontTick,
}: {
  doc: Doc;
  studio: StudioConfig;
  format: FormatDef;
  palette: PaletteDef;
  baseColor: string;
  fontTick: number;
}) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const layout = useMemo(() => computeLayout(doc, studio), [doc, studio, fontTick]);
  const boxScale = Math.min(108 / format.w, 108 / format.h);
  const cssW = format.w * boxScale;
  const cssH = format.h * boxScale;

  useLayoutEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const pixelW = Math.max(96, Math.round(cssW * 2.5));
    renderExport(canvas, doc, layout, pixelW / format.w, palette, baseColor);
  }, [doc, studio, palette, baseColor, layout, cssW, format.w, fontTick]);

  return (
    <canvas
      ref={canvasRef}
      className="export-thumb-canvas"
      style={{ width: `${cssW}px`, height: `${cssH}px` }}
      role="img"
      aria-label="Artwork preview"
    />
  );
}

export function ExportDialog({
  doc,
  studio,
  format,
  palette,
  baseColor,
  initialScale,
  fontTick,
  onScaleChange,
  onClose,
  onExported,
  onSaveTemplate,
}: ExportDialogProps) {
  const [scale, setScale] = useState(initialScale);
  const [exporting, setExporting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const dialogRef = useRef<HTMLDivElement>(null);
  const prevFocus = useRef<HTMLElement | null>(null);

  useEffect(() => {
    prevFocus.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const dialog = dialogRef.current;
    dialog?.focus({ preventScroll: true });

    // Keep keyboard focus inside the dialog while it is open.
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

  // While rendering, swallow Escape so the dialog cannot close mid-export.
  useEffect(() => {
    if (!exporting) return;
    const blockEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        event.stopImmediatePropagation();
      }
    };
    window.addEventListener('keydown', blockEscape, true);
    return () => window.removeEventListener('keydown', blockEscape, true);
  }, [exporting]);

  const styleSummary = (['title', 'subtitle', 'label'] as TextKind[])
    .filter((kind) => studio.typography[kind].enabled)
    .map((kind) => `${TEXT_KIND_LABELS[kind]}: ${studio.typography[kind].fontFamily}`)
    .join(' · ');
  const outW = format.w * scale;
  const outH = format.h * scale;
  const filename = exportFileName(doc, format.name, scale);

  const chooseScale = (value: number) => {
    setScale(value);
    setError(null);
    onScaleChange(value);
  };

  const handleExport = async () => {
    if (exporting) return;
    setExporting(true);
    setError(null);
    try {
      const result = await exportPng(doc, scale, studio);
      downloadBlob(result.blob, result.filename);
      onExported(result);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Something went wrong while exporting. Please try again.');
      setExporting(false);
    }
  };

  return (
    <div
      className="modal-backdrop"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget && !exporting) onClose();
      }}
    >
      <div
        ref={dialogRef}
        className="modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="export-title"
        tabIndex={-1}
      >
        <header className="modal-head">
          <div>
            <h2 id="export-title">Export design</h2>
            <p>High-resolution PNG, rendered straight from your canvas.</p>
          </div>
          <button
            type="button"
            className="icon-btn"
            onClick={onClose}
            disabled={exporting}
            aria-label="Close export dialog"
            title="Close (Esc)"
          >
            <X size={17} />
          </button>
        </header>

        <div className="export-summary">
          <div className="export-preview-art">
            <ExportThumb
              doc={doc}
              studio={studio}
              format={format}
              palette={palette}
              baseColor={baseColor}
              fontTick={fontTick}
            />
          </div>
          <div className="export-summary-copy">
            <span className="eyebrow">Artwork</span>
            <strong className="export-format">{format.name}</strong>
            <span className="export-meta">
              {format.w} × {format.h} px base · {format.ratio}
            </span>
            <div className="export-chips">
              <span className="export-palette" aria-label={`${palette.name} palette`}>
                <span className="export-palette-strip" aria-hidden="true">
                  {PALETTE_SWATCH_ORDER.map((role) => (
                    <span key={role} style={{ background: palette.colors[role] }} />
                  ))}
                </span>
                {palette.name}
              </span>
              <span className="export-fonts">{styleSummary || 'Custom typography'}</span>
            </div>
          </div>
        </div>

        <div className="export-section">
          <div className="field-head">
            <span className="field-label" id="scale-label">
              Resolution
            </span>
            <span className="field-hint">Lossless PNG · full bleed</span>
          </div>
          <div className="scale-grid" role="group" aria-labelledby="scale-label">
            {SCALES.map((item) => {
              const active = item.value === scale;
              const w = format.w * item.value;
              const h = format.h * item.value;
              return (
                <button
                  key={item.value}
                  type="button"
                  className={`scale-tile ${active ? 'is-active' : ''}`}
                  aria-pressed={active}
                  onClick={() => chooseScale(item.value)}
                >
                  <span className="scale-tile-top">
                    <span className="scale-title">
                      <strong>{item.note}</strong> {item.label}
                    </span>
                    {item.value === 2 ? <span className="scale-tag">Best</span> : null}
                  </span>
                  <span className="scale-dims">
                    {w} × {h} px
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        <div className="export-file">
          <span className="export-file-label">Output</span>
          <span className="export-file-name" title={filename}>
            {filename}
          </span>
          <span className="export-file-dims">
            {outW} × {outH} px
          </span>
        </div>

        {error ? (
          <p className="export-error" role="alert">
            {error}
          </p>
        ) : null}

        <footer className="modal-foot export-foot">
          {onSaveTemplate ? (
            <button
              type="button"
              className="btn btn-secondary foot-left"
              onClick={onSaveTemplate}
              disabled={exporting}
              title="Save artwork as a reusable template"
            >
              <BookmarkPlus size={14} aria-hidden="true" />
              Save as template
            </button>
          ) : null}
          <button type="button" className="btn btn-secondary" onClick={onClose} disabled={exporting}>
            Cancel
          </button>
          <button type="button" className="btn btn-primary" onClick={handleExport} disabled={exporting}>
            {exporting ? (
              <LoaderCircle size={15} className="spin" aria-hidden="true" />
            ) : (
              <Download size={15} aria-hidden="true" />
            )}
            {exporting ? 'Rendering…' : `Download ${scale}× PNG`}
          </button>
        </footer>
      </div>
    </div>
  );
}
