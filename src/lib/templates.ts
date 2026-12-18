import type { Doc, ImageElement, TemplateRecord } from '../types';
import { loadAssetImageById } from './assets';
import { parseStoredDoc } from './model';

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

async function readError(res: Response, fallback: string): Promise<string> {
  try {
    const data = (await res.json()) as { error?: string };
    return data.error || fallback;
  } catch {
    return fallback;
  }
}

function sanitizeTemplate(raw: unknown): TemplateRecord | null {
  if (!isRecord(raw) || typeof raw.id !== 'string' || !/^[a-zA-Z0-9_-]{8,64}$/.test(raw.id)) return null;
  const name = typeof raw.name === 'string' && raw.name.trim() ? raw.name.trim().slice(0, 48) : 'Untitled template';
  const createdAt = typeof raw.createdAt === 'string' ? raw.createdAt : new Date(0).toISOString();
  let doc: Doc | null = null;
  try {
    doc = parseStoredDoc(JSON.stringify(raw.doc));
  } catch {
    doc = null;
  }
  if (!doc) return null;
  return { id: raw.id, name, createdAt, doc };
}

export async function listTemplates(): Promise<TemplateRecord[]> {
  let res: Response;
  try {
    res = await fetch('/api/templates', { headers: { accept: 'application/json' }, cache: 'no-store' });
  } catch {
    throw new Error('Could not reach the template service. Check your connection and try again.');
  }
  if (!res.ok) throw new Error(await readError(res, 'Could not load the templates.'));
  const data = (await res.json()) as { templates?: unknown[] };
  const list = Array.isArray(data.templates) ? data.templates : [];
  return list.map(sanitizeTemplate).filter((template): template is TemplateRecord => template !== null);
}

export async function saveTemplate(name: string, doc: Doc): Promise<TemplateRecord> {
  let res: Response;
  try {
    res = await fetch('/api/templates', {
      method: 'POST',
      headers: { 'content-type': 'application/json', accept: 'application/json' },
      body: JSON.stringify({ name, doc }),
    });
  } catch {
    throw new Error('Could not reach the template service. Check your connection and try again.');
  }
  if (!res.ok) throw new Error(await readError(res, 'Could not save the template.'));
  const raw = (await res.json()) as unknown;
  const template = sanitizeTemplate(raw);
  if (!template) throw new Error('The template service returned an unexpected response.');
  return template;
}

export async function deleteTemplateById(id: string): Promise<void> {
  let res: Response;
  try {
    res = await fetch(`/api/templates/${encodeURIComponent(id)}`, { method: 'DELETE' });
  } catch {
    throw new Error('Could not reach the template service. Check your connection and try again.');
  }
  if (!res.ok && res.status !== 404) throw new Error(await readError(res, 'Could not delete the template.'));
}

/** Warm the image cache for image layers used inside templates (best effort for previews). */
export async function preloadTemplateImages(templates: TemplateRecord[]): Promise<number> {
  const ids = new Set<string>();
  for (const template of templates) {
    for (const el of template.doc.elements) {
      if (el.kind === 'image') ids.add((el as ImageElement).assetId);
    }
  }
  if (!ids.size) return 0;
  const settled = await Promise.allSettled(Array.from(ids, (id) => loadAssetImageById(id)));
  return settled.filter((result) => result.status === 'fulfilled').length;
}
