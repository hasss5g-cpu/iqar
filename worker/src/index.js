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

    if (request.method === 'POST' && path === '/site/register') {
      return registerSite(request, env);
    }

    if (request.method === 'POST' && path === '/site/login') {
      return loginSite(request, env);
    }

    const siteStatusMatch = path.match(/^\/site\/([a-z0-9-]{3,40})\/status$/);
    if (siteStatusMatch && request.method === 'GET') {
      return siteStatus(env, siteStatusMatch[1]);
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

const SITE_ID_RE = /^[a-z0-9-]{3,40}$/;
const PIN_RE = /^\d{4,12}$/;
const LOGIN_WINDOW_MS = 15 * 60 * 1000;
const MAX_LOGIN_ATTEMPTS = 12;

async function registerSite(request, env) {
  let body;
  try {
    body = await request.json();
  } catch {
    return json({ error: 'invalid_json' }, 400);
  }
  const siteId = String(body?.siteId || '');
  const pin = String(body?.pin || '');
  const vaultId = String(body?.vaultId || '');
  const vaultKey = String(body?.vaultKey || '');
  if (!SITE_ID_RE.test(siteId)) return json({ error: 'invalid_site', message: 'معرّف الموقع غير صالح' }, 400);
  if (!PIN_RE.test(pin)) return json({ error: 'invalid_pin', message: 'الرقم السري يجب أن يكون من 4 إلى 12 رقماً' }, 400);
  if (!validId(vaultId) || !vaultKey) return json({ error: 'invalid_vault' }, 400);

  const vault = await env.DB.prepare('SELECT key_hash FROM vaults WHERE id = ?').bind(vaultId).first();
  if (!vault) return json({ error: 'vault_not_found' }, 404);
  if (await sha256(vaultKey) !== vault.key_hash) {
    return json({ error: 'forbidden', message: 'مفتاح الخزنة غير صحيح' }, 403);
  }

  const salt = randomHex(16);
  const pinHash = await sha256(`${salt}:${pin}`);
  const now = new Date().toISOString();
  const force = body?.force === true;
  const existing = await env.DB.prepare('SELECT vault_id FROM sites WHERE id = ?').bind(siteId).first();
  if (existing && existing.vault_id !== vaultId && !force) {
    return json({ error: 'site_mismatch', message: 'هذا الموقع مرتبط بخزنة أخرى — استخدم بياناتها أو أكّد الاستبدال' }, 409);
  }
  await env.DB.prepare(
    `INSERT INTO sites (id, pin_salt, pin_hash, vault_id, vault_key, updated_at)
     VALUES (?, ?, ?, ?, ?, ?)
     ON CONFLICT(id) DO UPDATE SET
       pin_salt = excluded.pin_salt,
       pin_hash = excluded.pin_hash,
       vault_id = excluded.vault_id,
       vault_key = excluded.vault_key,
       updated_at = excluded.updated_at`
  ).bind(siteId, salt, pinHash, vaultId, vaultKey, now).run();

  return json({ ok: true, siteId, updatedAt: now });
}

async function siteStatus(env, siteId) {
  const site = await env.DB.prepare('SELECT id FROM sites WHERE id = ?').bind(siteId).first();
  return json({ registered: !!site });
}

async function loginSite(request, env) {
  let body;
  try {
    body = await request.json();
  } catch {
    return json({ error: 'invalid_json' }, 400);
  }
  const siteId = String(body?.siteId || '');
  const pin = String(body?.pin || '');
  if (!SITE_ID_RE.test(siteId)) return json({ error: 'invalid_site' }, 400);
  if (!PIN_RE.test(pin)) return json({ error: 'invalid_pin', message: 'أدخل الرقم السري كاملاً' }, 400);

  const ip = request.headers.get('cf-connecting-ip') || (request.headers.get('x-forwarded-for') || 'unknown').split(',')[0].trim();
  const ipHash = (await sha256(`${siteId}:${ip}`)).slice(0, 40);
  const windowStart = Math.floor(Date.now() / LOGIN_WINDOW_MS);

  await env.DB.prepare('DELETE FROM login_attempts WHERE window_start < ?').bind(windowStart - 8).run();
  const attempts = await env.DB.prepare(
    'SELECT attempts FROM login_attempts WHERE ip_hash = ? AND window_start = ?'
  ).bind(ipHash, windowStart).first();
  if ((attempts?.attempts || 0) >= MAX_LOGIN_ATTEMPTS) {
    return json({ error: 'rate_limited', message: 'محاولات كثيرة. حاول مرة أخرى بعد 15 دقيقة.' }, 429);
  }
  await env.DB.prepare(
    `INSERT INTO login_attempts (ip_hash, window_start, attempts) VALUES (?, ?, 1)
     ON CONFLICT(ip_hash, window_start) DO UPDATE SET attempts = attempts + 1`
  ).bind(ipHash, windowStart).run();

  const site = await env.DB.prepare('SELECT pin_salt, pin_hash, vault_id, vault_key FROM sites WHERE id = ?').bind(siteId).first();
  if (!site) return json({ error: 'no_site', message: 'لا توجد بيانات سحابية لهذا الموقع بعد' }, 404);

  const pinHash = await sha256(`${site.pin_salt}:${pin}`);
  if (pinHash !== site.pin_hash) {
    return json({ error: 'invalid_pin', message: 'الرقم السري لا يطابق بياناتك السحابية' }, 401);
  }

  await env.DB.prepare('DELETE FROM login_attempts WHERE ip_hash = ? AND window_start = ?').bind(ipHash, windowStart).run();
  return json({ vaultId: site.vault_id, key: site.vault_key });
}

async function createReceipt(request, env) {  const length = Number(request.headers.get('content-length') || 0);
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
