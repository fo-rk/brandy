interface AssetEnv {
  ASSETS_BUCKET: R2Bucket;
}

interface AssetJson {
  id: string;
  name: string;
  url: string;
  contentType: string;
  size: number;
  width: number;
  height: number;
  createdAt: string;
}

const PREFIX = 'assets/';
const CONFIG_KEY = 'config/studio.json';
const TEMPLATE_PREFIX = 'templates/';
const MAX_UPLOAD_BYTES = 8 * 1024 * 1024;
const MAX_CONFIG_BYTES = 900 * 1024;
const MAX_TEMPLATE_BYTES = 400 * 1024;
const ID_PATTERN = /^[a-zA-Z0-9_-]{8,64}$/;

const TYPE_BY_EXT: Record<string, string> = {
  png: 'image/png',
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  webp: 'image/webp',
  gif: 'image/gif',
  avif: 'image/avif',
  svg: 'image/svg+xml',
};

const ALLOWED_TYPES = new Set(Object.values(TYPE_BY_EXT));

function json(data: unknown, status = 200, extraHeaders: Record<string, string> = {}): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      'content-type': 'application/json; charset=utf-8',
      'cache-control': 'no-store',
      ...extraHeaders,
    },
  });
}

function apiError(message: string, status: number, extraHeaders: Record<string, string> = {}): Response {
  return json({ error: message }, status, extraHeaders);
}

function extensionOf(name: string): string {
  const index = name.lastIndexOf('.');
  return index >= 0 ? name.slice(index + 1).toLowerCase() : '';
}

function resolveContentType(file: File): string | null {
  const declared = (file.type || '').toLowerCase();
  if (ALLOWED_TYPES.has(declared)) return declared;
  return TYPE_BY_EXT[extensionOf(file.name)] ?? null;
}

function cleanName(raw: string, contentType: string): string {
  const base = (raw || '').split(/[\\/]/).pop() ?? '';
  const cleaned = base
    .replace(/[\u0000-\u001f\u007f]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 80);
  if (cleaned) return cleaned;
  return `Image.${contentType === 'image/svg+xml' ? 'svg' : 'png'}`;
}

type FormValue = string | File | null;

function parseDimension(value: FormValue): number {
  if (typeof value !== 'string') return 0;
  const n = Number.parseInt(value, 10);
  if (!Number.isFinite(n)) return 0;
  return Math.min(50000, Math.max(0, n));
}

function isFile(value: FormValue): value is File {
  return typeof value === 'object' && value !== null && 'arrayBuffer' in value && 'size' in value;
}

function assetJsonFromObject(object: R2Object): AssetJson | null {
  if (!object.key.startsWith(PREFIX)) return null;
  const id = object.key.slice(PREFIX.length);
  if (!ID_PATTERN.test(id)) return null;
  const meta = object.customMetadata ?? {};
  const width = Number.parseInt(meta.width ?? '0', 10) || 0;
  const height = Number.parseInt(meta.height ?? '0', 10) || 0;
  return {
    id,
    name: meta.name || 'Untitled image',
    url: `/api/assets/${encodeURIComponent(id)}`,
    contentType: object.httpMetadata?.contentType || 'application/octet-stream',
    size: object.size,
    width: Math.max(0, width),
    height: Math.max(0, height),
    createdAt: meta.createdAt || object.uploaded.toISOString(),
  };
}

async function listAssets(bucket: R2Bucket): Promise<AssetJson[]> {
  const items: AssetJson[] = [];
  let cursor: string | undefined;

  // Five pages × 200 objects is plenty for a studio asset shelf; newest first.
  for (let page = 0; page < 5; page++) {
    const listing = await bucket.list({
      prefix: PREFIX,
      limit: 200,
      cursor,
      include: ['customMetadata', 'httpMetadata'],
    });
    for (const object of listing.objects) {
      const item = assetJsonFromObject(object);
      if (item) items.push(item);
    }
    if (!listing.truncated || !listing.cursor) break;
    cursor = listing.cursor;
  }

  items.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  return items;
}

async function handleUpload(request: Request, bucket: R2Bucket): Promise<Response> {
  let form: FormData;
  try {
    form = await request.formData();
  } catch {
    return apiError('Could not read the upload. Send a multipart form with an "file" field.', 400);
  }

  const file = form.get('file');
  if (!isFile(file)) return apiError('Missing image file.', 400);
  if (file.size === 0) return apiError('The selected file is empty.', 400);
  if (file.size > MAX_UPLOAD_BYTES) return apiError('Images must be 8 MB or smaller.', 413);

  const contentType = resolveContentType(file);
  if (!contentType) {
    return apiError('Unsupported file type. Use PNG, JPG, WebP, GIF, AVIF or SVG.', 415);
  }

  const width = parseDimension(form.get('width'));
  const height = parseDimension(form.get('height'));
  const id = crypto.randomUUID().replace(/-/g, '');
  const key = `${PREFIX}${id}`;
  const createdAt = new Date().toISOString();
  const name = cleanName(file.name, contentType);

  await bucket.put(key, file.stream(), {
    httpMetadata: {
      contentType,
      cacheControl: 'public, max-age=31536000, immutable',
    },
    customMetadata: {
      name,
      width: String(width),
      height: String(height),
      createdAt,
    },
  });

  const asset: AssetJson = {
    id,
    name,
    url: `/api/assets/${id}`,
    contentType,
    size: file.size,
    width,
    height,
    createdAt,
  };
  return json(asset, 201);
}

async function handleDownload(bucket: R2Bucket, id: string): Promise<Response> {
  const object: R2ObjectBody | null = await bucket.get(`${PREFIX}${id}`);
  if (!object) return apiError('Asset not found.', 404);

  const headers = new Headers();
  object.writeHttpMetadata(headers);
  if (!headers.has('content-type')) headers.set('content-type', 'application/octet-stream');
  headers.set('etag', object.httpEtag);
  headers.set('content-length', String(object.size));
  headers.set('cache-control', 'public, max-age=31536000, immutable');
  headers.set('x-content-type-options', 'nosniff');
  if (headers.get('content-type')?.toLowerCase().startsWith('image/svg')) {
    // Uploaded SVGs are rendered as images only; never let them run scripts if opened directly.
    headers.set('content-security-policy', "default-src 'none'; style-src 'unsafe-inline'; sandbox");
  }

  return new Response(object.body, { headers });
}

async function handleDelete(bucket: R2Bucket, id: string): Promise<Response> {
  const key = `${PREFIX}${id}`;
  const existing = await bucket.head(key);
  if (!existing) return apiError('Asset not found.', 404);
  await bucket.delete(key);
  return json({ ok: true, id });
}

function configPayloadError(data: unknown): string | null {
  if (typeof data !== 'object' || data === null || Array.isArray(data)) return 'Config must be a JSON object.';
  const config = data as Record<string, unknown>;
  if (config.version !== 1) return 'Unsupported config version.';
  if (typeof config.brand !== 'object' || config.brand === null) return 'Missing brand settings.';
  if (typeof config.grid !== 'object' || config.grid === null) return 'Missing grid settings.';
  if (!Array.isArray(config.formats) || !config.formats.length) return 'At least one format is required.';
  if (!Array.isArray(config.palettes) || !config.palettes.length) return 'At least one palette is required.';
  if (typeof config.typography !== 'object' || config.typography === null) return 'Missing typography settings.';
  if (typeof config.colorRules !== 'object' || config.colorRules === null) return 'Missing color rules.';
  return null;
}

async function handleConfig(request: Request, bucket: R2Bucket): Promise<Response> {
  if (request.method === 'GET') {
    const object = await bucket.get(CONFIG_KEY);
    if (!object) return json({ config: null });
    try {
      const parsed: unknown = JSON.parse(await object.text());
      if (configPayloadError(parsed)) return json({ config: null });
      return json({ config: parsed });
    } catch {
      return json({ config: null });
    }
  }

  if (request.method === 'PUT') {
    const declaredLength = Number(request.headers.get('content-length') || '0');
    if (declaredLength > MAX_CONFIG_BYTES) return apiError('Config is too large (max 900 KB including the brand icon).', 413);
    const body = await request.text();
    if (new TextEncoder().encode(body).byteLength > MAX_CONFIG_BYTES) {
      return apiError('Config is too large (max 900 KB including the brand icon).', 413);
    }
    let parsed: unknown;
    try {
      parsed = JSON.parse(body);
    } catch {
      return apiError('Config must be valid JSON.', 400);
    }
    const problem = configPayloadError(parsed);
    if (problem) return apiError(problem, 400);

    const updatedAt = new Date().toISOString();
    const record = { ...(parsed as Record<string, unknown>), updatedAt };
    await bucket.put(CONFIG_KEY, JSON.stringify(record), {
      httpMetadata: { contentType: 'application/json; charset=utf-8', cacheControl: 'no-store' },
      customMetadata: { updatedAt },
    });
    return json({ ok: true, updatedAt });
  }

  if (request.method === 'DELETE') {
    await bucket.delete(CONFIG_KEY);
    return json({ ok: true });
  }

  return apiError('Method not allowed.', 405, { allow: 'GET, PUT, DELETE' });
}

interface TemplatePayload {
  name: string;
  doc: Record<string, unknown>;
}

function parseTemplatePayload(raw: unknown): TemplatePayload | string {
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) return 'Template must be a JSON object.';
  const data = raw as Record<string, unknown>;
  const name = typeof data.name === 'string' ? data.name.trim().slice(0, 48) : '';
  if (!name) return 'Give the template a name (1–48 characters).';
  const doc = data.doc;
  if (typeof doc !== 'object' || doc === null || Array.isArray(doc)) return 'Missing template artwork.';
  const record = doc as Record<string, unknown>;
  if (record.version !== 1 || !Array.isArray(record.elements)) return 'Template artwork is not a valid design document.';
  if (record.elements.length > 150) return 'Template has too many layers (max 150).';
  return { name, doc: record };
}

async function listTemplates(bucket: R2Bucket): Promise<unknown[]> {
  const listing = await bucket.list({ prefix: TEMPLATE_PREFIX, limit: 100, include: ['customMetadata'] });
  const records = await Promise.all(
    listing.objects.map(async (object) => {
      const body = await bucket.get(object.key);
      if (!body) return null;
      try {
        const parsed: unknown = JSON.parse(await body.text());
        if (typeof parsed !== 'object' || parsed === null) return null;
        const record = parsed as Record<string, unknown>;
        if (typeof record.id !== 'string' || typeof record.name !== 'string' || typeof record.doc !== 'object') return null;
        return record;
      } catch {
        return null;
      }
    }),
  );
  return records
    .filter((record): record is Record<string, unknown> => record !== null)
    .sort((a, b) => String(b.createdAt ?? '').localeCompare(String(a.createdAt ?? '')));
}

async function handleTemplates(request: Request, bucket: R2Bucket, id: string | null): Promise<Response> {
  if (id === null) {
    if (request.method === 'GET') return json({ templates: await listTemplates(bucket) });
    if (request.method !== 'POST') return apiError('Method not allowed.', 405, { allow: 'GET, POST' });

    const declaredLength = Number(request.headers.get('content-length') || '0');
    if (declaredLength > MAX_TEMPLATE_BYTES) return apiError('Template is too large.', 413);
    const text = await request.text();
    if (new TextEncoder().encode(text).byteLength > MAX_TEMPLATE_BYTES) return apiError('Template is too large.', 413);
    let parsed: unknown;
    try {
      parsed = JSON.parse(text);
    } catch {
      return apiError('Template must be valid JSON.', 400);
    }
    const payload = parseTemplatePayload(parsed);
    if (typeof payload === 'string') return apiError(payload, 400);

    const templateId = crypto.randomUUID().replace(/-/g, '');
    const createdAt = new Date().toISOString();
    const record = { id: templateId, name: payload.name, createdAt, doc: payload.doc };
    const key = `${TEMPLATE_PREFIX}${templateId}.json`;
    await bucket.put(key, JSON.stringify(record), {
      httpMetadata: { contentType: 'application/json; charset=utf-8', cacheControl: 'no-store' },
      customMetadata: { name: payload.name, createdAt },
    });
    return json(record, 201);
  }

  if (!ID_PATTERN.test(id)) return apiError('Template not found.', 404);
  if (request.method !== 'DELETE') return apiError('Method not allowed.', 405, { allow: 'DELETE' });
  const key = `${TEMPLATE_PREFIX}${id}.json`;
  const existing = await bucket.head(key);
  if (!existing) return apiError('Template not found.', 404);
  await bucket.delete(key);
  return json({ ok: true, id });
}

async function handleApi(request: Request, env: AssetEnv, url: URL): Promise<Response> {
  const { pathname } = url;

  if (pathname === '/api/health') {
    return json({ ok: true, service: 'brandy' });
  }

  if (pathname === '/api/config') {
    return handleConfig(request, env.ASSETS_BUCKET);
  }

  if (pathname === '/api/templates') {
    return handleTemplates(request, env.ASSETS_BUCKET, null);
  }

  const templateMatch = /^\/api\/templates\/([a-zA-Z0-9_-]+)$/.exec(pathname);
  if (templateMatch) {
    return handleTemplates(request, env.ASSETS_BUCKET, templateMatch[1]);
  }

  if (pathname === '/api/assets') {
    if (request.method === 'GET') return json({ assets: await listAssets(env.ASSETS_BUCKET) });
    if (request.method === 'POST') return handleUpload(request, env.ASSETS_BUCKET);
    return apiError('Method not allowed.', 405, { allow: 'GET, POST' });
  }

  const match = /^\/api\/assets\/([a-zA-Z0-9_-]+)$/.exec(pathname);
  if (match) {
    const id = match[1];
    if (!ID_PATTERN.test(id)) return apiError('Asset not found.', 404);
    if (request.method === 'GET') return handleDownload(env.ASSETS_BUCKET, id);
    if (request.method === 'DELETE') return handleDelete(env.ASSETS_BUCKET, id);
    return apiError('Method not allowed.', 405, { allow: 'GET, DELETE' });
  }

  return apiError('Not found.', 404);
}

const worker: ExportedHandler<AssetEnv> = {
  async fetch(request, env): Promise<Response> {
    const url = new URL(request.url);
    if (!url.pathname.startsWith('/api/')) {
      return new Response('Not found', { status: 404 });
    }
    try {
      return await handleApi(request, env, url);
    } catch (error) {
      console.error('Asset API failure', error);
      return apiError('The asset service hit an unexpected error. Please try again.', 500);
    }
  },
};

export default worker;
