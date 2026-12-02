/* =====================================================================
   عقار — نقطة التشغيل والتوجيه والمزامنة السحابية
   ===================================================================== */

import {
  APP_NAME, SESSION_KEY, DEFAULT_PAY_METHOD, loadDb, saveDb, checkPin, currentMonth,
  monthLabel, normalizeDb, escapeHTML as esc,
} from './core.js';
import {
  applySiteConfig, clearCloudConfig, cloudAdminLink, cloudConfigured, createVault, getCloudConfig,
  getSiteStatus, isCloudDirty, linkVault, loginSite, parseSyncCode, pullVault, pushVault,
  registerSite as registerSiteCloud, setCloudDirty,
} from './cloud.js';
import { confirmDialog, icon, brandLockup, toast } from './ui.js';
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
  siteAvailable: false,
  siteCheckedAt: 0,
  provisioning: false,
};

let pendingNotice = '';
let pushTimer = null;
let provisionTimer = null;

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

const DEMO_TENANT_IDS = ['tn_ahmad', 'tn_sara', 'tn_khaled', 'tn_noura', 'tn_aziz', 'tn_ufuq', 'tn_majed'];
const DEMO_PROPERTY_IDS = ['pr_nakheel', 'pr_yasmin', 'pr_waha'];
const DEMO_TENANT_NAMES = ['أحمد عبدالله الشمري', 'سارة محمد العتيبي', 'خالد سعد القحطاني', 'نورة فهد الدوسري', 'عبدالعزيز ناصر الحربي', 'شركة أفق التجارية', 'ماجد عمر الزهراني'];
const DEMO_PROPERTY_NAMES = ['عمارة النخيل', 'فيلا الياسمين', 'مجمع الواحة التجاري'];

function hasAnyData(db = state.db) {
  return !!db && (db.properties.length > 0 || db.tenants.length > 0 || db.payments.length > 0);
}

function hasNonBankPayments(rawDb) {
  return Array.isArray(rawDb?.payments) && rawDb.payments.some((p) => p.method !== DEFAULT_PAY_METHOD);
}

function hasNonFirstDueDay(rawDb) {
  return Array.isArray(rawDb?.tenants) && rawDb.tenants.some((t) => Number(t.dueDay) !== 1);
}

function hasLegacyCloudData(rawDb) {
  return hasNonBankPayments(rawDb) || hasNonFirstDueDay(rawDb);
}

function isPristineDemo(db) {
  if (!db || !db.isDemo) return false;
  const tenantIds = db.tenants.map((t) => t.id).sort().join('|');
  const expectedTenants = DEMO_TENANT_IDS.slice().sort().join('|');
  const propertyIds = db.properties.map((p) => p.id).sort().join('|');
  const expectedProperties = DEMO_PROPERTY_IDS.slice().sort().join('|');
  const tenantNames = db.tenants.map((t) => t.name).sort().join('|');
  const expectedTenantNames = DEMO_TENANT_NAMES.slice().sort().join('|');
  const propertyNames = db.properties.map((p) => p.name).sort().join('|');
  const expectedPropertyNames = DEMO_PROPERTY_NAMES.slice().sort().join('|');
  return tenantIds === expectedTenants
    && propertyIds === expectedProperties
    && tenantNames === expectedTenantNames
    && propertyNames === expectedPropertyNames
    && db.payments.length <= 73;
}

function hasLocalEdits() {
  if (!state.db) return false;
  if (!state.db.isDemo) return hasAnyData(state.db);
  try {
    if (localStorage.getItem('iqar.edited.v1') === '1') return true;
  } catch { /* ignore */ }
  return !isPristineDemo(state.db);
}

async function checkSiteAvailability(force = false) {
  if (cloudConfigured()) {
    cloudRuntime.siteAvailable = true;
    return true;
  }
  const now = Date.now();
  if (!force && now - cloudRuntime.siteCheckedAt < 30000) return cloudRuntime.siteAvailable;
  try {
    cloudRuntime.siteAvailable = await getSiteStatus();
    cloudRuntime.siteCheckedAt = now;
    return cloudRuntime.siteAvailable;
  } catch (err) {
    console.warn('site status unavailable', err);
    return null;
  }
}

async function registerCurrentSite(force = null) {
  if (!cloudConfigured()) return false;
  const config = getCloudConfig();
  const useForce = force === null ? hasLocalEdits() : force;
  try {
    await registerSiteCloud(state.db.settings.pin, config.vaultId, config.key, useForce);
    cloudRuntime.siteAvailable = true;
    return true;
  } catch (err) {
    console.warn('site register failed', err);
    if (err?.status === 409) {
      cloudRuntime.siteAvailable = true;
      if (!useForce) {
        try {
          const site = await loginSite(state.db.settings.pin);
          if (site.vaultId !== config.vaultId) {
            const mode = await loadSiteIntoState(site);
            if (mode !== 'cancelled' && state.unlocked && canAdoptRemote()) render();
          }
        } catch (switchError) {
          console.warn('site switch failed', switchError);
        }
      }
    }
    return false;
  }
}

async function provisionSite() {
  if (cloudRuntime.provisioning || cloudConfigured() || !state.unlocked) return false;
  if (!hasLocalEdits() || !hasAnyData()) return false;
  cloudRuntime.provisioning = true;
  try {
    const config = await createVault(state.db);
    await registerSiteCloud(state.db.settings.pin, config.vaultId, config.key);
    cloudRuntime.siteAvailable = true;
    setCloudStatus('synced');
    toast('تم تفعيل الحفظ السحابي تلقائياً — بياناتك متاحة من أي جهاز بنفس الرقم السري');
    if (!document.body.classList.contains('modal-open') && state.unlocked) render();
    return true;
  } catch (err) {
    console.warn('auto provision failed', err);
    setCloudStatus('error', err?.message || 'تعذر تفعيل الحفظ السحابي');
    return false;
  } finally {
    cloudRuntime.provisioning = false;
  }
}

async function autoProvisionIfNeeded() {
  if (cloudConfigured() || cloudRuntime.provisioning || !state.unlocked) return false;
  if (!hasLocalEdits() || !hasAnyData()) return false;
  const available = await checkSiteAvailability(true);
  if (available !== false) return false;
  return provisionSite();
}

function scheduleAutoProvision() {
  if (cloudConfigured() || !state.unlocked) return;
  if (!hasLocalEdits() || !hasAnyData()) return;
  clearTimeout(provisionTimer);
  provisionTimer = setTimeout(() => { autoProvisionIfNeeded(); }, 1500);
}

async function loadSiteIntoState(site) {
  applySiteConfig(site);
  let remote;
  try {
    remote = await pullVault();
  } catch (err) {
    clearCloudConfig();
    throw err;
  }
  const remoteDb = remote?.data ? normalizeDb(remote.data) : null;
  const remoteHadLegacy = hasLegacyCloudData(remote?.data);
  const localEdited = hasLocalEdits();

  if (!remoteDb) {
    await pushVault(state.db);
    cloudRuntime.siteAvailable = true;
    setCloudStatus('synced');
    return 'pushed';
  }

  if (localEdited && isPristineDemo(remoteDb)) {
    await pushVault(state.db);
    cloudRuntime.siteAvailable = true;
    setCloudStatus('synced');
    return 'uploaded';
  }

  if (localEdited && !isPristineDemo(remoteDb)) {
    const proceed = await confirmDialog({
      title: 'تحميل بياناتك السحابية',
      message: 'يوجد بيانات محلية على هذا الجهاز، وبيانات سحابية مرتبطة بهذا الرقم السري. تحميل السحابة سيستبدل البيانات المحلية.',
      confirmText: 'تحميل البيانات السحابية',
      danger: true,
    });
    if (!proceed) {
      clearCloudConfig();
      return 'cancelled';
    }
  }

  state.db = remoteDb;
  saveDb(state.db);
  if (remoteHadLegacy) await pushVault(state.db);
  cloudRuntime.siteAvailable = true;
  setCloudStatus('synced');
  return 'pulled';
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
        const remoteDb = normalizeDb(remote.data);
        const remoteHadLegacy = hasLegacyCloudData(remote.data);
        if (hasLocalEdits() && isPristineDemo(remoteDb)) {
          await pushVault(state.db);
        } else {
          state.db = remoteDb;
          saveDb(state.db);
          if (remoteHadLegacy) await pushVault(state.db);
        }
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
      const remoteHadLegacy = hasLegacyCloudData(remote.data);
      state.db = normalizeDb(remote.data);
      saveDb(state.db);
      if (remoteHadLegacy) await pushVault(state.db);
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
      const remoteHadLegacy = hasLegacyCloudData(remote.data);
      if (!sameContent(remoteDb, state.db) && canAdoptRemote()) {
        state.db = remoteDb;
        saveDb(state.db);
        if (remoteHadLegacy) await pushVault(state.db);
        setCloudStatus('synced');
        cloudRuntime.busy = false;
        render();
        if (!quiet) toast('تمت المزامنة وتحديث البيانات من السحابة');
        return true;
      }
      if (remoteHadLegacy && sameContent(remoteDb, state.db)) {
        await pushVault(state.db);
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
    } else {
      try {
        localStorage.setItem('iqar.edited.v1', '1');
      } catch { /* ignore */ }
      scheduleAutoProvision();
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
        siteAvailable: cloudRuntime.siteAvailable,
        adminLink: cloudAdminLink(adminBase()),
      };
    },
    async enable() {
      if (cloudConfigured()) return getCloudConfig();
      const config = await createVault(state.db);
      try {
        await registerSiteCloud(state.db.settings.pin, config.vaultId, config.key, true);
        cloudRuntime.siteAvailable = true;
      } catch (err) {
        console.warn('site register after enable failed', err);
      }
      setCloudStatus('synced');
      return config;
    },
    async link(syncCode) {
      const remote = await linkVault(syncCode);
      if (remote?.data) {
        const remoteHadLegacy = hasLegacyCloudData(remote.data);
        state.db = normalizeDb(remote.data);
        saveDb(state.db);
        if (remoteHadLegacy) await pushVault(state.db);
      } else {
        await pushVault(state.db);
      }
      try {
        await registerCurrentSite(true);
      } catch (err) {
        console.warn('site register after link failed', err);
      }
      setCloudStatus('synced');
      return remote;
    },
    async registerSite() {
      return registerCurrentSite(true);
    },
    async loadSite() {
      return checkSiteAvailability(true);
    },
    async loadFromPin(pin) {
      const site = await loginSite(pin);
      const result = await loadSiteIntoState(site);
      if (result !== 'cancelled') cloudRuntime.siteAvailable = true;
      return result;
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
  const pinHint = 'أدخل الرقم السري الخاص بلوحة الإدارة. يمكنك تغييره من الإعدادات بعد الدخول.';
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
      <p class="auth-foot">${APP_NAME} — ${cloudOn ? 'بياناتك محفوظة سحابياً وتُحدَّث تلقائياً بين أجهزتك.' : 'أدخل الرقم السري — ستُحمَّل بياناتك السحابية تلقائياً إن كانت مفعّلة، وإلا ستعمل بالبيانات المحلية.'}</p>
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

  let busy = false;

  form.addEventListener('submit', async (ev) => {
    ev.preventDefault();
    if (busy) return;
    const entered = value();
    if (entered.length < 4) {
      errorEl.textContent = 'أدخل الرقم السري كاملاً.';
      return;
    }

    busy = true;
    const submitButton = form.querySelector('button[type="submit"]');
    const originalLabel = submitButton ? submitButton.innerHTML : '';
    if (submitButton) {
      submitButton.disabled = true;
      submitButton.textContent = 'جارٍ التحقق…';
    }
    errorEl.textContent = '';

    let siteMissing = false;
    let cloudWarning = false;

    try {
      if (!cloudConfigured()) {
        let siteExists = false;
        try {
          siteExists = await getSiteStatus();
        } catch (statusError) {
          console.warn('site status check failed', statusError);
          cloudWarning = true;
        }

        if (siteExists) {
          try {
            const site = await loginSite(entered);
            const result = await loadSiteIntoState(site);
            if (result === 'cancelled') {
              errorEl.textContent = 'أُلغي تحميل البيانات السحابية.';
              return;
            }
            cloudRuntime.siteAvailable = true;
            setUnlocked();
            render();
            toast(result === 'uploaded'
              ? 'تم رفع بيانات هذا الجهاز إلى السحابة — ستظهر على كل أجهزتك'
              : 'تم تحميل بياناتك السحابية — نفس البيانات على كل أجهزتك');
            return;
          } catch (err) {
            if (err?.status === 401 || err?.status === 429) {
              errorEl.textContent = err.message || 'الرقم السري لا يطابق بياناتك السحابية.';
              return;
            }
            if (err?.status === 404) {
              siteMissing = true;
            } else {
              console.warn('site login unavailable', err);
              cloudWarning = true;
            }
          }
        } else {
          siteMissing = true;
        }
      }

      if (checkPin(state.db, entered)) {
        setUnlocked();
        render();
        if (siteMissing && hasLocalEdits() && hasAnyData()) setTimeout(() => autoProvisionIfNeeded(), 500);
        else if (cloudWarning) toast('تعذر التحقق من السحابة الآن — تم الدخول بالبيانات المحلية', 'info');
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
    } finally {
      busy = false;
      if (submitButton) {
        submitButton.disabled = false;
        submitButton.innerHTML = originalLabel;
      }
    }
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
        if (cloudRuntime.status === 'synced') registerCurrentSite();
      });
    } else if (route.kind === 'admin' && cloudConfigured() && linked) {
      registerCurrentSite();
    } else if (route.kind === 'admin') {
      checkSiteAvailability().then(async (available) => {
        if (available === null) return;
        if (available) {
          if (state.unlocked && canAdoptRemote()) render();
          return;
        }
        await autoProvisionIfNeeded();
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


