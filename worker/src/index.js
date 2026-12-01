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

function json(body, status = 200) {
  return new Response(JSON.stringify(body), { status, headers: JSON_HEADERS });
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

async function createVault(request, env) {
  let body = {};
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

async function handleVault(request, env, id, key) {
  const row = await env.DB.prepare('SELECT key_hash, data, updated_at FROM vaults WHERE id = ?').bind(id).first();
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
