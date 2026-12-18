import { BookmarkPlus, LoaderCircle, X } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import type { FormEvent } from 'react';
import { saveTemplate } from '../lib/templates';
import type { Doc, FormatDef, PaletteDef, StudioConfig, TemplateRecord } from '../types';
import { TemplatePreview } from './TemplatePreview';

interface SaveTemplateDialogProps {
  doc: Doc;
  studio: StudioConfig;
  format: FormatDef;
  palette: PaletteDef;
  baseColor: string;
  fontTick: number;
  imageTick: number;
  onClose: () => void;
  onSaved: (template: TemplateRecord) => void;
}

export function SaveTemplateDialog({
  doc,
  studio,
  format,
  palette,
  baseColor,
  fontTick,
  imageTick,
  onClose,
  onSaved,
}: SaveTemplateDialogProps) {
  const [name, setName] = useState(() => (doc.name.trim() || 'Untitled design').slice(0, 48));
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const dialogRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const prevFocus = useRef<HTMLElement | null>(null);

  useEffect(() => {
    prevFocus.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const dialog = dialogRef.current;
    dialog?.focus({ preventScroll: true });
    const timer = window.setTimeout(() => inputRef.current?.select(), 30);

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
      window.clearTimeout(timer);
      document.removeEventListener('keydown', trapFocus);
      const previous = prevFocus.current;
      if (previous && document.contains(previous)) previous.focus({ preventScroll: true });
    };
  }, []);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (saving) return;
    const trimmed = name.trim();
    if (!trimmed) {
      setError('Give the template a name so editors can recognise it.');
      inputRef.current?.focus();
      return;
    }
    setSaving(true);
    setError(null);
    try {
      const record = await saveTemplate(trimmed, doc);
      onSaved(record);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save the template. Please try again.');
      setSaving(false);
    }
  };

  return (
    <div
      className="modal-backdrop"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget && !saving) onClose();
      }}
    >
      <div
        ref={dialogRef}
        className="modal save-template-modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="save-template-title"
        tabIndex={-1}
      >
        <header className="modal-head">
          <div>
            <span className="eyebrow">Template</span>
            <h2 id="save-template-title">Save artwork as template</h2>
            <p>Future editors can start from this artwork in the template picker.</p>
          </div>
          <button
            type="button"
            className="icon-btn"
            onClick={onClose}
            disabled={saving}
            aria-label="Close save template dialog"
            title="Close (Esc)"
          >
            <X size={17} />
          </button>
        </header>

        <div className="save-template-summary">
          <span className="template-thumb save-template-thumb">
            <TemplatePreview doc={doc} studio={studio} fontTick={fontTick} imageTick={imageTick} />
          </span>
          <div className="save-template-copy">
            <strong>What gets saved</strong>
            <span>
              {format.name} · {format.w} × {format.h} px
            </span>
            <span>
              {palette.name} · {doc.elements.length} {doc.elements.length === 1 ? 'layer' : 'layers'} · {studio.grid.cols} ×{' '}
              {studio.grid.rows} grid
            </span>
            <span>
              Background <span className="save-template-dot" style={{ background: baseColor }} aria-hidden="true" />,
              typography, crop, rotation and rounding travel with the template.
            </span>
          </div>
        </div>

        <form className="save-template-form" onSubmit={submit}>
          <div className="field">
            <div className="field-head">
              <label htmlFor="template-name">Template name</label>
              <span className="field-hint">{name.length}/48</span>
            </div>
            <input
              ref={inputRef}
              id="template-name"
              className="text-input"
              type="text"
              maxLength={48}
              value={name}
              placeholder="e.g. Summer launch announcement"
              spellCheck={false}
              autoComplete="off"
              onChange={(event) => {
                setName(event.target.value);
                if (error) setError(null);
              }}
            />
          </div>

          <p className="micro-hint">
            Image layers keep their R2 asset references, so those assets stay available in the shared library. You can delete
            the template later from the picker.
          </p>

          {error ? (
            <p className="inline-notice" role="alert">
              {error}
            </p>
          ) : null}

          <footer className="modal-foot">
            <button type="button" className="btn btn-secondary" onClick={onClose} disabled={saving}>
              Cancel
            </button>
            <button type="submit" className="btn btn-primary" disabled={saving}>
              {saving ? (
                <LoaderCircle size={15} className="spin" aria-hidden="true" />
              ) : (
                <BookmarkPlus size={15} aria-hidden="true" />
              )}
              {saving ? 'Saving…' : 'Save template'}
            </button>
          </footer>
        </form>
      </div>
    </div>
  );
}
