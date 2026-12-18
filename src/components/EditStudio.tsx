import {
  Check,
  ChevronDown,
  Grid3x3,
  ImagePlus,
  Palette as PaletteIcon,
  Plus,
  Trash2,
  Type as TypeIcon,
} from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import type { FormEvent } from 'react';
import { ensureStyleFonts, resolveStyleLeading, resolveStyleWeight, styleFontStack, styleFromMeta } from '../data/fonts';
import {
  BRAND_ICON_LIMIT,
  MAX_LEADING,
  MAX_STYLE_SIZE,
  MIN_LEADING,
  MIN_STYLE_SIZE,
  STUDIO_REFERENCE_UNIT,
  SWATCH_ORDER,
  formatRatio,
  styleLabel,
} from '../data/studio';
import { COLOR_ROLE_LABELS, COLOR_ROLES } from '../types';
import type {
  ColorRole,
  FontsourceMeta,
  PaletteDef,
  StudioConfig,
  StudioFormat,
  TextKind,
  TextStyleConfig,
} from '../types';
import { clamp, isLight, parseHex, toHex } from '../lib/color';
import { createId } from '../lib/model';
import { BrandLogo, ColorSwatches, Switch } from './controls';
import { FontsourcePicker } from './FontsourcePicker';

interface EditStudioProps {
  studio: StudioConfig;
  onChange: (next: StudioConfig) => void;
}

const TEXT_ORDER: TextKind[] = ['title', 'subtitle', 'label'];
const GRID_PRESETS: Array<[number, number]> = [
  [6, 6],
  [8, 8],
  [12, 12],
  [6, 12],
  [12, 6],
  [8, 12],
];
const HEX6_RE = /^#[0-9a-fA-F]{6}$/;
const HEX_ANY_RE = /^#([0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/;

const CATEGORY_LABELS: Record<string, string> = {
  'sans-serif': 'Sans-serif',
  serif: 'Serif',
  display: 'Display',
  handwriting: 'Script',
  monospace: 'Monospace',
  icons: 'Icons',
  'slab-serif': 'Slab serif',
  other: 'Other',
};

const ROLE_NOTES: Record<ColorRole, string> = {
  base: 'Default canvas color',
  ink: 'Primary text',
  soft: 'Secondary text',
  accent: 'Primary accent',
  accent2: 'Secondary accent',
  surface: 'Soft surfaces & panels',
};

const STYLE_SAMPLES: Record<TextKind, string> = {
  title: 'Better ideas.',
  subtitle: 'Clearer thinking, better work.',
  label: 'Studio notes — Vol. 04',
};

function HexColorInput({ value, label, onCommit }: { value: string; label: string; onCommit: (hex: string) => void }) {
  const [text, setText] = useState(value);
  useEffect(() => setText(value), [value]);

  const commit = (raw: string) => {
    const trimmed = raw.trim();
    if (HEX_ANY_RE.test(trimmed)) {
      const hex = toHex(parseHex(trimmed));
      setText(hex);
      if (hex !== value) onCommit(hex);
    } else {
      setText(value);
    }
  };

  return (
    <input
      className="hex-input mono"
      value={text}
      maxLength={7}
      spellCheck={false}
      autoComplete="off"
      aria-label={`${label} hex value`}
      onChange={(event) => {
        const raw = event.target.value;
        setText(raw);
        if (HEX6_RE.test(raw.trim())) {
          const hex = toHex(parseHex(raw.trim()));
          if (hex !== value) onCommit(hex);
        }
      }}
      onBlur={() => commit(text)}
      onKeyDown={(event) => {
        if (event.key === 'Enter') event.currentTarget.blur();
      }}
    />
  );
}

function NumberInput({
  value,
  min,
  max,
  label,
  onCommit,
  suffix,
}: {
  value: number;
  min: number;
  max: number;
  label: string;
  onCommit: (value: number) => void;
  suffix?: string;
}) {
  const [text, setText] = useState(String(value));
  useEffect(() => setText(String(value)), [value]);
  const commit = () => {
    const n = Number(text);
    if (!Number.isFinite(n) || text.trim() === '') {
      setText(String(value));
      return;
    }
    const next = clamp(Math.round(n), min, max);
    setText(String(next));
    if (next !== value) onCommit(next);
  };
  return (
    <span className="number-input-wrap">
      <input
        className="number-input"
        type="number"
        inputMode="numeric"
        min={min}
        max={max}
        value={text}
        aria-label={label}
        onChange={(event) => setText(event.target.value)}
        onBlur={commit}
        onKeyDown={(event) => {
          if (event.key === 'Enter') event.currentTarget.blur();
        }}
      />
      {suffix ? <span className="number-suffix">{suffix}</span> : null}
    </span>
  );
}

function DecimalInput({
  value,
  min,
  max,
  step,
  label,
  onCommit,
  suffix,
}: {
  value: number;
  min: number;
  max: number;
  step: number;
  label: string;
  onCommit: (value: number) => void;
  suffix?: string;
}) {
  const decimals = step < 0.01 ? 3 : step < 1 ? 2 : 0;
  const [text, setText] = useState(value.toFixed(decimals));
  useEffect(() => setText(value.toFixed(decimals)), [value, decimals]);
  const commit = () => {
    const n = Number(text);
    if (!Number.isFinite(n) || text.trim() === '') {
      setText(value.toFixed(decimals));
      return;
    }
    const factor = 10 ** decimals;
    const next = clamp(Math.round(n * factor) / factor, min, max);
    setText(next.toFixed(decimals));
    if (next !== value) onCommit(next);
  };
  return (
    <span className="number-input-wrap">
      <input
        className="number-input"
        type="number"
        inputMode="decimal"
        min={min}
        max={max}
        step={step}
        value={text}
        aria-label={label}
        onChange={(event) => setText(event.target.value)}
        onBlur={commit}
        onKeyDown={(event) => {
          if (event.key === 'Enter') event.currentTarget.blur();
        }}
      />
      {suffix ? <span className="number-suffix">{suffix}</span> : null}
    </span>
  );
}

const SIZE_PX_MIN = Math.round(MIN_STYLE_SIZE * STUDIO_REFERENCE_UNIT);
const SIZE_PX_MAX = Math.round(MAX_STYLE_SIZE * STUDIO_REFERENCE_UNIT);

export function EditStudio({ studio, onChange }: EditStudioProps) {
  const patch = (partial: Partial<StudioConfig>) => onChange({ ...studio, ...partial });

  // Brand icon upload
  const iconInputRef = useRef<HTMLInputElement>(null);
  const [iconError, setIconError] = useState<string | null>(null);

  const handleIconFile = (file: File | undefined) => {
    if (!file) return;
    if (!/^image\/(png|jpeg|webp|gif|svg\+xml|avif)$/i.test(file.type)) {
      setIconError('Use a PNG, JPG, WebP, GIF, AVIF or SVG image for the icon.');
      return;
    }
    if (file.size > BRAND_ICON_LIMIT) {
      setIconError('Keep the icon under 320 KB so the studio config stays light.');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      const data = typeof reader.result === 'string' ? reader.result : '';
      if (!data.startsWith('data:image/')) {
        setIconError('That file could not be read as an image.');
        return;
      }
      setIconError(null);
      patch({ brand: { ...studio.brand, icon: data } });
    };
    reader.onerror = () => setIconError('That file could not be read.');
    reader.readAsDataURL(file);
  };

  // Palette editor
  const [activePaletteId, setActivePaletteId] = useState(studio.defaultPaletteId);
  useEffect(() => {
    if (!studio.palettes.some((palette) => palette.id === activePaletteId)) {
      setActivePaletteId(studio.palettes.find((p) => p.id === studio.defaultPaletteId)?.id ?? studio.palettes[0]?.id ?? '');
    }
  }, [studio.palettes, studio.defaultPaletteId, activePaletteId]);
  const activePalette =
    studio.palettes.find((palette) => palette.id === activePaletteId) ??
    studio.palettes.find((palette) => palette.id === studio.defaultPaletteId) ??
    studio.palettes[0];

  const updatePalette = (updater: (palette: PaletteDef) => PaletteDef) => {
    if (!activePalette) return;
    patch({
      palettes: studio.palettes.map((palette) => (palette.id === activePalette.id ? updater(palette) : palette)),
    });
  };

  const updatePaletteColor = (role: ColorRole, hex: string) => {
    updatePalette((palette) => {
      const colors = { ...palette.colors, [role]: hex };
      return { ...palette, colors, dark: !isLight(colors.base) };
    });
  };

  const addPalette = () => {
    if (studio.palettes.length >= 12 || !activePalette) return;
    const source = activePalette;
    const next: PaletteDef = {
      ...source,
      id: `palette-${createId()}`,
      name: `${source.name} copy`.slice(0, 36),
      colors: { ...source.colors },
    };
    patch({ palettes: [...studio.palettes, next] });
    setActivePaletteId(next.id);
  };

  const removePalette = () => {
    if (studio.palettes.length <= 1 || !activePalette) return;
    const remaining = studio.palettes.filter((palette) => palette.id !== activePalette.id);
    const nextDefault =
      studio.defaultPaletteId === activePalette.id ? remaining[0].id : studio.defaultPaletteId;
    patch({ palettes: remaining, defaultPaletteId: nextDefault });
    setActivePaletteId(remaining.find((palette) => palette.id === nextDefault)?.id ?? remaining[0].id);
  };

  // Formats editor
  const [formatError, setFormatError] = useState<string | null>(null);
  const [newName, setNewName] = useState('');
  const [newW, setNewW] = useState('');
  const [newH, setNewH] = useState('');
  const enabledFormatCount = studio.formats.filter((format) => format.enabled).length;

  const toggleFormat = (format: StudioFormat) => {
    if (format.enabled && enabledFormatCount <= 1) {
      setFormatError('Keep at least one format enabled for editors.');
      return;
    }
    setFormatError(null);
    patch({
      formats: studio.formats.map((item) => (item.id === format.id ? { ...item, enabled: !item.enabled } : item)),
    });
  };

  const removeCustomFormat = (format: StudioFormat) => {
    if (!format.custom) return;
    if (format.enabled && enabledFormatCount <= 1) {
      setFormatError('Keep at least one format enabled before deleting this one.');
      return;
    }
    setFormatError(null);
    patch({ formats: studio.formats.filter((item) => item.id !== format.id) });
  };

  const addFormat = (event: FormEvent) => {
    event.preventDefault();
    const name = newName.trim();
    const w = Number(newW);
    const h = Number(newH);
    if (!name) {
      setFormatError('Give the new format a name.');
      return;
    }
    if (studio.formats.some((format) => format.name.toLowerCase() === name.toLowerCase())) {
      setFormatError('A format with that name already exists.');
      return;
    }
    if (!Number.isInteger(w) || !Number.isInteger(h) || w < 64 || h < 64 || w > 8000 || h > 8000) {
      setFormatError('Width and height must be whole numbers between 64 and 8000 px.');
      return;
    }
    const format: StudioFormat = {
      id: `custom-${createId()}`,
      name: name.slice(0, 40),
      short: name.slice(0, 18),
      platform: 'Custom',
      ratio: formatRatio(w, h),
      w,
      h,
      enabled: true,
      custom: true,
    };
    patch({ formats: [...studio.formats, format] });
    setNewName('');
    setNewW('');
    setNewH('');
    setFormatError(null);
  };

  // Typography editor
  const [pickerKind, setPickerKind] = useState<TextKind | null>(null);
  const [weightNotice, setWeightNotice] = useState<Partial<Record<TextKind, string>>>({});

  const updateStyle = (kind: TextKind, nextStyle: TextStyleConfig) => {
    patch({ typography: { ...studio.typography, [kind]: nextStyle } });
  };

  const setStyleSize = (kind: TextKind, which: 'min' | 'max', px: number) => {
    const style = studio.typography[kind];
    const fraction = Math.round(clamp(px / STUDIO_REFERENCE_UNIT, MIN_STYLE_SIZE, MAX_STYLE_SIZE) * 10000) / 10000;
    if (which === 'min') updateStyle(kind, { ...style, minSize: Math.min(fraction, style.maxSize) });
    else updateStyle(kind, { ...style, maxSize: Math.max(fraction, style.minSize) });
  };

  const setStyleLeading = (kind: TextKind, which: 'default' | 'min' | 'max', value: number) => {
    const style = studio.typography[kind];
    const rounded = Math.round(clamp(value, MIN_LEADING, MAX_LEADING) * 100) / 100;
    if (which === 'min') {
      const minLeading = Math.min(rounded, style.maxLeading);
      updateStyle(kind, { ...style, minLeading, leading: Math.max(style.leading, minLeading) });
    } else if (which === 'max') {
      const maxLeading = Math.max(rounded, style.minLeading);
      updateStyle(kind, { ...style, maxLeading, leading: Math.min(style.leading, maxLeading) });
    } else {
      updateStyle(kind, { ...style, leading: clamp(rounded, style.minLeading, style.maxLeading) });
    }
  };

  const toggleAllowedWeight = (kind: TextKind, weight: number) => {
    const style = studio.typography[kind];
    const active = style.allowedWeights.includes(weight);
    if (active && style.allowedWeights.length === 1) {
      setWeightNotice((prev) => ({ ...prev, [kind]: 'Keep at least one allowed weight for this style.' }));
      return;
    }
    const allowedWeights = active
      ? style.allowedWeights.filter((w) => w !== weight)
      : [...style.allowedWeights, weight].sort((a, b) => a - b);
    const defaultWeight = allowedWeights.includes(style.defaultWeight)
      ? style.defaultWeight
      : allowedWeights.includes(400)
        ? 400
        : allowedWeights[0];
    setWeightNotice((prev) => ({ ...prev, [kind]: '' }));
    updateStyle(kind, { ...style, allowedWeights, defaultWeight });
  };

  const handleFontSelect = (meta: FontsourceMeta) => {
    if (!pickerKind) return;
    const previous = studio.typography[pickerKind];
    const nextStyle = styleFromMeta(meta, { ...previous, enabled: previous.enabled });
    updateStyle(pickerKind, nextStyle);
    void ensureStyleFonts(nextStyle).catch(() => undefined);
    setPickerKind(null);
  };

  const pickerStyle = pickerKind ? studio.typography[pickerKind] : null;

  return (
    <div className="designer-page">
      <div className="designer-page-head">
        <span className="eyebrow">Designer</span>
        <h1>Studio setup</h1>
        <p>
          Configure the studio your editors work in: brand identity, canvas grid, social formats, palettes, and up to three
          Fontsource text styles with their allowed weights, sizes and leading. Changes autosave to R2.
        </p>
      </div>

      <div className="designer-two-col">
        {/* Brand */}
        <section className="studio-card" aria-labelledby="studio-brand-title">
          <div className="studio-card-head">
            <div>
              <h2 id="studio-brand-title">Brand</h2>
              <p>Replace Brandy&rsquo;s name and icon across the editor, page title and favicon.</p>
            </div>
          </div>

          <div className="brand-preview">
            <BrandLogo brand={studio.brand} size={40} />
            <div className="brand-preview-copy">
              <span className="brand-name">{studio.brand.name.trim() || 'Studio name'}</span>
              <span className="brand-preview-sub">Sidebar brand preview</span>
            </div>
            <span className="brand-badge">Studio</span>
          </div>

          <div className="field">
            <div className="field-head">
              <label htmlFor="studio-brand-name">Interface name</label>
              <span className="field-hint">{studio.brand.name.length}/32</span>
            </div>
            <input
              id="studio-brand-name"
              className="text-input"
              type="text"
              maxLength={32}
              value={studio.brand.name}
              spellCheck={false}
              autoComplete="off"
              placeholder="Brandy"
              onChange={(event) => patch({ brand: { ...studio.brand, name: event.target.value } })}
              onBlur={() => {
                if (!studio.brand.name.trim()) patch({ brand: { ...studio.brand, name: 'Brandy' } });
              }}
            />
          </div>

          <div className="field">
            <span className="field-label">Studio icon</span>
            <div className="brand-icon-row">
              <span className="brand-icon-preview">
                <BrandLogo brand={studio.brand} size={44} />
              </span>
              <div className="brand-icon-actions">
                <input
                  ref={iconInputRef}
                  type="file"
                  className="visually-hidden"
                  accept="image/png,image/jpeg,image/webp,image/gif,image/avif,image/svg+xml"
                  tabIndex={-1}
                  aria-hidden="true"
                  onChange={(event) => {
                    handleIconFile(event.currentTarget.files?.[0]);
                    event.currentTarget.value = '';
                  }}
                />
                <button type="button" className="btn btn-secondary btn-sm" onClick={() => iconInputRef.current?.click()}>
                  <ImagePlus size={13} aria-hidden="true" />
                  Upload icon
                </button>
                <button
                  type="button"
                  className="btn btn-danger-ghost btn-sm"
                  onClick={() => {
                    setIconError(null);
                    patch({ brand: { ...studio.brand, icon: null } });
                  }}
                  disabled={!studio.brand.icon}
                >
                  Remove
                </button>
              </div>
            </div>
            <p className="micro-hint">Square PNG, JPG, WebP, GIF, AVIF or SVG, up to 320 KB. Falls back to the Brandy mark.</p>
            {iconError ? (
              <p className="inline-notice" role="alert">
                {iconError}
              </p>
            ) : null}
          </div>
        </section>

        {/* Grid */}
        <section className="studio-card" aria-labelledby="studio-grid-title">
          <div className="studio-card-head">
            <div>
              <h2 id="studio-grid-title">Grid</h2>
              <p>Set how many columns and rows editors snap positions, widths and images to.</p>
            </div>
            <span className="studio-pill">
              <Grid3x3 size={12} aria-hidden="true" />
              {studio.grid.cols} × {studio.grid.rows}
            </span>
          </div>

          <div className="grid-preset-row" role="group" aria-label="Grid size presets">
            {GRID_PRESETS.map(([cols, rows]) => {
              const active = studio.grid.cols === cols && studio.grid.rows === rows;
              return (
                <button
                  key={`${cols}x${rows}`}
                  type="button"
                  className={`mini-chip ${active ? 'is-active' : ''}`}
                  aria-pressed={active}
                  onClick={() => patch({ grid: { cols, rows } })}
                >
                  {cols} × {rows}
                </button>
              );
            })}
          </div>

          <div className="grid-editor-row">
            <div className="grid-fields">
              <div className="field">
                <span className="field-label">Columns</span>
                <NumberInput
                  value={studio.grid.cols}
                  min={3}
                  max={24}
                  label="Grid columns"
                  onCommit={(cols) => patch({ grid: { ...studio.grid, cols } })}
                />
              </div>
              <div className="field">
                <span className="field-label">Rows</span>
                <NumberInput
                  value={studio.grid.rows}
                  min={3}
                  max={24}
                  label="Grid rows"
                  onCommit={(rows) => patch({ grid: { ...studio.grid, rows } })}
                />
              </div>
            </div>
            <div className="grid-preview-wrap" aria-hidden="true">
              <div
                className="grid-preview"
                style={{
                  gridTemplateColumns: `repeat(${studio.grid.cols}, 1fr)`,
                  gridTemplateRows: `repeat(${studio.grid.rows}, 1fr)`,
                }}
              >
                {Array.from({ length: studio.grid.cols * studio.grid.rows }, (_, index) => (
                  <span key={index} />
                ))}
              </div>
              <span className="grid-preview-label">Custom sizes 3–24</span>
            </div>
          </div>
          <p className="micro-hint">
            Switching the grid rescales open projects and the sample layout to the nearest grid line. Current projects keep
            their content.
          </p>
        </section>
      </div>

      {/* Formats */}
      <section className="studio-card" aria-labelledby="studio-formats-title">
        <div className="studio-card-head">
          <div>
            <h2 id="studio-formats-title">Formats</h2>
            <p>Choose which social sizes editors can pick, or add your own with a name, width and height.</p>
          </div>
          <span className="studio-pill">
            {enabledFormatCount} of {studio.formats.length} enabled
          </span>
        </div>

        <ul className="format-admin-grid">
          {studio.formats.map((format) => (
            <li key={format.id} className={`format-admin-row ${format.enabled ? '' : 'is-off'}`}>
              <span className="format-admin-icon" aria-hidden="true">
                <span
                  className="ratio-shape"
                  style={
                    format.w >= format.h
                      ? { width: `${Math.min(26, 22)}px`, height: `${Math.max(8, (22 * format.h) / format.w)}px` }
                      : { width: `${Math.max(8, (22 * format.w) / format.h)}px`, height: '22px' }
                  }
                />
              </span>
              <span className="format-admin-copy">
                <span className="format-admin-name">
                  {format.name}
                  {format.custom ? <span className="custom-badge">Custom</span> : null}
                </span>
                <span className="format-admin-meta mono">
                  {format.w} × {format.h} px · {format.ratio}
                </span>
              </span>
              <Switch
                checked={format.enabled}
                onChange={() => toggleFormat(format)}
                label={`Enable ${format.name} format`}
              />
              {format.custom ? (
                <button
                  type="button"
                  className="icon-btn icon-btn-sm admin-delete"
                  onClick={() => removeCustomFormat(format)}
                  aria-label={`Delete ${format.name} format`}
                  title="Delete custom format"
                >
                  <Trash2 size={14} />
                </button>
              ) : (
                <span className="format-admin-spacer" aria-hidden="true" />
              )}
            </li>
          ))}
        </ul>

        <form className="add-format-form" onSubmit={addFormat}>
          <div className="field add-format-name">
            <label htmlFor="new-format-name">New format name</label>
            <input
              id="new-format-name"
              className="text-input"
              type="text"
              placeholder="e.g. Threads Post"
              value={newName}
              maxLength={40}
              onChange={(event) => setNewName(event.target.value)}
            />
          </div>
          <div className="field add-format-dim">
            <label htmlFor="new-format-width">Width</label>
            <input
              id="new-format-width"
              className="text-input"
              type="number"
              inputMode="numeric"
              placeholder="1080"
              value={newW}
              min={64}
              max={8000}
              onChange={(event) => setNewW(event.target.value)}
            />
          </div>
          <div className="field add-format-dim">
            <label htmlFor="new-format-height">Height</label>
            <input
              id="new-format-height"
              className="text-input"
              type="number"
              inputMode="numeric"
              placeholder="1350"
              value={newH}
              min={64}
              max={8000}
              onChange={(event) => setNewH(event.target.value)}
            />
          </div>
          <button type="submit" className="btn btn-primary add-format-submit">
            <Plus size={14} aria-hidden="true" />
            Add format
          </button>
        </form>
        {formatError ? (
          <p className="inline-notice" role="alert">
            {formatError}
          </p>
        ) : (
          <p className="micro-hint">Custom formats use whole pixel dimensions from 64 to 8000. Built-in formats can be hidden but not deleted.</p>
        )}
      </section>

      {/* Palette */}
      <section className="studio-card" aria-labelledby="studio-palette-title">
        <div className="studio-card-head">
          <div>
            <h2 id="studio-palette-title">Palette</h2>
            <p>Define the six-role palettes and colors editors choose from. Roles drive the canvas background and text rules.</p>
          </div>
          <div className="studio-head-actions">
            <button type="button" className="btn btn-secondary btn-sm" onClick={addPalette} disabled={studio.palettes.length >= 12}>
              <Plus size={13} aria-hidden="true" />
              Add palette
            </button>
            <button
              type="button"
              className="btn btn-danger-ghost btn-sm"
              onClick={removePalette}
              disabled={studio.palettes.length <= 1}
            >
              <Trash2 size={13} aria-hidden="true" />
              Delete palette
            </button>
          </div>
        </div>

        <div className="palette-tabs" role="tablist" aria-label="Studio palettes">
          {studio.palettes.map((palette) => {
            const active = palette.id === activePalette?.id;
            return (
              <button
                key={palette.id}
                type="button"
                role="tab"
                aria-selected={active}
                className={`palette-tab ${active ? 'is-active' : ''}`}
                onClick={() => setActivePaletteId(palette.id)}
              >
                <span className="palette-tab-strip" aria-hidden="true">
                  {SWATCH_ORDER.map((role) => (
                    <span key={role} style={{ background: palette.colors[role] }} />
                  ))}
                </span>
                <span className="palette-tab-name">{palette.name}</span>
                {palette.id === studio.defaultPaletteId ? <span className="palette-tab-default">Default</span> : null}
              </button>
            );
          })}
        </div>

        {activePalette ? (
          <div className="palette-editor">
            <div className="palette-editor-main">
              <div className="palette-name-row">
                <div className="field">
                  <label htmlFor="palette-name">Palette name</label>
                  <input
                    id="palette-name"
                    className="text-input"
                    type="text"
                    maxLength={36}
                    value={activePalette.name}
                    onChange={(event) =>
                      updatePalette((palette) => ({ ...palette, name: event.target.value }))
                    }
                    onBlur={() => {
                      if (!activePalette.name.trim()) {
                        updatePalette((palette) => ({ ...palette, name: 'Untitled palette' }));
                      }
                    }}
                  />
                </div>
                <div className="field">
                  <label htmlFor="palette-note">Short note</label>
                  <input
                    id="palette-note"
                    className="text-input"
                    type="text"
                    maxLength={90}
                    placeholder="e.g. Warm studio neutrals"
                    value={activePalette.note}
                    onChange={(event) =>
                      updatePalette((palette) => ({ ...palette, note: event.target.value }))
                    }
                  />
                </div>
              </div>

              <div className="palette-colors">
                {COLOR_ROLES.map((role) => (
                  <div key={role} className="palette-color-row">
                    <span className="palette-role-dot" style={{ background: activePalette.colors[role] }} aria-hidden="true" />
                    <span className="palette-role-copy">
                      <span className="palette-role-name">{COLOR_ROLE_LABELS[role]}</span>
                      <span className="palette-role-note">{ROLE_NOTES[role]}</span>
                    </span>
                    <input
                      type="color"
                      className="color-picker"
                      aria-label={`${COLOR_ROLE_LABELS[role]} color picker`}
                      value={activePalette.colors[role]}
                      onChange={(event) => updatePaletteColor(role, event.target.value)}
                    />
                    <HexColorInput
                      value={activePalette.colors[role]}
                      label={COLOR_ROLE_LABELS[role]}
                      onCommit={(hex) => updatePaletteColor(role, hex)}
                    />
                  </div>
                ))}
              </div>
            </div>

            <div className="palette-editor-side">
              <div className="palette-preview-card" style={{ background: activePalette.colors[studio.defaultBackgroundRole] }}>
                <span
                  className="palette-preview-label"
                  style={{
                    color: activePalette.colors[studio.defaultBackgroundRole === 'ink' ? 'base' : 'ink'],
                    fontFamily: styleFontStack(studio.typography.title),
                    fontWeight: resolveStyleWeight(undefined, studio.typography.title),
                  }}
                >
                  {activePalette.name || 'Palette'}
                </span>
                <span className="palette-preview-swatches" aria-hidden="true">
                  {SWATCH_ORDER.map((role) => (
                    <span key={role} style={{ background: activePalette.colors[role] }} />
                  ))}
                </span>
                <span
                  className="palette-preview-bg-note"
                  style={{ color: activePalette.colors[studio.defaultBackgroundRole === 'ink' ? 'base' : 'ink'] }}
                >
                  Default background: {COLOR_ROLE_LABELS[studio.defaultBackgroundRole]}
                </span>
              </div>

              <div className="field">
                <div className="field-head">
                  <span className="field-label">Default canvas background</span>
                  <span className="field-hint">{COLOR_ROLE_LABELS[studio.defaultBackgroundRole]}</span>
                </div>
                <ColorSwatches
                  palette={activePalette}
                  value={studio.defaultBackgroundRole}
                  roles={COLOR_ROLES}
                  onChange={(role) => patch({ defaultBackgroundRole: role })}
                  groupLabel="Default canvas background role"
                />
                <p className="micro-hint">Editors can still pick any palette color as their canvas background.</p>
              </div>

              <button
                type="button"
                className="btn btn-secondary btn-sm palette-default-btn"
                onClick={() => patch({ defaultPaletteId: activePalette.id })}
                disabled={studio.defaultPaletteId === activePalette.id}
              >
                {studio.defaultPaletteId === activePalette.id ? (
                  <>
                    <Check size={13} aria-hidden="true" />
                    Default palette for new projects
                  </>
                ) : (
                  <>
                    <PaletteIcon size={13} aria-hidden="true" />
                    Use as default palette
                  </>
                )}
              </button>
            </div>
          </div>
        ) : null}
      </section>

      {/* Typography */}
      <section className="studio-card" aria-labelledby="studio-typography-title">
        <div className="studio-card-head">
          <div>
            <h2 id="studio-typography-title">Typography</h2>
            <p>
              Pick up to three text styles from the entire Fontsource library, then set each one&rsquo;s weights, default
              leading, and the font size and leading ranges editors may use.
            </p>
          </div>
          <span className="studio-pill">
            <TypeIcon size={12} aria-hidden="true" />
            {TEXT_ORDER.filter((kind) => studio.typography[kind].enabled).length} of 3 styles enabled
          </span>
        </div>

        <div className="style-grid">
          {TEXT_ORDER.map((kind) => {
            const style = studio.typography[kind];
            const label = styleLabel(kind);
            return (
              <article key={kind} className={`style-card ${style.enabled ? '' : 'is-off'}`} aria-label={`${label} style`}>
                <header className="style-card-head">
                  <div>
                    <span className="eyebrow">{kind === 'title' ? 'Display style' : kind === 'subtitle' ? 'Support style' : 'Eyebrow style'}</span>
                    <h3>{label}</h3>
                  </div>
                  <label className="style-enable">
                    <span>{style.enabled ? 'On' : 'Off'}</span>
                    <Switch
                      checked={style.enabled}
                      onChange={(enabled) => updateStyle(kind, { ...style, enabled })}
                      label={`Enable ${label} style`}
                    />
                  </label>
                </header>

                <button
                  type="button"
                  className="font-choice"
                  onClick={() => setPickerKind(kind)}
                  aria-label={`Change ${label} font, currently ${style.fontFamily}`}
                >
                  <span className="font-choice-main">
                    <span
                      className="font-choice-name"
                      style={{ fontFamily: styleFontStack(style), fontWeight: style.defaultWeight }}
                    >
                      {style.fontFamily}
                    </span>
                    <span className="font-choice-meta">
                      {CATEGORY_LABELS[style.fontCategory] ?? style.fontCategory} · {style.fontWeights.length}{' '}
                      {style.fontWeights.length === 1 ? 'weight' : 'weights'}
                    </span>
                  </span>
                  <span className="font-choice-change">
                    Change
                    <ChevronDown size={13} aria-hidden="true" />
                  </span>
                </button>

                <div
                  className={`style-sample ${kind === 'label' ? 'is-label' : ''}`}
                  style={{
                    fontFamily: styleFontStack(style),
                    fontWeight: style.defaultWeight,
                    lineHeight: resolveStyleLeading(undefined, style),
                  }}
                >
                  {STYLE_SAMPLES[kind]}
                </div>

                <div className="field">
                  <div className="field-head">
                    <span className="field-label">Font size range</span>
                    <span className="field-hint">px at 1080 short side</span>
                  </div>
                  <div className="style-metric-row">
                    <div className="style-metric-cell">
                      <span className="style-metric-label">Min</span>
                      <NumberInput
                        value={Math.round(style.minSize * STUDIO_REFERENCE_UNIT)}
                        min={SIZE_PX_MIN}
                        max={Math.round(style.maxSize * STUDIO_REFERENCE_UNIT)}
                        label={`${label} minimum font size`}
                        suffix="px"
                        onCommit={(px) => setStyleSize(kind, 'min', px)}
                      />
                    </div>
                    <div className="style-metric-cell">
                      <span className="style-metric-label">Max</span>
                      <NumberInput
                        value={Math.round(style.maxSize * STUDIO_REFERENCE_UNIT)}
                        min={Math.round(style.minSize * STUDIO_REFERENCE_UNIT)}
                        max={SIZE_PX_MAX}
                        label={`${label} maximum font size`}
                        suffix="px"
                        onCommit={(px) => setStyleSize(kind, 'max', px)}
                      />
                    </div>
                  </div>
                </div>

                <div className="field">
                  <div className="field-head">
                    <span className="field-label">Leading</span>
                    <span className="field-hint">line-height ×</span>
                  </div>
                  <div className="style-metric-row style-metric-row-three">
                    <div className="style-metric-cell">
                      <span className="style-metric-label">Default</span>
                      <DecimalInput
                        value={resolveStyleLeading(undefined, style)}
                        min={style.minLeading}
                        max={style.maxLeading}
                        step={0.01}
                        label={`${label} default leading`}
                        suffix="×"
                        onCommit={(value) => setStyleLeading(kind, 'default', value)}
                      />
                    </div>
                    <div className="style-metric-cell">
                      <span className="style-metric-label">Min</span>
                      <DecimalInput
                        value={style.minLeading}
                        min={MIN_LEADING}
                        max={style.maxLeading}
                        step={0.01}
                        label={`${label} minimum leading`}
                        suffix="×"
                        onCommit={(value) => setStyleLeading(kind, 'min', value)}
                      />
                    </div>
                    <div className="style-metric-cell">
                      <span className="style-metric-label">Max</span>
                      <DecimalInput
                        value={style.maxLeading}
                        min={style.minLeading}
                        max={MAX_LEADING}
                        step={0.01}
                        label={`${label} maximum leading`}
                        suffix="×"
                        onCommit={(value) => setStyleLeading(kind, 'max', value)}
                      />
                    </div>
                  </div>
                </div>

                <div className="field">
                  <div className="field-head">
                    <span className="field-label">Allowed weights</span>
                    <span className="field-hint">
                      {style.allowedWeights.length} of {style.fontWeights.length} allowed
                    </span>
                  </div>
                  <div className="weight-toggle-row" role="group" aria-label={`Allowed weights for ${label}`}>
                    {style.fontWeights.map((weight) => {
                      const active = style.allowedWeights.includes(weight);
                      return (
                        <button
                          key={weight}
                          type="button"
                          className={`weight-toggle ${active ? 'is-active' : ''}`}
                          style={{ fontFamily: styleFontStack(style), fontWeight: weight }}
                          aria-pressed={active}
                          title={active ? `Disallow weight ${weight}` : `Allow weight ${weight}`}
                          onClick={() => toggleAllowedWeight(kind, weight)}
                        >
                          {weight}
                        </button>
                      );
                    })}
                  </div>
                  {weightNotice[kind] ? (
                    <p className="inline-notice" role="alert">
                      {weightNotice[kind]}
                    </p>
                  ) : null}
                </div>

                <div className="field">
                  <div className="field-head">
                    <label htmlFor={`default-weight-${kind}`}>Default weight</label>
                    <span className="field-hint">Applied to new layers</span>
                  </div>
                  <select
                    id={`default-weight-${kind}`}
                    className="select-native"
                    value={style.defaultWeight}
                    onChange={(event) => updateStyle(kind, { ...style, defaultWeight: Number(event.target.value) })}
                  >
                    {style.allowedWeights.map((weight) => (
                      <option key={weight} value={weight}>
                        {weight}
                      </option>
                    ))}
                  </select>
                </div>
              </article>
            );
          })}
        </div>
        <p className="micro-hint">
          Editors choose from each style&rsquo;s allowed weights, font sizes and leading in the inspector. Families that ship
          with Brandy load from the bundle; any other Fontsource family streams from the Fontsource CDN and is cached by the
          browser. Font size bounds are shown in pixels at a 1080 px short side and scale with the chosen format.
        </p>
      </section>

      {pickerKind && pickerStyle ? (
        <FontsourcePicker
          value={pickerStyle}
          styleLabel={styleLabel(pickerKind)}
          sampleText={STYLE_SAMPLES[pickerKind]}
          onSelect={handleFontSelect}
          onClose={() => setPickerKind(null)}
        />
      ) : null}
    </div>
  );
}
