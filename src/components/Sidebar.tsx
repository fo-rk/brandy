import {
  AlignCenter,
  AlignLeft,
  AlignRight,
  Check,
  Copy,
  Crop,
  Frame,
  ImagePlus,
  LoaderCircle,
  Moon,
  RefreshCw,
  RotateCcw,
  SlidersHorizontal,
  Sun,
  Tag,
  Trash2,
  Type,
  X,
} from 'lucide-react';
import { useEffect, useRef } from 'react';
import { resolveStyleLeading, resolveStyleWeight, styleFontStack } from '../data/fonts';
import { SWATCH_ORDER, getEnabledFormats } from '../data/studio';
import { COLOR_ROLE_LABELS, COLOR_ROLES, TEXT_KIND_LABELS } from '../types';
import type {
  Align,
  AssetInfo,
  ColorRole,
  Doc,
  FormatDef,
  GridConfig,
  ImageElement,
  PaletteDef,
  StudioConfig,
  TextElement,
  TextKind,
  TypographyConfig,
} from '../types';
import type { CSSProperties } from 'react';
import { ASSET_ACCEPT, ASSET_DRAG_MIME } from '../lib/assets';
import { IMAGE_MAX_WIDTH, IMAGE_MIN_WIDTH, formatCoord } from '../lib/model';
import { useMediaQuery } from '../lib/useMediaQuery';
import { BrandLogo, ColorSwatches, ElementIcon, RangeField } from './controls';

export type ElementPatch = Partial<Omit<TextElement, 'id' | 'kind'>> & Partial<Omit<ImageElement, 'id' | 'kind'>>;

export type AssetsState = 'loading' | 'ready' | 'error';

interface SidebarProps {
  doc: Doc;
  format: FormatDef;
  palette: PaletteDef;
  studio: StudioConfig;
  allowedTextColors: ColorRole[];
  selectedId: string | null;
  open: boolean;
  theme: 'light' | 'dark';
  assets: AssetInfo[];
  assetsState: AssetsState;
  assetsError: string | null;
  assetBusy: boolean;
  onClose: () => void;
  onToggleTheme: () => void;
  onProjectName: (value: string) => void;
  onSelect: (id: string | null) => void;
  onFormat: (id: string) => void;
  onPalette: (id: string) => void;
  onBackgroundRole: (role: ColorRole) => void;
  onAddText: (kind: TextKind) => void;
  onPatchElement: (id: string, patch: ElementPatch, key?: string) => void;
  onDeleteElement: (id: string) => void;
  onDuplicateElement: (id: string) => void;
  onOpenCrop: (elementId: string) => void;
  onReset: () => void;
  onRefreshAssets: () => void;
  onUploadFiles: (files: File[]) => void;
  onAddAsset: (assetId: string) => void;
  onDeleteAsset: (assetId: string) => void;
  onNavigate: (path: string) => void;
}

function SectionHead({ title, hint }: { title: string; hint?: string }) {
  return (
    <div className="section-head">
      <h2>{title}</h2>
      {hint ? <span>{hint}</span> : null}
    </div>
  );
}

function ratioShapeStyle(format: FormatDef): CSSProperties {
  const max = 20;
  if (format.w >= format.h) {
    return { width: `${max}px`, height: `${Math.max(8, (max * format.h) / format.w)}px` };
  }
  return { width: `${Math.max(8, (max * format.w) / format.h)}px`, height: `${max}px` };
}

const ALIGN_OPTIONS: Array<{ value: Align; label: string; icon: typeof AlignLeft }> = [
  { value: 'left', label: 'Align left', icon: AlignLeft },
  { value: 'center', label: 'Align center', icon: AlignCenter },
  { value: 'right', label: 'Align right', icon: AlignRight },
];

const TEXT_ORDER: TextKind[] = ['title', 'subtitle', 'label'];

const TEXT_DEFAULT: Record<TextKind, string> = {
  title: 'Your headline',
  subtitle: 'Supporting line',
  label: 'Label',
};

const TEXT_ICON: Record<TextKind, typeof Type> = {
  title: Type,
  subtitle: AlignLeft,
  label: Tag,
};

function sizeStep(min: number, max: number, kind: TextKind): number {
  const preferred = kind === 'title' ? 0.002 : kind === 'subtitle' ? 0.001 : 0.0005;
  const span = Math.max(0.0001, max - min);
  return Math.min(preferred, Math.max(0.0001, Math.round((span / 100) * 10000) / 10000));
}

function SelectionPanel({
  el,
  unit,
  palette,
  grid,
  typography,
  allowedTextColors,
  onPatch,
  onSelect,
  onDelete,
  onDuplicate,
  onOpenCrop,
}: {
  el: TextElement | ImageElement;
  unit: number;
  palette: PaletteDef;
  grid: GridConfig;
  typography: TypographyConfig;
  allowedTextColors: ColorRole[];
  onPatch: (patch: ElementPatch, key?: string) => void;
  onSelect: (id: string | null) => void;
  onDelete: () => void;
  onDuplicate: () => void;
  onOpenCrop: () => void;
}) {
  const isImage = el.kind === 'image';
  const title = isImage ? 'Image' : TEXT_KIND_LABELS[el.kind];
  const radiusPct = el.kind === 'image' ? Math.round(el.radius * 100) : 0;
  const style = el.kind === 'image' ? null : typography[el.kind];
  const bounds = style ? { min: style.minSize, max: style.maxSize, step: sizeStep(style.minSize, style.maxSize, el.kind as TextKind) } : null;
  const currentWeight = el.kind !== 'image' && style ? resolveStyleWeight(el.weight, style) : 0;
  const currentLeading = el.kind !== 'image' && style ? resolveStyleLeading(el.leading, style) : 0;
  const currentSize = el.kind !== 'image' && style ? Math.min(style.maxSize, Math.max(style.minSize, el.size)) : 0;
  const kindLabel = el.kind === 'image' ? '' : TEXT_KIND_LABELS[el.kind];
  const effectiveColor: ColorRole =
    el.kind === 'image'
      ? 'ink'
      : allowedTextColors.includes(el.color)
        ? el.color
        : (allowedTextColors[0] ?? el.color);

  return (
    <div className="selection-card" aria-label="Selected element options">
      <div className="selection-head">
        <div className="selection-id">
          <span className="selection-icon">
            <ElementIcon element={el} size={14} />
          </span>
          <div className="selection-titles">
            <strong>{title}</strong>
            <span className="coord-chip" title={isImage ? 'Center position in grid units' : 'Position in grid units'}>
              X {formatCoord(el.x)} · Y {formatCoord(el.y)}
              {isImage ? ` · ${el.name}` : ''}
            </span>
          </div>
        </div>
        <button
          type="button"
          className="icon-btn icon-btn-sm"
          onClick={() => onSelect(null)}
          aria-label="Deselect element"
          title="Deselect (Esc)"
        >
          <X size={14} />
        </button>
      </div>

      {el.kind === 'image' ? (
        <>
          <div className="field">
            <div className="field-head">
              <span className="field-label">Transform</span>
              <span className="field-hint">Moves and rotation preview live</span>
            </div>
            <RangeField
              id="image-rotation"
              label="Rotation"
              value={el.rotation}
              min={-180}
              max={180}
              step={1}
              valueLabel={`${Math.round(el.rotation)}°`}
              onChange={(value) => onPatch({ rotation: value }, `rotation:${el.id}`)}
            />
            <div className="rotate-presets" role="group" aria-label="Rotation presets">
              {[0, 90, 180, -90].map((degree) => {
                const active = Math.round(el.rotation) === degree;
                return (
                  <button
                    key={degree}
                    type="button"
                    className={`mini-chip ${active ? 'is-active' : ''}`}
                    aria-pressed={active}
                    onClick={() => onPatch({ rotation: degree }, `rotation-preset:${el.id}`)}
                  >
                    {degree === -90 ? '−90°' : `${degree}°`}
                  </button>
                );
              })}
            </div>
            <RangeField
              id="image-radius"
              label="Corner rounding"
              value={radiusPct}
              min={0}
              max={100}
              step={1}
              valueLabel={el.radius >= 0.999 ? 'Circle' : `${radiusPct}%`}
              onChange={(value) => onPatch({ radius: value / 100 }, `radius:${el.id}`)}
            />
            <RangeField
              id="image-size"
              label="Size"
              value={Math.min(IMAGE_MAX_WIDTH, Math.max(IMAGE_MIN_WIDTH, el.width))}
              min={IMAGE_MIN_WIDTH}
              max={IMAGE_MAX_WIDTH}
              step={0.005}
              valueLabel={`${Math.round(el.width * unit)} px`}
              onChange={(value) => onPatch({ width: value }, `width:${el.id}`)}
            />
          </div>
          <div className="field">
            <div className="field-head">
              <span className="field-label">Crop</span>
              <span className="field-hint">
                {Math.round(el.crop.w * 100)}% × {Math.round(el.crop.h * 100)}% of source
              </span>
            </div>
            <button type="button" className="btn btn-secondary btn-sm crop-open-btn" onClick={onOpenCrop}>
              <Crop size={13} aria-hidden="true" />
              Crop image
            </button>
            <p className="micro-hint">Tip: double-click the image on the canvas to crop it. Slide rounding to 100% for a circle.</p>
          </div>
        </>
      ) : (
        <>
          <div className="field">
            <div className="field-head">
              <label htmlFor="element-text">Text</label>
              <span className="field-hint">{el.text.length} chars</span>
            </div>
            {el.kind === 'label' ? (
              <input
                id="element-text"
                className="text-input"
                type="text"
                value={el.text}
                maxLength={60}
                spellCheck={false}
                placeholder={TEXT_DEFAULT.label}
                onChange={(event) => onPatch({ text: event.target.value }, `text:${el.id}`)}
                onBlur={(event) => {
                  if (!event.target.value.trim()) onPatch({ text: TEXT_DEFAULT.label });
                }}
              />
            ) : (
              <textarea
                id="element-text"
                className="text-input text-area"
                rows={2}
                value={el.text}
                maxLength={180}
                spellCheck={false}
                placeholder={TEXT_DEFAULT[el.kind]}
                onChange={(event) => onPatch({ text: event.target.value }, `text:${el.id}`)}
                onBlur={(event) => {
                  if (!event.target.value.trim()) onPatch({ text: TEXT_DEFAULT[el.kind] });
                }}
              />
            )}
          </div>

          {style ? (
            <div className="field">
              <div className="field-head">
                <span className="field-label">Weight</span>
                <span className="field-hint" style={{ fontFamily: styleFontStack(style), fontWeight: currentWeight }}>
                  {style.fontFamily}
                </span>
              </div>
              <div className="weight-chips" role="group" aria-label={`Allowed weights for ${kindLabel}`}>
                {style.allowedWeights.map((weight) => {
                  const active = currentWeight === weight;
                  return (
                    <button
                      key={weight}
                      type="button"
                      className={`mini-chip ${active ? 'is-active' : ''}`}
                      style={{ fontFamily: styleFontStack(style), fontWeight: weight }}
                      aria-pressed={active}
                      onClick={() => onPatch({ weight }, `weight:${el.id}`)}
                    >
                      {weight}
                    </button>
                  );
                })}
              </div>
            </div>
          ) : null}

          <RangeField
            id="element-size"
            label="Size"
            value={currentSize}
            min={bounds!.min}
            max={bounds!.max}
            step={bounds!.step}
            valueLabel={`${Math.round(currentSize * unit)} px`}
            onChange={(value) => onPatch({ size: value }, `size:${el.id}`)}
          />

          {style ? (
            <RangeField
              id="element-leading"
              label="Leading"
              value={currentLeading}
              min={style.minLeading}
              max={style.maxLeading}
              step={0.01}
              valueLabel={`${currentLeading.toFixed(2)}×`}
              onChange={(value) => onPatch({ leading: value }, `leading:${el.id}`)}
            />
          ) : null}

          <RangeField
            id="element-width"
            label="Width"
            value={el.width}
            min={1}
            max={grid.cols}
            step={1}
            valueLabel={`${Math.round(el.width)} / ${grid.cols} cols`}
            onChange={(value) => onPatch({ width: value }, `width:${el.id}`)}
          />

          <div className="field">
            <div className="field-head">
              <span className="field-label">Color</span>
              <span className="field-hint">
                {COLOR_ROLE_LABELS[effectiveColor]} · {palette.colors[effectiveColor].toUpperCase()}
              </span>
            </div>
            <ColorSwatches
              palette={palette}
              value={effectiveColor}
              roles={allowedTextColors}
              onChange={(color: ColorRole) => onPatch({ color })}
              groupLabel="Allowed text colors for this background"
            />
            <p className="micro-hint">Colors available here follow the studio rules for the current canvas background.</p>
          </div>

          <div className="field">
            <span className="field-label">Alignment</span>
            <div className="seg" role="group" aria-label="Text alignment">
              {ALIGN_OPTIONS.map(({ value, label, icon: Icon }) => (
                <button
                  key={value}
                  type="button"
                  className={`seg-btn ${el.align === value ? 'is-active' : ''}`}
                  aria-pressed={el.align === value}
                  aria-label={label}
                  title={label}
                  onClick={() => onPatch({ align: value }, `align:${el.id}`)}
                >
                  <Icon size={14} />
                </button>
              ))}
            </div>
          </div>
        </>
      )}

      <div className="selection-actions">
        <button type="button" className="btn btn-secondary btn-sm" onClick={onDuplicate} title="Duplicate (⌘D)">
          <Copy size={13} aria-hidden="true" />
          Duplicate
        </button>
        <button type="button" className="btn btn-danger-ghost btn-sm" onClick={onDelete} title="Delete (⌫)">
          <Trash2 size={13} aria-hidden="true" />
          Delete
        </button>
      </div>
    </div>
  );
}

export function Sidebar({
  doc,
  format,
  palette,
  studio,
  allowedTextColors,
  selectedId,
  open,
  theme,
  assets,
  assetsState,
  assetsError,
  assetBusy,
  onClose,
  onToggleTheme,
  onProjectName,
  onSelect,
  onFormat,
  onPalette,
  onBackgroundRole,
  onAddText,
  onPatchElement,
  onDeleteElement,
  onDuplicateElement,
  onOpenCrop,
  onReset,
  onRefreshAssets,
  onUploadFiles,
  onAddAsset,
  onDeleteAsset,
  onNavigate,
}: SidebarProps) {
  const scrollRef = useRef<HTMLDivElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const isMobile = useMediaQuery('(max-width: 980px)');
  const selected = selectedId ? doc.elements.find((el) => el.id === selectedId) ?? null : null;
  const unit = Math.min(format.w, format.h);
  const grid = studio.grid;
  const backgroundHex = palette.colors[doc.bgRole] ?? palette.colors.base;
  const enabledFormats = getEnabledFormats(studio);
  const enabledKinds = TEXT_ORDER.filter((kind) => studio.typography[kind].enabled);

  useEffect(() => {
    if (!selectedId) return;
    const node = scrollRef.current;
    if (!node) return;
    node.scrollTo({ top: 0, behavior: 'smooth' });
  }, [selectedId]);

  const inactive = isMobile && !open;

  const handleFileInput = (files: FileList | null) => {
    if (!files || !files.length) return;
    onUploadFiles(Array.from(files));
  };

  return (
    <>
      {open ? <div className="sidebar-scrim" onClick={onClose} aria-hidden="true" /> : null}
      <aside
        id="options-sidebar"
        className={`sidebar ${open ? 'is-open' : ''}`}
        aria-label="Design options"
        aria-hidden={inactive}
        inert={inactive}
      >
        <header className="sidebar-head">
          <div className="brand">
            <BrandLogo brand={studio.brand} size={28} />
            <span className="brand-name">{studio.brand.name}</span>
            <span className="brand-badge">Studio</span>
          </div>
          <div className="head-actions">
            <button
              type="button"
              className="icon-btn"
              onClick={onToggleTheme}
              aria-label={theme === 'dark' ? 'Switch to light interface' : 'Switch to dark interface'}
              title={theme === 'dark' ? 'Light interface' : 'Dark interface'}
            >
              {theme === 'dark' ? <Sun size={16} /> : <Moon size={16} />}
            </button>
            <button
              type="button"
              className="icon-btn sidebar-close"
              onClick={onClose}
              aria-label="Close options"
              title="Close options"
            >
              <X size={17} />
            </button>
          </div>
        </header>

        <div className="project-card">
          <span className="project-icon" aria-hidden="true">
            <Frame size={15} />
          </span>
          <div className="project-info">
            <label className="eyebrow" htmlFor="project-name">
              Project
            </label>
            <input
              id="project-name"
              className="project-name"
              type="text"
              value={doc.name}
              maxLength={40}
              spellCheck={false}
              autoComplete="off"
              placeholder="Untitled design"
              onChange={(event) => onProjectName(event.target.value)}
              onBlur={() => {
                if (!doc.name.trim()) onProjectName('Untitled design');
              }}
              onKeyDown={(event) => {
                if (event.key === 'Enter') event.currentTarget.blur();
              }}
            />
          </div>
          <span className="save-check" title="Saved in this browser" aria-label="Saved in this browser">
            <Check size={12} strokeWidth={2.5} aria-hidden="true" />
          </span>
        </div>

        <div className="sidebar-scroll" ref={scrollRef}>
          {selected ? (
            <SelectionPanel
              el={selected}
              unit={unit}
              palette={palette}
              grid={grid}
              typography={studio.typography}
              allowedTextColors={allowedTextColors}
              onPatch={(patch, key) => onPatchElement(selected.id, patch, key)}
              onSelect={onSelect}
              onDelete={() => onDeleteElement(selected.id)}
              onDuplicate={() => onDuplicateElement(selected.id)}
              onOpenCrop={() => onOpenCrop(selected.id)}
            />
          ) : null}

          <section className="section">
            <SectionHead title="Format" hint={`${format.ratio} · ${format.w}×${format.h}`} />
            <div className="format-grid">
              {enabledFormats.map((item) => {
                const active = item.id === format.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    className={`format-tile ${active ? 'is-active' : ''}`}
                    aria-pressed={active}
                    title={`${item.name} · ${item.w} × ${item.h} px`}
                    onClick={() => onFormat(item.id)}
                  >
                    <span className="ratio-box" aria-hidden="true">
                      <span className="ratio-shape" style={ratioShapeStyle(item)} />
                    </span>
                    <span className="format-copy">
                      <span className="format-name">{item.short}</span>
                      <span className="format-dims">
                        {item.w}×{item.h}
                      </span>
                    </span>
                  </button>
                );
              })}
            </div>
          </section>

          <section className="section">
            <SectionHead title="Palette" hint="6 colors" />
            <div className="palette-grid">
              {studio.palettes.map((item) => {
                const active = item.id === palette.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    className={`palette-tile ${active ? 'is-active' : ''}`}
                    aria-pressed={active}
                    title={`${item.name}${item.note ? ` — ${item.note}` : ''}`}
                    onClick={() => onPalette(item.id)}
                  >
                    <span className="palette-strip" aria-hidden="true">
                      {SWATCH_ORDER.map((role) => (
                        <span key={role} style={{ background: item.colors[role] }} />
                      ))}
                    </span>
                    <span className="palette-meta">
                      <span className="palette-name">{item.name}</span>
                      {active ? <Check size={12} strokeWidth={2.5} aria-hidden="true" /> : null}
                    </span>
                  </button>
                );
              })}
            </div>
            <div className="field bg-field">
              <div className="field-head">
                <span className="field-label">Canvas background</span>
                <span className="field-hint">
                  {COLOR_ROLE_LABELS[doc.bgRole] ?? 'Base'} · {backgroundHex.toUpperCase()}
                </span>
              </div>
              <ColorSwatches
                palette={palette}
                value={doc.bgRole}
                roles={COLOR_ROLES}
                onChange={onBackgroundRole}
                groupLabel="Canvas background color from the selected palette"
              />
              <p className="micro-hint">Any color from the selected palette. Text color choices update with it.</p>
            </div>
          </section>

          <section className="section">
            <SectionHead title="Typography" hint="Studio styles" />
            <div className="type-summary">
              {TEXT_ORDER.map((kind) => {
                const style = studio.typography[kind];
                const Icon = TEXT_ICON[kind];
                return (
                  <div key={kind} className={`type-style-card ${style.enabled ? '' : 'is-disabled'}`}>
                    <div className="type-style-top">
                      <span className="type-style-kind">
                        <Icon size={12} aria-hidden="true" />
                        {TEXT_KIND_LABELS[kind]}
                      </span>
                      <span className="type-style-meta">
                        {style.enabled ? `${style.allowedWeights.join(' · ')}` : 'Disabled'}
                      </span>
                    </div>
                    <span
                      className="type-style-name"
                      style={{ fontFamily: styleFontStack(style), fontWeight: resolveStyleWeight(undefined, style) }}
                    >
                      {style.fontFamily}
                    </span>
                  </div>
                );
              })}
            </div>
            <button type="button" className="link-btn" onClick={() => onNavigate('/edit')}>
              <SlidersHorizontal size={12} aria-hidden="true" />
              Fonts, weights & styles in Studio setup
            </button>
          </section>

          <section className="section">
            <SectionHead
              title="Assets"
              hint={assetBusy ? 'Uploading…' : assetsState === 'error' ? 'Unavailable' : `${assets.length} in R2`}
            />
            <input
              ref={fileInputRef}
              type="file"
              className="visually-hidden"
              accept={ASSET_ACCEPT}
              multiple
              tabIndex={-1}
              aria-hidden="true"
              onChange={(event) => {
                handleFileInput(event.currentTarget.files);
                event.currentTarget.value = '';
              }}
            />
            <button
              type="button"
              className={`asset-upload ${assetBusy ? 'is-busy' : ''}`}
              onClick={() => fileInputRef.current?.click()}
              disabled={assetBusy}
            >
              {assetBusy ? (
                <LoaderCircle size={18} className="spin" aria-hidden="true" />
              ) : (
                <ImagePlus size={18} aria-hidden="true" />
              )}
              <span className="asset-upload-copy">
                <strong>{assetBusy ? 'Uploading image…' : 'Upload image'}</strong>
                <span>or drop files onto the canvas</span>
              </span>
            </button>

            {assetsState === 'error' ? (
              <div className="asset-error" role="alert">
                <span>{assetsError || 'Could not load the library.'}</span>
                <button type="button" className="btn btn-secondary btn-sm" onClick={onRefreshAssets}>
                  <RefreshCw size={12} aria-hidden="true" />
                  Retry
                </button>
              </div>
            ) : null}
            {assetsState === 'loading' ? (
              <p className="asset-empty">
                <LoaderCircle size={13} className="spin" aria-hidden="true" /> Loading library…
              </p>
            ) : null}
            {assetsState === 'ready' && assets.length === 0 ? (
              <p className="asset-empty">No assets yet. PNG, JPG, WebP, GIF, AVIF or SVG up to 8 MB.</p>
            ) : null}
            {assets.length > 0 ? (
              <ul className="asset-grid" aria-label="Asset library">
                {assets.map((asset) => (
                  <li key={asset.id} className="asset-item">
                    <button
                      type="button"
                      className="asset-tile"
                      draggable
                      title={`Add ${asset.name} to canvas`}
                      aria-label={`Add ${asset.name} to canvas`}
                      onDragStart={(event) => {
                        event.dataTransfer.setData(ASSET_DRAG_MIME, asset.id);
                        event.dataTransfer.setData('text/plain', asset.id);
                        event.dataTransfer.effectAllowed = 'copy';
                      }}
                      onClick={() => onAddAsset(asset.id)}
                    >
                      <span className="asset-thumb">
                        <img src={asset.url} alt="" loading="lazy" draggable={false} />
                      </span>
                      <span className="asset-name">{asset.name}</span>
                    </button>
                    <button
                      type="button"
                      className="asset-delete"
                      onClick={() => onDeleteAsset(asset.id)}
                      title={`Delete ${asset.name} from the library`}
                      aria-label={`Delete ${asset.name} from the library`}
                    >
                      <Trash2 size={12} aria-hidden="true" />
                    </button>
                  </li>
                ))}
              </ul>
            ) : null}
            {assets.length > 0 ? (
              <p className="micro-hint">Click an asset to add it, or drag it onto the canvas. Dropping a file anywhere uploads it to R2.</p>
            ) : null}
          </section>

          <section className="section">
            <SectionHead title="Add element" />
            {enabledKinds.length ? (
              <div
                className="add-row"
                style={{ gridTemplateColumns: `repeat(${enabledKinds.length}, minmax(0, 1fr))` }}
              >
                {enabledKinds.map((kind) => {
                  const Icon = TEXT_ICON[kind];
                  return (
                    <button key={kind} type="button" className="add-btn" onClick={() => onAddText(kind)}>
                      <Icon size={13} aria-hidden="true" />
                      {TEXT_KIND_LABELS[kind]}
                    </button>
                  );
                })}
              </div>
            ) : (
              <p className="layers-empty">All text styles are disabled. Enable styles in Studio setup.</p>
            )}
          </section>
        </div>

        <footer className="sidebar-foot">
          <div className="save-card">
            <span className="status-dot" aria-hidden="true" />
            <div className="save-copy">
              <strong>Saved locally</strong>
              <span>Autosaves in this browser</span>
            </div>
          </div>
          <button
            type="button"
            className="icon-btn icon-btn-bordered"
            onClick={() => onNavigate('/edit')}
            aria-label="Open Studio setup"
            title="Studio setup (/edit)"
          >
            <SlidersHorizontal size={15} />
          </button>
          <button
            type="button"
            className="icon-btn icon-btn-bordered"
            onClick={onReset}
            aria-label="Restore sample project"
            title="Restore sample project"
          >
            <RotateCcw size={15} />
          </button>
        </footer>
      </aside>
    </>
  );
}
