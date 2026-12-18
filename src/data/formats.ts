import type { FormatDef } from '../types';

export const FORMATS: FormatDef[] = [
  { id: 'ig-post', name: 'Instagram Post', short: 'IG Post', platform: 'Instagram', ratio: '1:1', w: 1080, h: 1080 },
  { id: 'ig-portrait', name: 'Instagram Portrait', short: 'IG Portrait', platform: 'Instagram', ratio: '4:5', w: 1080, h: 1350 },
  { id: 'ig-story', name: 'Story / Reel', short: 'IG Story', platform: 'Instagram', ratio: '9:16', w: 1080, h: 1920 },
  { id: 'x-post', name: 'X / Twitter Post', short: 'X Post', platform: 'X', ratio: '16:9', w: 1600, h: 900 },
  { id: 'linkedin', name: 'LinkedIn Post', short: 'LinkedIn', platform: 'LinkedIn', ratio: '1.91:1', w: 1200, h: 627 },
  { id: 'youtube', name: 'YouTube Thumbnail', short: 'YouTube', platform: 'YouTube', ratio: '16:9', w: 1280, h: 720 },
  { id: 'pinterest', name: 'Pinterest Pin', short: 'Pinterest', platform: 'Pinterest', ratio: '2:3', w: 1000, h: 1500 },
  { id: 'facebook', name: 'Facebook Cover', short: 'Facebook', platform: 'Facebook', ratio: '1.91:1', w: 1640, h: 856 },
];

export const FORMAT_BY_ID: Record<string, FormatDef> = Object.fromEntries(FORMATS.map((f) => [f.id, f]));

export function getFormat(id: string): FormatDef {
  return FORMAT_BY_ID[id] ?? FORMATS[0];
}
