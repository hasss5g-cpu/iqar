/* =====================================================================
   عقار — نقطة التشغيل والتوجيه والمزامنة السحابية
   ===================================================================== */

import {
  APP_NAME, SESSION_KEY, DEFAULT_PIN, loadDb, saveDb, checkPin, currentMonth,
  monthLabel, normalizeDb, escapeHTML as esc,
} from './core.js';
import {
  clearCloudConfig, cloudAdminLink, cloudConfigured, createVault, getCloudConfig,
  isCloudDirty, linkVault, parseSyncCode, pullVault, pushVault, setCloudDirty,
} from './cloud.js';
import { icon, brandLockup, toast } from './ui.js';
import { renderAdmin, bindAdmin } from './admin.js';
import { renderTenantView } from './tenant.js';
import { renderPublicReceipt } from './receipt.js';

const appEl = document.getElementById('app');

const state = {
  db: loadDb(),
  unlocked: false,
  tenantToken: 0,
};

const cloudRuntime = {
  status: cloudConfigured() ? 'idle' : 'local',
  busy: false,
  error: '',
};

let pendingNotice = '';
let pushTimer = null;

const SYNC_LABELS = {
  local: 'محلي',
  idle: 'سحابي',
  syncing: 'جارٍ الحفظ…',
  synced: 'محفوظ سحابياً',
  error: 'تعذر الاتصال',
};

function sameContent(a, b) {
  if (!a || !b) return false;
  const strip = (db) => {
    const { updatedAt, ...rest } = db;
    return JSON.stringify(rest);
  };
  return strip(a) === strip(b);
}

function setCloudStatus(status, error = '') {
  cloudRuntime.status = status;
  cloudRuntime.error = error || '';
  paintSyncChip();
}

function paintSyncChip() {
  document.querySelectorAll('[data-sync-chip]').forEach((el) => {
    el.classList.remove('sync-idle', 'sync-syncing', 'sync-synced', 'sync-error', 'sync-local');
    el.classList.add(`sync-${cloudRuntime.status}`);
    const label = el.querySelector('span');
    if (label) label.textContent = SYNC_LABELS[cloudRuntime.status] || 'سحابي';
    el.title = cloudRuntime.error || SYNC_LABELS[cloudRuntime.status] || '';
  });
}

function canAdoptRemote() {
  const active = document.activeElement;
  const typing = active && ['INPUT', 'TEXTAREA', 'SELECT'].includes(active.tagName);
  return !document.body.classList.contains('modal-open') && !typing;
}

async function pushNow() {
  if (!cloudConfigured()) return false;
  setCloudStatus('syncing');
  try {
    await pushVault(state.db);
    setCloudStatus('synced');
    return true;
  } catch (err) {
    console.warn('cloud push failed', err);
    setCloudStatus('error', err?.message || 'تعذر الحفظ السحابي');
    return false;
  }
}

function scheduleCloudPush() {
  clearTimeout(pushTimer);
  pushTimer = setTimeout(() => { pushNow(); }, 700);
}

async function initialCloudSync() {
  if (!cloudConfigured()) return;
  setCloudStatus('syncing');
  try {
    if (isCloudDirty()) {
      await pushVault(state.db);
    } else {
      const remote = await pullVault();
      if (remote?.data) {
        state.db = normalizeDb(remote.data);
        saveDb(state.db);
      } else {
        await pushVault(state.db);
      }
    }
    setCloudStatus('synced');
  } catch (err) {
    console.warn('initial cloud sync failed', err);
    setCloudStatus('error', err?.message || 'تعذر الاتصال بالسحابة');
  }
}

async function connectFromLink(syncCode) {
  try {
    const currentConfig = getCloudConfig();
    const parsed = parseSyncCode(syncCode);
    if (currentConfig && currentConfig.vaultId === parsed.vaultId && currentConfig.key === parsed.key) {
      return true;
    }
    const remote = await linkVault(syncCode);
    if (remote?.data) {
      state.db = normalizeDb(remote.data);
      saveDb(state.db);
    } else {
      await pushVault(state.db);
    }
    setCloudStatus('synced');
    pendingNotice = 'تم ربط هذا الجهاز بالسحابة وتحميل بياناتك';
    return true;
  } catch (err) {
    console.warn('cloud link failed', err);
    setCloudStatus('error', err?.message || 'تعذر ربط الجهاز بالسحابة');
    pendingNotice = err?.message || 'تعذر ربط الجهاز بالسحابة';
    return false;
  }
}

async function syncNow({ quiet = false } = {}) {
  if (!cloudConfigured()) {
    if (!quiet) toast('الحفظ السحابي غير مفعّل — فعّله من الإعدادات', 'info');
    return false;
  }
  if (cloudRuntime.busy) return false;
  cloudRuntime.busy = true;
  setCloudStatus('syncing');
  try {
    if (isCloudDirty()) await pushVault(state.db);
    const remote = await pullVault();
    if (remote?.data) {
      const remoteDb = normalizeDb(remote.data);
      if (!sameContent(remoteDb, state.db) && canAdoptRemote()) {
        state.db = remoteDb;
        saveDb(state.db);
        setCloudStatus('synced');
        cloudRuntime.busy = false;
        render();
        if (!quiet) toast('تمت المزامنة وتحديث البيانات من السحابة');
        return true;
      }
    }
    setCloudStatus('synced');
    if (!quiet) toast('بياناتك محدّثة سحابياً');
    return true;
  } catch (err) {
    setCloudStatus('error', err?.message || 'تعذر الاتصال بالسحابة');
    if (!quiet) toast(err?.message || 'تعذر الاتصال بالسحابة', 'error');
    return false;
  } finally {
    cloudRuntime.busy = false;
  }
}

export const ctx = {
  get db() {
    return state.db;
  },
  ui: {
    month: currentMonth(),
    search: '',
    propertyFilter: '',
    statusFilter: '',
  },
  save() {
    const ok = saveDb(state.db);
    if (!ok) {
      toast('تعذر حفظ البيانات — قد تكون مساحة التخزين ممتلئة', 'error');
      return false;
    }
    if (cloudConfigured()) {
      setCloudDirty(true);
      scheduleCloudPush();
    }
    return true;
  },
  replaceDb(nextDb) {
    state.db = nextDb;
  },
  refresh({ keepScroll = true } = {}) {
    const y = window.scrollY;
    render();
    if (keepScroll) window.scrollTo(0, y);
  },
  navigate(hash) {
    if (location.hash === hash) render();
    else location.hash = hash;
  },
  lock() {
    state.unlocked = false;
    try {
      sessionStorage.removeItem(SESSION_KEY);
    } catch { /* ignore */ }
    ctx.navigate('#/admin');
    render();
  },
  toast,
  cloud: {
    info() {
      const config = getCloudConfig();
      return {
        configured: !!config,
        vaultId: config?.vaultId || '',
        syncCode: config?.syncCode || '',
        lastSyncedAt: config?.lastSyncedAt || '',
        status: cloudRuntime.status,
        error: cloudRuntime.error,
        adminLink: cloudAdminLink(adminBase()),
      };
    },
    async enable() {
      if (cloudConfigured()) return getCloudConfig();
      const config = await createVault(state.db);
      setCloudStatus('synced');
      return config;
    },
    async link(syncCode) {
      const remote = await linkVault(syncCode);
      if (remote?.data) {
        state.db = normalizeDb(remote.data);
        saveDb(state.db);
      } else {
        await pushVault(state.db);
      }
      setCloudStatus('synced');
      return remote;
    },
    async syncNow(options = {}) {
      return syncNow(options);
    },
    async pushNow() {
      return pushNow();
    },
    disable() {
      clearCloudConfig();
      setCloudStatus('local');
    },
  },
};

/* ------------------------------- الجلسة ------------------------------- */

const SESSION_TTL = 12 * 60 * 60 * 1000;

function isUnlocked() {
  try {
    const raw = sessionStorage.getItem(SESSION_KEY);
    if (!raw) return false;
    const data = JSON.parse(raw);
    return data && Date.now() - Number(data.ts || 0) < SESSION_TTL;
  } catch {
    return false;
  }
}

function setUnlocked() {
  try {
    sessionStorage.setItem(SESSION_KEY, JSON.stringify({ ts: Date.now() }));
  } catch { /* ignore */ }
  state.unlocked = true;
}

/* ------------------------------- التوجيه ------------------------------- */

const ADMIN_PAGES = ['dashboard', 'properties', 'tenants', 'tenant', 'payments', 'links', 'settings'];

function parseRoute() {
  const rawHash = (location.hash || '').replace(/^#/, '');
  const [pathPart, queryPart = ''] = rawHash.split('?');
  const params = new URLSearchParams(queryPart);
  const raw = pathPart.replace(/^\/+/, '');
  const sync = params.get('s') || '';
  if (!raw) return { kind: 'admin', page: 'dashboard', sub: '', sync };
  const seg = raw.split('/').filter(Boolean);
  if (seg[0] === 't') {
    return { kind: 'tenant', id: seg[1] || '', payload: seg[2] || '', sync: '' };
  }
  if (seg[0] === 'r') {
    return { kind: 'receipt', id: '', payload: seg[1] || '', sync: '' };
  }
  const page = seg[0] === 'admin' ? seg[1] || 'dashboard' : seg[0];
  if (page === 'tenant') return { kind: 'admin', page: 'tenant', id: seg[2] || '', sync };
  if (ADMIN_PAGES.includes(page)) return { kind: 'admin', page, id: seg[2] || '', sync };
  return { kind: 'admin', page: 'dashboard', sub: '', sync };
}

export function adminBase() {
  return `${location.origin}${location.pathname}`.replace(/index\.html?$/i, '');
}

function cleanSyncParam() {
  if (!parseRoute().sync) return;
  try {
    history.replaceState(null, '', `${location.pathname}${location.search}#/admin`);
  } catch {
    /* ignore */
  }
}

/* ------------------------------- الدخول ------------------------------- */

function loginView() {
  const isDefaultPin = String(state.db.settings.pin || DEFAULT_PIN) === DEFAULT_PIN;
  const pinHint = isDefaultPin
    ? `الرقم السري الافتراضي <b dir="ltr">${DEFAULT_PIN}</b> — يمكنك تغييره من الإعدادات بعد الدخول.`
    : 'أدخل الرقم السري الخاص بلوحة الإدارة.';
  const cloudOn = cloudConfigured();
  return `<div class="auth">
    <section class="auth-art">
      ${brandLockup('إدارة العقارات وتحصيل الإيجارات')}
      <div class="auth-copy">
        <h1>إيجاراتك تحت السيطرة،<br><em>ودفعاتك واضحة</em> كل شهر.</h1>
        <p>لوحة واحدة لمتابعة العقارات والمستأجرين، وتسجيل الدفعات، وإرسال تذكيرات واتساب للمتأخرين، مع كشف حساب احترافي لكل مستأجر.</p>
        <ul class="auth-points">
          <li><span class="tick">${icon('check')}</span>سجل دفعات شهري مع تنبيه فوري للمتأخرات</li>
          <li><span class="tick">${icon('check')}</span>رابط خاص لكل مستأجر يعرض سجله وانتظامه برسم بياني</li>
          <li><span class="tick">${icon('check')}</span>حفظ سحابي تلقائي يفتح بياناتك من أي جهاز</li>
        </ul>
      </div>
      <div class="auth-preview" aria-hidden="true">
        <div class="auth-preview-head"><span>تحصيل هذا الشهر</span><span>${esc(monthLabel(currentMonth()))}</span></div>
        <div class="auth-preview-value" dir="ltr">38,700 <span>ر.س</span></div>
        <div class="auth-preview-bars">
          <i style="height:46%"></i><i style="height:62%"></i><i style="height:54%"></i><i style="height:78%"></i><i style="height:70%"></i><i style="height:92%"></i><i style="height:84%"></i><i style="height:100%"></i>
        </div>
        <div class="auth-preview-foot"><span>نسبة التحصيل 91%</span><span>12 شهراً</span></div>
      </div>
    </section>
    <section class="auth-panel">
      <div class="auth-card card">
        <span class="auth-lock">${icon('lock')}</span>
        <h2>دخول لوحة الإدارة</h2>
        <p>هذه المساحة خاصة بإدارة العقارات. أدخل الرقم السري للمتابعة.</p>
        <form class="pin-form" id="pin-form" novalidate>
          <div class="pin-inputs" id="pin-inputs">
            ${Array.from({ length: 6 }, (_, i) => `<input class="pin-cell" type="password" inputmode="numeric" autocomplete="${i === 0 ? 'one-time-code' : 'off'}" maxlength="1" aria-label="الرقم ${i + 1}" data-i="${i}">`).join('')}
          </div>
          <p class="form-error" id="pin-error" role="alert"></p>
          <button class="btn btn-primary btn-block" type="submit">${icon('lock')} دخول إلى اللوحة</button>
        </form>
        <p class="auth-hint">${pinHint}</p>
      </div>
      <p class="auth-foot">${APP_NAME} — ${cloudOn ? 'بياناتك محفوظة سحابياً وتُحدَّث تلقائياً بين أجهزتك.' : 'بياناتك محفوظة في هذا المتصفح فقط. فعّل الحفظ السحابي من الإعدادات لتفتحها من أي جهاز.'}</p>
    </section>
  </div>`;
}

function bindLogin() {
  const form = document.getElementById('pin-form');
  const inputs = [...document.querySelectorAll('.pin-cell')];
  const errorEl = document.getElementById('pin-error');
  if (!form || !inputs.length) return;

  const value = () => inputs.map((i) => i.value).join('');
  const focusAt = (index) => {
    const target = inputs[Math.max(0, Math.min(inputs.length - 1, index))];
    if (target) {
      target.focus();
      target.select();
    }
  };
  const paint = () => inputs.forEach((i) => i.classList.toggle('is-filled', !!i.value));

  inputs.forEach((input, index) => {
    input.addEventListener('input', () => {
      input.value = input.value.replace(/\D/g, '').slice(-1);
      paint();
      errorEl.textContent = '';
      if (input.value && index < inputs.length - 1) focusAt(index + 1);
      if (value().length === inputs.length) setTimeout(() => form.requestSubmit(), 80);
    });
    input.addEventListener('keydown', (ev) => {
      if (ev.key === 'Backspace' && !input.value && index > 0) {
        ev.preventDefault();
        inputs[index - 1].value = '';
        paint();
        focusAt(index - 1);
      }
      if (ev.key === 'ArrowLeft') { ev.preventDefault(); focusAt(index + 1); }
      if (ev.key === 'ArrowRight') { ev.preventDefault(); focusAt(index - 1); }
    });
    input.addEventListener('paste', (ev) => {
      ev.preventDefault();
      const text = (ev.clipboardData?.getData('text') || '').replace(/\D/g, '').slice(0, inputs.length);
      if (!text) return;
      inputs.forEach((el, i) => { el.value = text[i] || ''; });
      paint();
      focusAt(text.length);
      if (text.length === inputs.length) setTimeout(() => form.requestSubmit(), 80);
    });
    input.addEventListener('focus', () => input.select());
  });

  form.addEventListener('submit', (ev) => {
    ev.preventDefault();
    const entered = value();
    if (entered.length < 4) {
      errorEl.textContent = 'أدخل الرقم السري كاملاً.';
      return;
    }
    if (checkPin(state.db, entered)) {
      setUnlocked();
      render();
      return;
    }
    const card = document.querySelector('.auth-card');
    if (card) {
      card.classList.add('shake');
      setTimeout(() => card.classList.remove('shake'), 450);
    }
    errorEl.textContent = 'الرقم السري غير صحيح. حاول مرة أخرى.';
    inputs.forEach((i) => { i.value = ''; i.classList.remove('is-filled'); });
    focusAt(0);
  });

  setTimeout(() => focusAt(0), 120);
}

/* ------------------------------- الرسم ------------------------------- */

async function render() {
  const route = parseRoute();
  if (route.kind === 'receipt') {
    document.title = `سند استلام دفعة — ${APP_NAME}`;
    const view = await renderPublicReceipt(route);
    appEl.innerHTML = view.html;
    if (view.bind) view.bind(appEl);
    window.scrollTo(0, 0);
    return;
  }
  if (route.kind === 'tenant') {
    state.unlocked = isUnlocked();
    document.title = `كشف حساب المستأجر — ${APP_NAME}`;
    const token = ++state.tenantToken;
    try {
      const view = await renderTenantView(route, state.db);
      if (token !== state.tenantToken) return;
      appEl.innerHTML = view.html;
      if (view.bind) view.bind(appEl);
    } catch (err) {
      console.error(err);
      appEl.innerHTML = `<div class="public-page"><main class="public-main"><div class="card" style="margin-top:40px"><div class="empty"><div class="empty-icon">${icon('alert')}</div><h3>تعذر عرض كشف الحساب</h3><p>${esc(err?.message || 'الرابط غير صالح')}</p><a class="btn btn-primary" href="#/admin">العودة للوحة الإدارة</a></div></div></main></div>`;
    }
    window.scrollTo(0, 0);
    return;
  }

  state.unlocked = isUnlocked();
  if (!state.unlocked) {
    document.title = `دخول لوحة الإدارة — ${APP_NAME}`;
    appEl.innerHTML = loginView();
    bindLogin();
    return;
  }

  document.title = `${route.page === 'dashboard' ? 'لوحة التحكم' : pageTitle(route.page)} — ${APP_NAME}`;
  appEl.innerHTML = renderAdmin(state.db, route, ctx);
  bindAdmin(appEl, state.db, route, ctx);
  paintSyncChip();
}

function pageTitle(page) {
  return {
    dashboard: 'لوحة التحكم',
    properties: 'العقارات',
    tenants: 'المستأجرون',
    tenant: 'ملف المستأجر',
    payments: 'الدفعات',
    links: 'روابط المستأجرين',
    settings: 'الإعدادات',
  }[page] || 'لوحة التحكم';
}

/* ------------------------------- المزامنة الدورية ------------------------------- */

let loopsStarted = false;

function startSyncLoops() {
  if (loopsStarted) return;
  loopsStarted = true;

  setInterval(() => {
    if (!document.hidden && state.unlocked && cloudConfigured() && parseRoute().kind === 'admin') syncNow({ quiet: true });
  }, 60000);

  document.addEventListener('visibilitychange', () => {
    if (!document.hidden && state.unlocked && cloudConfigured() && parseRoute().kind === 'admin') syncNow({ quiet: true });
  });

  window.addEventListener('online', () => {
    if (!cloudConfigured() || !state.unlocked) return;
    if (isCloudDirty()) pushNow();
    else syncNow({ quiet: true });
  });
}

/* ------------------------------- الإقلاع ------------------------------- */

function bootError(message) {
  appEl.innerHTML = `<div class="auth-panel" style="min-height:100vh">
    <div class="auth-card card" style="text-align:center">
      <span class="auth-lock" style="margin-inline:auto">${icon('alert')}</span>
      <h2>تعذر تشغيل التطبيق</h2>
      <p style="margin-top:8px;color:var(--muted);font-size:13px">${esc(message)}</p>
      <button class="btn btn-primary btn-block" style="margin-top:18px" onclick="location.reload()">إعادة المحاولة</button>
    </div>
  </div>`;
}

async function start() {
  try {
    const route = parseRoute();
    let linked = false;
    if (route.kind === 'admin' && route.sync) {
      linked = await connectFromLink(route.sync);
      cleanSyncParam();
    }

    await render();
    startSyncLoops();

    if (route.kind === 'admin' && cloudConfigured() && !linked) {
      const before = JSON.stringify({ ...state.db, updatedAt: null });
      initialCloudSync().then(() => {
        const after = JSON.stringify({ ...state.db, updatedAt: null });
        if (canAdoptRemote() && (before !== after || cloudRuntime.status === 'error')) {
          render();
        } else {
          paintSyncChip();
        }
      });
    }

    if (pendingNotice) {
      const isError = cloudRuntime.status === 'error';
      setTimeout(() => toast(pendingNotice, isError ? 'error' : 'success'), 450);
    }

    if ('serviceWorker' in navigator && location.protocol.startsWith('http')) {
      window.addEventListener('load', () => {
        navigator.serviceWorker.register('./sw.js').catch(() => {});
      });
    }
  } catch (err) {
    console.error(err);
    bootError('حدث خطأ غير متوقع أثناء تحميل البيانات. حاول تحديث الصفحة.');
  }
}

window.addEventListener('hashchange', async () => {
  document.body.classList.remove('nav-open');
  const route = parseRoute();
  if (route.kind === 'admin' && route.sync) {
    await connectFromLink(route.sync);
    cleanSyncParam();
  }
  render();
});

document.addEventListener('keydown', (ev) => {
  if (ev.key === 'Escape') document.body.classList.remove('nav-open');
});

window.IQAR = { ctx, get db() { return state.db; }, cloudRuntime };

start();
