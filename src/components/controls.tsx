import { AlignLeft, Check, Image as ImageIcon, Tag, Type } from 'lucide-react';
import type { CSSProperties } from 'react';
import { COLOR_ROLE_LABELS, COLOR_ROLES } from '../types';
import type { BrandConfig, ColorRole, DesignElement, PaletteDef } from '../types';
import { clamp, contrastOn } from '../lib/color';

export function LogoMark({ size = 28 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 28 28" aria-hidden="true" className="logo-mark">
      <rect width="28" height="28" rx="8" fill="currentColor" />
      <path
        d="M8.5 8.5h4M8.5 8.5v4M19.5 8.5h-4M19.5 8.5v4M8.5 19.5h4M8.5 19.5v-4M19.5 19.5h-4M19.5 19.5v-4"
        stroke="var(--logo-ink)"
        strokeWidth="2"
        strokeLinecap="round"
        fill="none"
      />
      <circle cx="14" cy="14" r="1.5" fill="var(--logo-ink)" />
    </svg>
  );
}

/** Custom uploaded studio icon, falling back to the Brandy mark. */
export function BrandLogo({ brand, size = 28 }: { brand: Pick<BrandConfig, 'name' | 'icon'>; size?: number }) {
  if (brand.icon) {
    return (
      <img
        src={brand.icon}
        alt=""
        width={size}
        height={size}
        className="brand-logo-img"
        style={{ width: size, height: size }}
        draggable={false}
      />
    );
  }
  return <LogoMark size={size} />;
}

export function ElementIcon({ element, size = 13 }: { element: DesignElement; size?: number }) {
  if (element.kind === 'title') return <Type size={size} />;
  if (element.kind === 'subtitle') return <AlignLeft size={size} />;
  if (element.kind === 'label') return <Tag size={size} />;
  if (element.kind === 'image') return <ImageIcon size={size} />;
  return <Type size={size} />;
}

export function Switch({
  checked,
  onChange,
  label,
  disabled = false,
}: {
  checked: boolean;
  onChange: (value: boolean) => void;
  label: string;
  disabled?: boolean;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      className={`switch ${checked ? 'is-on' : ''}`}
      onClick={() => onChange(!checked)}
      disabled={disabled}
    >
      <span className="switch-thumb" />
    </button>
  );
}

interface RangeFieldProps {
  id: string;
  label: string;
  value: number;
  min: number;
  max: number;
  step: number;
  valueLabel: string;
  onChange: (value: number) => void;
}

export function RangeField({ id, label, value, min, max, step, valueLabel, onChange }: RangeFieldProps) {
  const pct = clamp(((value - min) / (max - min)) * 100, 0, 100);
  return (
    <div className="field">
      <div className="field-head">
        <label htmlFor={id}>{label}</label>
        <span className="field-value">{valueLabel}</span>
      </div>
      <input
        id={id}
        className="range"
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        style={{ '--pct': `${pct}%` } as CSSProperties}
        onChange={(event) => onChange(Number(event.target.value))}
      />
    </div>
  );
}

export function ColorSwatches({
  palette,
  value,
  onChange,
  roles = COLOR_ROLES,
  groupLabel = 'Color from the project palette',
}: {
  palette: PaletteDef;
  value: ColorRole;
  onChange: (role: ColorRole) => void;
  roles?: ColorRole[];
  groupLabel?: string;
}) {
  return (
    <div className="swatches" role="group" aria-label={groupLabel}>
      {roles.map((role) => {
        const hex = palette.colors[role];
        const active = value === role;
        return (
          <button
            key={role}
            type="button"
            className={`swatch ${active ? 'is-active' : ''}`}
            style={{ background: hex }}
            onClick={() => onChange(role)}
            aria-label={`${COLOR_ROLE_LABELS[role]} ${hex}`}
            aria-pressed={active}
            title={`${COLOR_ROLE_LABELS[role]} · ${hex}`}
          >
            {active ? <Check size={13} strokeWidth={3} color={contrastOn(hex)} aria-hidden="true" /> : null}
          </button>
        );
      })}
    </div>
  );
}


