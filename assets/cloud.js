/* =====================================================================
   عقار — المزامنة السحابية
   يخزّن نسخة البيانات في Cloudflare D1 عبر Worker، ويحافظ على نسخة محلية
   للعمل دون اتصال. المفتاح السري يُحفظ في المتصفح ويُضمَّن في رابط الإدارة.
   ===================================================================== */

export const SYNC_ENDPOINT = 'https://iqar-sync.bn-sport-alhasan.workers.dev';
const CONFIG_KEY = 'iqar.cloud.v1';
const DIRTY_KEY = 'iqar.cloud.dirty';

export function getSiteId() {
  const loc = typeof location !== 'undefined' ? location : null;
  const host = String(loc?.hostname || 'local')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  const port = String(loc?.port || '').replace(/[^0-9]/g, '');
  const path = String(loc?.pathname || '/')
    .replace(/index\.html?$/i, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  const id = `${host}${port ? `-${port}` : ''}${path ? `-${path}` : ''}`.slice(0, 40).replace(/-+$/g, '');
  return id || 'iqar';
}

function storage() {
  try {
    return typeof localStorage !== 'undefined' ? localStorage : null;
  } catch {
    return null;
  }
}

export function getCloudConfig() {
  const store = storage();
  if (!store) return null;
  try {
    const raw = store.getItem(CONFIG_KEY);
    if (!raw) return null;
    const cfg = JSON.parse(raw);
    if (!cfg || !cfg.vaultId || !cfg.key) return null;
    return {
      endpoint: cfg.endpoint || SYNC_ENDPOINT,
      vaultId: String(cfg.vaultId),
      key: String(cfg.key),
      syncCode: cfg.syncCode || `${cfg.vaultId}.${cfg.key}`,
      lastSyncedAt: cfg.lastSyncedAt || '',
      createdAt: cfg.createdAt || '',
    };
  } catch {
    return null;
  }
}

export function saveCloudConfig(config) {
  const store = storage();
  if (!store) return;
  store.setItem(CONFIG_KEY, JSON.stringify(config));
}

export function clearCloudConfig() {
  const store = storage();
  if (!store) return;
  store.removeItem(CONFIG_KEY);
  store.removeItem(DIRTY_KEY);
}

export function cloudConfigured() {
  return !!getCloudConfig();
}

export function isCloudDirty() {
  const store = storage();
  try {
    return store?.getItem(DIRTY_KEY) === '1';
  } catch {
    return false;
  }
}

export function setCloudDirty(value) {
  const store = storage();
  if (!store) return;
  try {
    if (value) store.setItem(DIRTY_KEY, '1');
    else store.removeItem(DIRTY_KEY);
  } catch {
    /* ignore */
  }
}

export function parseSyncCode(input) {
  let raw = String(input || '').trim();
  if (!raw) throw new Error('أدخل رمز المزامنة أولاً');
  const marker = raw.match(/[?&]s=([^&\s]+)/);
  if (marker) {
    try {
      raw = decodeURIComponent(marker[1]);
    } catch {
      raw = marker[1];
    }
  }
  raw = raw.replace(/^#?\/?admin\??/i, '').replace(/^s=/, '');
  const match = raw.match(/^([a-f0-9]{16,48})\.([a-f0-9]{24,96})$/i);
  if (!match) throw new Error('رمز المزامنة غير صحيح — انسخه كاملاً من الإعدادات');
  return { vaultId: match[1].toLowerCase(), key: match[2].toLowerCase() };
}

function errorMessage(status, payload, context = 'vault') {
  if (status === 401) {
    return context === 'site'
      ? (payload?.message || 'الرقم السري لا يطابق بياناتك السحابية')
      : 'مفتاح المزامنة غير صحيح — تحقق من رمز الربط';
  }
  if (status === 403) {
    return context === 'site'
      ? (payload?.message || 'تعذر التحقق من مفتاح الخزنة')
      : 'مفتاح المزامنة غير صحيح — تحقق من رمز الربط';
  }
  if (status === 404) return context === 'receipt' ? 'رابط السند غير موجود أو غير صحيح' : (context === 'site' ? 'لا توجد بيانات سحابية بعد' : 'الخزنة السحابية غير موجودة — تحقق من رمز الربط');
  if (status === 413) return 'حجم البيانات أكبر من المسموح في السحابة';
  if (status === 429) return payload?.message || 'محاولات كثيرة — حاول بعد قليل';
  if (status === 503) return 'خدمة المزامنة مشغولة الآن — حاول بعد قليل';
  return payload?.message || 'تعذر إتمام عملية المزامنة';
}

async function request(path, { method = 'GET', auth = '', body = null } = {}, context = 'vault') {
  const config = getCloudConfig();
  const endpoint = config?.endpoint || SYNC_ENDPOINT;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 15000);
  try {
    const headers = {};
    if (body) headers['content-type'] = 'application/json';
    if (auth) headers.authorization = `Bearer ${auth}`;
    const response = await fetch(`${endpoint}${path}`, {
      method,
      headers,
      body: body ? JSON.stringify(body) : undefined,
      signal: controller.signal,
      cache: 'no-store',
    });
    const text = await response.text();
    let payload = {};
    try {
      payload = text ? JSON.parse(text) : {};
    } catch {
      payload = {};
    }
    if (!response.ok) {
      const error = new Error(errorMessage(response.status, payload, context));
      error.status = response.status;
      error.payload = payload;
      throw error;
    }
    return payload;
  } catch (err) {
    if (err?.name === 'AbortError') throw new Error('انتهت مهلة الاتصال بالسحابة — تحقق من الإنترنت');
    if (err?.status) throw err;
    if (err?.message && /مفتاح|الخزنة|حجم|خدمة|المزامنة/.test(err.message)) throw err;
    throw new Error('تعذر الاتصال بالسحابة — تحقق من الإنترنت ثم أعد المحاولة');
  } finally {
    clearTimeout(timer);
  }
}

export async function createVault(db) {
  const result = await request('/vault', { method: 'POST', body: { data: db } });
  if (!result.vaultId || !result.key) throw new Error('تعذر إنشاء الخزنة السحابية');
  const config = {
    endpoint: SYNC_ENDPOINT,
    vaultId: result.vaultId,
    key: result.key,
    syncCode: result.syncCode || `${result.vaultId}.${result.key}`,
    lastSyncedAt: result.updatedAt || new Date().toISOString(),
    createdAt: new Date().toISOString(),
  };
  saveCloudConfig(config);
  setCloudDirty(false);
  return config;
}

export async function linkVault(syncCode) {
  const { vaultId, key } = parseSyncCode(syncCode);
  const result = await request(`/vault/${vaultId}`, { auth: key });
  const config = {
    endpoint: SYNC_ENDPOINT,
    vaultId,
    key,
    syncCode: `${vaultId}.${key}`,
    lastSyncedAt: result.updatedAt || '',
    createdAt: new Date().toISOString(),
  };
  saveCloudConfig(config);
  setCloudDirty(false);
  return result;
}

export async function pullVault() {
  const config = getCloudConfig();
  if (!config) return null;
  const result = await request(`/vault/${config.vaultId}`, { auth: config.key });
  if (result.updatedAt) {
    config.lastSyncedAt = result.updatedAt;
    saveCloudConfig(config);
  }
  return result;
}

export async function pushVault(db) {
  const config = getCloudConfig();
  if (!config) return null;
  const updatedAt = db.updatedAt || new Date().toISOString();
  const result = await request(`/vault/${config.vaultId}`, {
    method: 'PUT',
    auth: config.key,
    body: { data: db, updatedAt },
  });
  config.lastSyncedAt = result.updatedAt || updatedAt;
  saveCloudConfig(config);
  setCloudDirty(false);
  return result;
}

export function cloudAdminLink(base, syncCode) {
  const config = getCloudConfig();
  const code = syncCode || config?.syncCode;
  if (!code) return `${base}#/admin`;
  return `${base}#/admin?s=${encodeURIComponent(code)}`;
}

export async function createShortReceipt(data) {
  const result = await request('/receipt', { method: 'POST', body: { data } }, 'receipt');
  if (!result?.id) throw new Error('تعذر إنشاء رابط مختصر للسند');
  return result.id;
}

export async function fetchShortReceipt(id) {
  const result = await request(`/receipt/${encodeURIComponent(id)}`, {}, 'receipt');
  if (!result?.data) throw new Error('بيانات السند غير متوفرة');
  return result;
}

export function shortReceiptLink(base, id) {
  const root = String(base || '').replace(/index\.html?$/i, '').replace(/#.*$/, '');
  const clean = root.endsWith('/') ? root : `${root}/`;
  return `${clean}#/r/${id}`;
}

/* ------------------------------ ربط الخزنة بالموقع ------------------------------ */

export async function registerSite(pin, vaultId, key, force = false) {
  return request('/site/register', {
    method: 'POST',
    body: { siteId: getSiteId(), pin, vaultId, vaultKey: key, force: force === true },
  }, 'site');
}

export async function loginSite(pin) {
  const result = await request('/site/login', {
    method: 'POST',
    body: { siteId: getSiteId(), pin },
  }, 'site');
  if (!result?.vaultId || !result?.key) throw new Error('تعذر استلام بيانات الخزنة');
  return result;
}

export async function getSiteStatus() {
  const result = await request(`/site/${getSiteId()}/status`, {}, 'site');
  return !!result?.registered;
}

export function applySiteConfig(site) {
  const config = {
    endpoint: SYNC_ENDPOINT,
    vaultId: String(site.vaultId),
    key: String(site.key),
    syncCode: `${site.vaultId}.${site.key}`,
    lastSyncedAt: new Date().toISOString(),
    createdAt: new Date().toISOString(),
  };
  saveCloudConfig(config);
  setCloudDirty(false);
  return config;
}
