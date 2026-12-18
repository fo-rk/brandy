import { sanitizeStudioConfig } from '../data/studio';
import type { StudioConfig } from '../types';

async function readError(res: Response, fallback: string): Promise<string> {
  try {
    const data = (await res.json()) as { error?: string };
    return data.error || fallback;
  } catch {
    return fallback;
  }
}

/** Load the studio config saved in R2, or null when none has been saved yet. */
export async function fetchStudioConfig(): Promise<StudioConfig | null> {
  let res: Response;
  try {
    res = await fetch('/api/config', { headers: { accept: 'application/json' }, cache: 'no-store' });
  } catch {
    throw new Error('Could not reach the studio config service. Check your connection and try again.');
  }
  if (!res.ok) throw new Error(await readError(res, 'Could not load the studio configuration.'));
  const data = (await res.json()) as { config?: unknown };
  if (!data.config) return null;
  return sanitizeStudioConfig(data.config);
}

export interface SaveStudioResult {
  updatedAt: string;
}

/** Persist the studio config to R2. The payload is sanitised before it leaves the browser. */
export async function saveStudioConfig(config: StudioConfig): Promise<SaveStudioResult> {
  const payload = sanitizeStudioConfig(config);
  let res: Response;
  try {
    res = await fetch('/api/config', {
      method: 'PUT',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(payload),
    });
  } catch {
    throw new Error('Could not reach the studio config service. Check your connection and try again.');
  }
  if (!res.ok) throw new Error(await readError(res, 'Could not save the studio configuration.'));
  const data = (await res.json()) as { updatedAt?: string };
  return { updatedAt: typeof data.updatedAt === 'string' ? data.updatedAt : new Date().toISOString() };
}
