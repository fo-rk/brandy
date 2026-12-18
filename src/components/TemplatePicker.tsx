import { FilePlus2, LayoutTemplate, LoaderCircle, Paintbrush, RefreshCw, Trash2, X } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { getStudioFormat } from '../data/studio';
import type { StudioConfig, TemplateRecord } from '../types';
import { TemplatePreview } from './TemplatePreview';

interface TemplatePickerProps {
  templates: TemplateRecord[];
  state: 'loading' | 'ready' | 'error';
  error: string | null;
  welcome: boolean;
  studio: StudioConfig;
  fontTick: number;
  imageTick: number;
  onPickTemplate: (template: TemplateRecord) => void;
  onPickBlank: () => void;
  onPickSample: () => void;
  onDeleteTemplate: (id: string) => Promise<void>;
  onRetry: () => void;
  onClose: () => void;
}

function formatDate(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';
  return date.toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' });
}

export function TemplatePicker({
  templates,
  state,
  error,
  welcome,
  studio,
  fontTick,
  imageTick,
  onPickTemplate,
  onPickBlank,
  onPickSample,
  onDeleteTemplate,
  onRetry,
  onClose,
}: TemplatePickerProps) {
  const dialogRef = useRef<HTMLDivElement>(null);
  const prevFocus = useRef<HTMLElement | null>(null);
  const [confirmId, setConfirmId] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);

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

  const handleDelete = async (id: string) => {
    setDeletingId(id);
    try {
      await onDeleteTemplate(id);
      setConfirmId(null);
    } catch {
      /* the editor shows a toast with the failure details */
    } finally {
      setDeletingId(null);
    }
  };

  return (
    <div
      className="modal-backdrop"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget && !deletingId) onClose();
      }}
    >
      <div
        ref={dialogRef}
        className="modal template-modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="template-picker-title"
        tabIndex={-1}
      >
        <header className="modal-head">
          <div>
            <span className="eyebrow">Templates</span>
            <h2 id="template-picker-title">{welcome ? 'Start a new design' : 'Choose a template'}</h2>
            <p>
              {welcome
                ? `Pick a saved artwork to kick off your project in ${studio.brand.name}, or start from a blank or sample canvas.`
                : 'Pick a saved artwork to replace the current canvas, or start fresh. Undo brings your previous artwork back.'}
            </p>
          </div>
          <button type="button" className="icon-btn" onClick={onClose} aria-label="Close template picker" title="Close (Esc)">
            <X size={17} />
          </button>
        </header>

        <div className="template-body">
          {state === 'loading' ? (
            <div className="template-state" role="status" aria-live="polite">
              <LoaderCircle size={22} className="spin" aria-hidden="true" />
              <span>Loading templates…</span>
            </div>
          ) : state === 'error' ? (
            <div className="template-state is-error" role="alert">
              <LayoutTemplate size={22} aria-hidden="true" />
              <strong>Templates are unavailable</strong>
              <span>{error || 'The template service could not be reached.'}</span>
              <button type="button" className="btn btn-secondary btn-sm" onClick={onRetry}>
                <RefreshCw size={13} aria-hidden="true" />
                Retry
              </button>
            </div>
          ) : templates.length === 0 ? (
            <div className="template-empty">
              <span className="template-empty-icon" aria-hidden="true">
                <LayoutTemplate size={24} />
              </span>
              <strong>No templates yet</strong>
              <p>
                Create an artwork, then choose <b>Save as template</b> in the editor. It will appear here for future editors to
                start from.
              </p>
            </div>
          ) : (
            <>
              <div className="template-count">
                {templates.length} {templates.length === 1 ? 'template' : 'templates'} · click a card to start editing
              </div>
              <ul className="template-grid" aria-label="Saved templates">
                {templates.map((template) => {
                  const format = getStudioFormat(studio, template.doc.formatId);
                  const layerCount = template.doc.elements.length;
                  const confirming = confirmId === template.id;
                  const deleting = deletingId === template.id;
                  return (
                    <li key={template.id} className={`template-card ${confirming ? 'is-confirming' : ''}`}>
                      <button
                        type="button"
                        className="template-pick"
                        onClick={() => onPickTemplate(template)}
                        aria-label={`Use template ${template.name}`}
                        title={`Use template “${template.name}”`}
                        disabled={!!deletingId}
                      >
                        <span className="template-thumb">
                          <TemplatePreview doc={template.doc} studio={studio} fontTick={fontTick} imageTick={imageTick} />
                        </span>
                        <span className="template-info">
                          <strong className="template-name">{template.name}</strong>
                          <span className="template-meta">
                            {format.name} · {layerCount} {layerCount === 1 ? 'layer' : 'layers'}
                          </span>
                          {formatDate(template.createdAt) ? (
                            <span className="template-date">Saved {formatDate(template.createdAt)}</span>
                          ) : null}
                        </span>
                      </button>

                      <button
                        type="button"
                        className="template-delete"
                        onClick={() => setConfirmId(template.id)}
                        aria-label={`Delete template ${template.name}`}
                        title="Delete template"
                        disabled={!!deletingId}
                      >
                        <Trash2 size={13} aria-hidden="true" />
                      </button>

                      {confirming ? (
                        <div className="template-confirm" role="group" aria-label={`Delete template ${template.name}?`}>
                          <span>Delete this template?</span>
                          <div className="template-confirm-actions">
                            <button
                              type="button"
                              className="btn btn-secondary btn-sm"
                              onClick={() => setConfirmId(null)}
                              disabled={deleting}
                            >
                              Cancel
                            </button>
                            <button
                              type="button"
                              className="btn btn-primary btn-sm template-confirm-delete"
                              onClick={() => {
                                void handleDelete(template.id);
                              }}
                              disabled={deleting}
                            >
                              {deleting ? <LoaderCircle size={13} className="spin" aria-hidden="true" /> : <Trash2 size={13} aria-hidden="true" />}
                              Delete
                            </button>
                          </div>
                        </div>
                      ) : null}
                    </li>
                  );
                })}
              </ul>
            </>
          )}
        </div>

        <footer className="template-foot">
          <div className="template-start-actions">
            <button type="button" className="btn btn-secondary btn-sm" onClick={onPickBlank} disabled={!!deletingId}>
              <FilePlus2 size={14} aria-hidden="true" />
              Start blank
            </button>
            <button type="button" className="btn btn-secondary btn-sm" onClick={onPickSample} disabled={!!deletingId}>
              <Paintbrush size={14} aria-hidden="true" />
              Use sample canvas
            </button>
          </div>
          <span className="template-foot-hint">Templates are shared with everyone in this studio.</span>
        </footer>
      </div>
    </div>
  );
}
