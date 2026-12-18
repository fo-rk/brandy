import { Check, LoaderCircle, Search, X } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import {
  fallbackFontCatalog,
  getFontsourceCatalog,
  loadFontPreview,
  previewWeightFor,
  styleFontStack,
} from '../data/fonts';
import type { FontsourceMeta, TextStyleConfig } from '../types';

interface FontsourcePickerProps {
  value: TextStyleConfig;
  styleLabel: string;
  /** Actual copy shown in each family's typeface once its preview face has loaded. */
  sampleText: string;
  onSelect: (meta: FontsourceMeta) => void;
  onClose: () => void;
}

/**
 * One picker row preview. The row starts in the fallback font and only fetches its
 * Fontsource face when scrolled into view, keeping the 2,000-family list light.
 */
function LazyFontPreview({ font, text }: { font: FontsourceMeta; text: string }) {
  const ref = useRef<HTMLSpanElement>(null);
  const [state, setState] = useState<'idle' | 'loading' | 'ready' | 'error'>('idle');
  const weight = previewWeightFor(font);
  const stack = styleFontStack({ fontId: font.id, fontCategory: font.category });

  useEffect(() => {
    let cancelled = false;
    setState('idle');
    const node = ref.current;
    if (!node) return;
    const start = () => {
      if (cancelled) return;
      setState('loading');
      loadFontPreview(font).then(
        () => {
          if (!cancelled) setState('ready');
        },
        () => {
          if (!cancelled) setState('error');
        },
      );
    };
    if (typeof IntersectionObserver === 'undefined') {
      start();
      return () => {
        cancelled = true;
      };
    }
    const observer = new IntersectionObserver(
      (entries) => {
        if (!entries.some((entry) => entry.isIntersecting)) return;
        observer.disconnect();
        start();
      },
      { rootMargin: '160px 0px' },
    );
    observer.observe(node);
    return () => {
      cancelled = true;
      observer.disconnect();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [font.id]);

  return (
    <span ref={ref} className="font-option-preview" style={state === 'ready' ? { fontFamily: stack, fontWeight: weight } : undefined}>
      {text}
    </span>
  );
}

const CATEGORY_LABELS: Record<string, string> = {
  'sans-serif': 'Sans',
  serif: 'Serif',
  display: 'Display',
  handwriting: 'Script',
  monospace: 'Mono',
  icons: 'Icons',
  'slab-serif': 'Slab serif',
};

const MAX_RESULTS = 180;

export function FontsourcePicker({ value, styleLabel, sampleText, onSelect, onClose }: FontsourcePickerProps) {
  const [catalog, setCatalog] = useState<FontsourceMeta[] | null>(null);
  const [loading, setLoading] = useState(true);
  const [notice, setNotice] = useState<string | null>(null);
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState('all');
  const dialogRef = useRef<HTMLDivElement>(null);
  const searchRef = useRef<HTMLInputElement>(null);
  const prevFocus = useRef<HTMLElement | null>(null);

  useEffect(() => {
    let cancelled = false;
    prevFocus.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    setLoading(true);
    getFontsourceCatalog()
      .then((fonts) => {
        if (cancelled) return;
        setCatalog(fonts);
        setLoading(false);
      })
      .catch(() => {
        if (cancelled) return;
        setCatalog(fallbackFontCatalog());
        setNotice('Live Fontsource catalogue unavailable — showing the bundled families instead.');
        setLoading(false);
      });
    const timer = window.setTimeout(() => searchRef.current?.focus(), 30);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, []);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        event.stopPropagation();
        onClose();
      }
    };
    document.addEventListener('keydown', onKeyDown, true);
    return () => {
      document.removeEventListener('keydown', onKeyDown, true);
      const previous = prevFocus.current;
      if (previous && document.contains(previous)) previous.focus({ preventScroll: true });
    };
  }, [onClose]);

  const categories = useMemo(() => {
    const set = new Set<string>();
    for (const font of catalog ?? []) if (font.category && font.category !== 'other') set.add(font.category);
    return Array.from(set).sort((a, b) => (CATEGORY_LABELS[a] ?? a).localeCompare(CATEGORY_LABELS[b] ?? b));
  }, [catalog]);

  const results = useMemo(() => {
    if (!catalog) return [];
    const q = query.trim().toLowerCase();
    return catalog.filter((font) => {
      if (category !== 'all' && font.category !== category) return false;
      if (!q) return true;
      return font.family.toLowerCase().includes(q) || font.id.includes(q);
    });
  }, [catalog, query, category]);

  const shown = results.slice(0, MAX_RESULTS);
  const selectedId = value.fontId;

  return (
    <div
      className="modal-backdrop"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div
        ref={dialogRef}
        className="modal font-picker-modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="font-picker-title"
        tabIndex={-1}
      >
        <header className="modal-head">
          <div>
            <h2 id="font-picker-title">Choose a Fontsource family</h2>
            <p>
              For the <strong>{styleLabel}</strong> style · {catalog ? `${catalog.length.toLocaleString()} families` : 'loading catalogue'}
            </p>
          </div>
          <button type="button" className="icon-btn" onClick={onClose} aria-label="Close font picker" title="Close (Esc)">
            <X size={17} />
          </button>
        </header>

        <div className="font-picker-search">
          <Search size={15} aria-hidden="true" />
          <input
            ref={searchRef}
            type="search"
            className="font-search-input"
            placeholder="Search 2,000+ Fontsource families…"
            aria-label="Search Fontsource families"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            spellCheck={false}
            autoComplete="off"
          />
          {query ? (
            <button type="button" className="icon-btn icon-btn-sm" onClick={() => setQuery('')} aria-label="Clear search">
              <X size={13} />
            </button>
          ) : null}
        </div>

        <div className="font-category-row" role="group" aria-label="Filter by category">
          <button
            type="button"
            className={`mini-chip ${category === 'all' ? 'is-active' : ''}`}
            aria-pressed={category === 'all'}
            onClick={() => setCategory('all')}
          >
            All
          </button>
          {categories.map((cat) => (
            <button
              key={cat}
              type="button"
              className={`mini-chip ${category === cat ? 'is-active' : ''}`}
              aria-pressed={category === cat}
              onClick={() => setCategory(cat)}
            >
              {CATEGORY_LABELS[cat] ?? cat}
            </button>
          ))}
        </div>

        {notice ? <p className="font-picker-notice">{notice}</p> : null}

        <div className="font-picker-list" role="listbox" aria-label="Fontsource families">
          {loading ? (
            <div className="font-picker-loading">
              <LoaderCircle size={20} className="spin" aria-hidden="true" />
              <span>Loading the Fontsource catalogue…</span>
            </div>
          ) : shown.length ? (
            shown.map((font) => {
              const selected = font.id === selectedId;
              return (
                <button
                  key={font.id}
                  type="button"
                  role="option"
                  aria-selected={selected}
                  className={`font-option ${selected ? 'is-selected' : ''}`}
                  onClick={() => onSelect(font)}
                >
                  <span className="font-option-main">
                    <LazyFontPreview font={font} text={sampleText} />
                    <span className="font-option-meta">
                      <span className="font-option-name">{font.family}</span> · {CATEGORY_LABELS[font.category] ?? font.category} ·{' '}
                      {font.weights.length} {font.weights.length === 1 ? 'weight' : 'weights'}
                      {font.variable ? ' · Variable' : ''}
                    </span>
                  </span>
                  <span className="font-option-check">{selected ? <Check size={14} strokeWidth={2.5} /> : null}</span>
                </button>
              );
            })
          ) : (
            <div className="font-picker-empty">
              No Fontsource families match {query.trim() ? `“${query.trim()}”` : 'this filter'}.
            </div>
          )}
        </div>

        <div className="font-picker-foot">
          <span>
            {results.length > MAX_RESULTS
              ? `Showing ${MAX_RESULTS} of ${results.length.toLocaleString()} matches — keep typing to narrow the list.`
              : `${results.length.toLocaleString()} ${results.length === 1 ? 'family' : 'families'}`}
          </span>
          <span>Previews load on demand; selected fonts stream from the Fontsource CDN.</span>
        </div>
      </div>
    </div>
  );
}
