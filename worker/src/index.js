/**
 * عقار — خادم المزامنة السحابية (Cloudflare Worker + D1)
 * يخزّن نسخة واحدة لكل «خزنة» (vault) ويحميها بمفتاح سري.
 */

const CORS = {
  'access-control-allow-origin': '*',
  'access-control-allow-methods': 'GET,PUT,POST,OPTIONS',
  'access-control-allow-headers': 'content-type,authorization',
  'access-control-max-age': '86400',
};

const JSON_HEADERS = {
  ...CORS,
  'content-type': 'application/json; charset=utf-8',
  'cache-control': 'no-store',
};

const MAX_BODY = 4_000_000;
const MAX_VAULTS = 5000;
const MAX_RECEIPT_BODY = 120_000;
const MAX_RECEIPTS = 200_000;
const ID_ALPHABET = '0123456789abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ';

function json(body, status = 200, extraHeaders = {}) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...JSON_HEADERS, ...extraHeaders },
  });
}

function shortId(length = 10) {
  const bytes = new Uint8Array(length);
  crypto.getRandomValues(bytes);
  let id = '';
  for (const byte of bytes) id += ID_ALPHABET[byte % ID_ALPHABET.length];
  return id;
}

function randomHex(bytes = 24) {
  const arr = new Uint8Array(bytes);
  crypto.getRandomValues(arr);
  return [...arr].map((b) => b.toString(16).padStart(2, '0')).join('');
}

async function sha256(text) {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

function bearer(request) {
  const header = request.headers.get('authorization') || '';
  const match = header.match(/^Bearer\s+(.+)$/i);
  return match ? match[1].trim() : '';
}

function validId(id) {
  return /^[a-f0-9]{16,48}$/.test(id);
}

function isoOrNow(value) {
  const date = new Date(value || '');
  return Number.isNaN(date.getTime()) ? new Date().toISOString() : date.toISOString();
}

export default {
  async fetch(request, env) {
    if (request.method === 'OPTIONS') {
      return new Response(null, { status: 204, headers: CORS });
    }

    const url = new URL(request.url);
    const path = url.pathname.replace(/\/+$/, '') || '/';

    if (path === '/' || path === '/health') {
      return json({ ok: true, service: 'iqar-sync', time: new Date().toISOString() });
    }

    if (request.method === 'POST' && path === '/vault') {
      return createVault(request, env);
    }

    if (request.method === 'POST' && path === '/receipt') {
      return createReceipt(request, env);
    }

    const receiptMatch = path.match(/^\/receipt\/([A-Za-z0-9]{6,32})$/);
    if (receiptMatch && request.method === 'GET') {
      return getReceipt(env, receiptMatch[1]);
    }

    const match = path.match(/^\/vault\/([a-f0-9]{16,48})$/);
    if (match) {
      const id = match[1];
      const key = bearer(request);
      if (!key) return json({ error: 'unauthorized', message: 'مفتاح المزامنة مطلوب' }, 401);
      return handleVault(request, env, id, key);
    }

    return json({ error: 'not_found' }, 404);
  },
};

async function createVault(request, env) {  let body = {};
  try {
    const length = Number(request.headers.get('content-length') || 0);
    if (length > MAX_BODY) return json({ error: 'too_large' }, 413);
    const text = await request.text();
    if (text.length > MAX_BODY) return json({ error: 'too_large' }, 413);
    body = text ? JSON.parse(text) : {};
  } catch {
    return json({ error: 'invalid_json' }, 400);
  }

  const count = await env.DB.prepare('SELECT COUNT(*) AS total FROM vaults').first();
  if ((count?.total || 0) >= MAX_VAULTS) {
    return json({ error: 'capacity', message: 'تم الوصول للحد الأقصى من الخزائن' }, 503);
  }

  const id = randomHex(16);
  const key = randomHex(24);
  const keyHash = await sha256(key);
  const now = new Date().toISOString();
  const data = body.data && typeof body.data === 'object' ? JSON.stringify(body.data) : null;

  await env.DB.prepare(
    'INSERT INTO vaults (id, key_hash, data, updated_at, created_at) VALUES (?, ?, ?, ?, ?)'
  ).bind(id, keyHash, data, data ? now : null, now).run();

  return json({ vaultId: id, key, syncCode: `${id}.${key}`, updatedAt: data ? now : null }, 201);
}

async function createReceipt(request, env) {
  const length = Number(request.headers.get('content-length') || 0);
  if (length > MAX_RECEIPT_BODY) return json({ error: 'too_large' }, 413);
  let body;
  try {
    body = await request.json();
  } catch {
    return json({ error: 'invalid_json' }, 400);
  }
  if (!body?.data || typeof body.data !== 'object' || Array.isArray(body.data)) {
    return json({ error: 'invalid_data', message: 'بيانات السند غير صالحة' }, 400);
  }
  const serialized = JSON.stringify(body.data);
  if (serialized.length > MAX_RECEIPT_BODY) return json({ error: 'too_large' }, 413);

  const count = await env.DB.prepare('SELECT COUNT(*) AS total FROM receipts').first();
  if ((count?.total || 0) >= MAX_RECEIPTS) {
    return json({ error: 'capacity', message: 'تم الوصول للحد الأقصى من السندات' }, 503);
  }

  const createdAt = new Date().toISOString();
  for (let attempt = 0; attempt < 4; attempt++) {
    const id = shortId(10);
    try {
      await env.DB.prepare('INSERT INTO receipts (id, data, created_at) VALUES (?, ?, ?)')
        .bind(id, serialized, createdAt)
        .run();
      return json({ id, createdAt }, 201);
    } catch (err) {
      if (attempt === 3) throw err;
    }
  }
  return json({ error: 'id_failed' }, 500);
}

async function getReceipt(env, id) {
  const row = await env.DB.prepare('SELECT data, created_at FROM receipts WHERE id = ?').bind(id).first();
  if (!row) return json({ error: 'not_found', message: 'السند غير موجود' }, 404);
  let data;
  try {
    data = JSON.parse(row.data);
  } catch {
    return json({ error: 'invalid_data' }, 500);
  }
  return json({ id, data, createdAt: row.created_at }, 200, {
    'cache-control': 'public, max-age=31536000, immutable',
  });
}

async function handleVault(request, env, id, key) {  const row = await env.DB.prepare('SELECT key_hash, data, updated_at FROM vaults WHERE id = ?').bind(id).first();
  if (!row) return json({ error: 'not_found', message: 'الخزنة غير موجودة' }, 404);

  const keyHash = await sha256(key);
  if (keyHash !== row.key_hash) {
    return json({ error: 'forbidden', message: 'مفتاح المزامنة غير صحيح' }, 403);
  }

  if (request.method === 'GET') {
    let data = null;
    try {
      data = row.data ? JSON.parse(row.data) : null;
    } catch {
      data = null;
    }
    return json({ vaultId: id, updatedAt: row.updated_at || null, data });
  }

  if (request.method === 'PUT') {
    const length = Number(request.headers.get('content-length') || 0);
    if (length > MAX_BODY) return json({ error: 'too_large' }, 413);
    let body;
    try {
      body = await request.json();
    } catch {
      return json({ error: 'invalid_json' }, 400);
    }
    if (!body || typeof body.data !== 'object' || Array.isArray(body.data)) {
      return json({ error: 'invalid_data', message: 'بيانات غير صالحة' }, 400);
    }
    const serialized = JSON.stringify(body.data);
    if (serialized.length > MAX_BODY) return json({ error: 'too_large' }, 413);
    const updatedAt = isoOrNow(body.updatedAt);

    const result = await env.DB.prepare('UPDATE vaults SET data = ?, updated_at = ? WHERE id = ?')
      .bind(serialized, updatedAt, id)
      .run();
    if (!result.success) return json({ error: 'write_failed' }, 500);
    return json({ ok: true, updatedAt });
  }

  return json({ error: 'method_not_allowed' }, 405);
}
