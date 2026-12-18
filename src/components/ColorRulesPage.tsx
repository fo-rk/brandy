import { Check, Info, WandSparkles } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { autoColorRules } from '../data/studio';
import { COLOR_ROLE_LABELS, COLOR_ROLES } from '../types';
import type { ColorRole, ColorRules, StudioConfig } from '../types';
import { contrastRatio, contrastOn } from '../lib/color';

interface ColorRulesPageProps {
  studio: StudioConfig;
  onChange: (next: StudioConfig) => void;
}

const BACKGROUND_ORDER: ColorRole[] = ['base', 'surface', 'ink', 'soft', 'accent', 'accent2'];
const MIN_COMFORTABLE = 3;

export function ColorRulesPage({ studio, onChange }: ColorRulesPageProps) {
  const [previewPaletteId, setPreviewPaletteId] = useState(studio.defaultPaletteId);
  const [notice, setNotice] = useState<Partial<Record<ColorRole, string>>>({});

  useEffect(() => {
    if (!studio.palettes.some((palette) => palette.id === previewPaletteId)) {
      setPreviewPaletteId(studio.defaultPaletteId);
    }
  }, [studio.palettes, studio.defaultPaletteId, previewPaletteId]);

  const previewPalette = studio.palettes.find((palette) => palette.id === previewPaletteId) ?? studio.palettes[0];

  const totalAllowed = useMemo(
    () => COLOR_ROLES.reduce((sum, bg) => sum + (studio.colorRules[bg]?.length ?? 0), 0),
    [studio.colorRules],
  );

  const toggleRule = (bg: ColorRole, textRole: ColorRole) => {
    const current = studio.colorRules[bg] ?? [];
    const active = current.includes(textRole);
    if (active && current.length <= 1) {
      setNotice((prev) => ({ ...prev, [bg]: `Keep at least one text color available on ${COLOR_ROLE_LABELS[bg]} backgrounds.` }));
      return;
    }
    const nextList = active ? current.filter((role) => role !== textRole) : [...current, textRole];
    const nextRules: ColorRules = { ...studio.colorRules, [bg]: nextList };
    setNotice((prev) => ({ ...prev, [bg]: '' }));
    onChange({ ...studio, colorRules: nextRules });
  };

  const applyAutoRules = () => {
    if (!previewPalette) return;
    setNotice({});
    onChange({ ...studio, colorRules: autoColorRules(previewPalette, MIN_COMFORTABLE) });
  };

  return (
    <div className="designer-page">
      <div className="designer-page-head">
        <span className="eyebrow">Designer</span>
        <h1>Color rules</h1>
        <p>
          Decide which text colors editors can pick for each canvas background. Rules are attached to the palette&rsquo;s
          color roles, so they follow every palette and every edit made in Studio setup.
        </p>
      </div>

      <section className="studio-card rules-card" aria-labelledby="rules-title">
        <div className="studio-card-head">
          <div>
            <h2 id="rules-title">Text colors by background</h2>
            <p>
              For each background color, tick the text colors editors may use. Unchecked roles are hidden from the editor&rsquo;s
              color picker while that background is selected.
            </p>
          </div>
          <span className="studio-pill">{totalAllowed} allowed combinations</span>
        </div>

        <div className="rules-toolbar">
          <div className="field rules-preview-field">
            <label htmlFor="rules-preview-palette">Preview colors from</label>
            <select
              id="rules-preview-palette"
              className="select-native"
              value={previewPalette?.id ?? ''}
              onChange={(event) => setPreviewPaletteId(event.target.value)}
            >
              {studio.palettes.map((palette) => (
                <option key={palette.id} value={palette.id}>
                  {palette.name}
                  {palette.id === studio.defaultPaletteId ? ' (default)' : ''}
                </option>
              ))}
            </select>
          </div>
          <button type="button" className="btn btn-secondary btn-sm rules-auto-btn" onClick={applyAutoRules}>
            <WandSparkles size={13} aria-hidden="true" />
            Auto-select from contrast
          </button>
        </div>
        <p className="micro-hint rules-legend">
          <Info size={12} aria-hidden="true" />
          <span>
            Contrast ratios are measured against the preview palette. Combinations below {MIN_COMFORTABLE}:1 are marked{' '}
            <span className="low-contrast-tag">Low</span>; you can still allow them for large display text.
          </span>
        </p>

        <div className="rule-list">
          {BACKGROUND_ORDER.map((bgRole) => {
            const allowed = studio.colorRules[bgRole] ?? [];
            const bgHex = previewPalette.colors[bgRole];
            const sampleText = previewPalette.colors[allowed[0] ?? (bgRole === 'ink' ? 'base' : 'ink')];
            const bgLabel = COLOR_ROLE_LABELS[bgRole];
            return (
              <div key={bgRole} className="rule-row">
                <div className="rule-bg">
                  <div className="rule-bg-sample" style={{ background: bgHex }}>
                    <span style={{ color: sampleText }}>Aa</span>
                  </div>
                  <div className="rule-bg-copy">
                    <span className="rule-bg-title">
                      On {bgLabel}
                      <span className="rule-bg-swatch" style={{ background: bgHex }} aria-hidden="true" />
                    </span>
                    <span className="rule-bg-meta mono">{bgHex.toUpperCase()}</span>
                    <span className="rule-bg-count">
                      {allowed.length} of {COLOR_ROLES.length - 1} text colors allowed
                    </span>
                  </div>
                </div>

                <div className="rule-options" role="group" aria-label={`Text colors allowed on ${bgLabel} backgrounds`}>
                  {COLOR_ROLES.filter((role) => role !== bgRole).map((textRole) => {
                    const active = allowed.includes(textRole);
                    const hex = previewPalette.colors[textRole];
                    const ratio = contrastRatio(bgHex, hex);
                    const low = ratio < MIN_COMFORTABLE;
                    return (
                      <button
                        key={textRole}
                        type="button"
                        className={`rule-option ${active ? 'is-allowed' : ''}`}
                        style={{ background: bgHex, color: hex }}
                        aria-pressed={active}
                        aria-label={`Allow ${COLOR_ROLE_LABELS[textRole]} text on ${bgLabel} background`}
                        title={
                          active
                            ? `Allowed · contrast ${ratio.toFixed(1)}:1 — click to disallow`
                            : `Not allowed · contrast ${ratio.toFixed(1)}:1 — click to allow`
                        }
                        onClick={() => toggleRule(bgRole, textRole)}
                      >
                        <span className="rule-option-top">
                          <span className="rule-option-sample" style={{ color: hex }} aria-hidden="true">
                            Ag
                          </span>
                          <span
                            className="rule-option-check"
                            aria-hidden="true"
                            style={{
                              borderColor: hex,
                              background: active ? hex : 'transparent',
                              color: active ? contrastOn(hex) : 'transparent',
                            }}
                          >
                            {active ? <Check size={12} strokeWidth={3} /> : null}
                          </span>
                        </span>
                        <span className="rule-option-footer">
                          <span className="rule-option-name">{COLOR_ROLE_LABELS[textRole]}</span>
                          <span className="rule-option-meta mono">
                            {ratio.toFixed(1)}:1 {low ? <span className="low-contrast-tag">Low</span> : null}
                          </span>
                        </span>
                      </button>
                    );
                  })}
                </div>
                {notice[bgRole] ? (
                  <p className="inline-notice rule-notice" role="alert">
                    {notice[bgRole]}
                  </p>
                ) : null}
              </div>
            );
          })}
        </div>
      </section>

      <section className="studio-card rules-help" aria-labelledby="rules-help-title">
        <div className="studio-card-head">
          <div>
            <h2 id="rules-help-title">How this reaches the editor</h2>
            <p>Three rules keep text choices predictable on the canvas.</p>
          </div>
        </div>
        <ol className="rules-steps">
          <li>
            <strong>Background first.</strong> Editors choose any palette color as the canvas background in the Palette section.
          </li>
          <li>
            <strong>Colors adapt.</strong> The text color picker only shows the roles you allow for that background, and existing
            text using a removed color snaps to the first allowed option.
          </li>
          <li>
            <strong>Roles, not hex codes.</strong> Rules reference Base, Ink, Soft, Accent, Accent 2 and Surface, so they stay
            attached when you edit palette colors or add new palettes in Studio setup.
          </li>
        </ol>
      </section>
    </div>
  );
}
