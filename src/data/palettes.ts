import type { PaletteDef } from '../types';

/**
 * Six curated palettes. Every palette carries exactly six coordinated colors,
 * mapped to semantic roles so the whole design re-themes in one click.
 */
export const PALETTES: PaletteDef[] = [
  {
    id: 'ember',
    name: 'Ember',
    note: 'Warm, late-night studio glow',
    dark: true,
    colors: {
      base: '#1A110F',
      surface: '#35231E',
      ink: '#FFF3E4',
      soft: '#D9BBA9',
      accent: '#FF6B3D',
      accent2: '#FFC857',
    },
  },
  {
    id: 'fjord',
    name: 'Fjord',
    note: 'Crisp Nordic blues',
    dark: false,
    colors: {
      base: '#F1F5FF',
      surface: '#D7E2FF',
      ink: '#10204A',
      soft: '#52648F',
      accent: '#2F5BFF',
      accent2: '#9FBEFF',
    },
  },
  {
    id: 'citrus',
    name: 'Citrus',
    note: 'Fresh market mornings',
    dark: false,
    colors: {
      base: '#F6F3E4',
      surface: '#DEE8C8',
      ink: '#16382A',
      soft: '#526E5D',
      accent: '#FF6B2C',
      accent2: '#FFD43B',
    },
  },
  {
    id: 'rosewater',
    name: 'Rosewater',
    note: 'Soft pink with apricot',
    dark: false,
    colors: {
      base: '#FFF0F1',
      surface: '#FFD7DE',
      ink: '#3A1622',
      soft: '#895765',
      accent: '#EF4E79',
      accent2: '#FFB56B',
    },
  },
  {
    id: 'editorial',
    name: 'Editorial',
    note: 'Ink and paper with vermilion',
    dark: false,
    colors: {
      base: '#F3F0E8',
      surface: '#E1DCD0',
      ink: '#141412',
      soft: '#646055',
      accent: '#E64B2E',
      accent2: '#B9B3A4',
    },
  },
  {
    id: 'midnight',
    name: 'Midnight',
    note: 'Electric violet after dark',
    dark: true,
    colors: {
      base: '#0A0F1F',
      surface: '#19223F',
      ink: '#F1F4FF',
      soft: '#98A5C9',
      accent: '#7B61FF',
      accent2: '#33E1C4',
    },
  },
];

export const PALETTE_BY_ID: Record<string, PaletteDef> = Object.fromEntries(PALETTES.map((p) => [p.id, p]));

export function getPalette(id: string): PaletteDef {
  return PALETTE_BY_ID[id] ?? PALETTES[0];
}

/** Visual order for the six-swatch strip. */
export const PALETTE_SWATCH_ORDER = ['base', 'ink', 'accent', 'accent2', 'surface', 'soft'] as const;
