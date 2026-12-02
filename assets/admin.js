/* =====================================================================
   عقار — واجهة الإدارة
   ===================================================================== */

import {
  APP_NAME, CURRENCIES, DEFAULT_PAY_METHOD, PROPERTY_TYPES, DEFAULT_PIN, DEFAULT_WA_TEMPLATE, DEFAULT_RECEIPT_TEMPLATE,
  addMonths, buildReceiptNotification, buildReceiptPayload, buildReminder, buildTenantPayload, checkPin, collectionSummary,
  computeTenant, createEmptyDb, currencySymbol, currentMonth, dateLabel, dateTimeLabel, daysBetween, dueDateFor,
  encodePayload, escapeHTML as e, formatMoney, formatNumber, formatPercent, isoOf, lateTenants,
  fillTemplate, isCompactViewport, monthLabel, monthLabelShort, monthOf, monthlySeries, normalizeDb, paymentsCsv, propertyStats,
  receiptLink, receiptNumber, tenantLink, tenantRows, todayISO, upcomingDues, waLink, paymentsForTenant,
} from './core.js';
import {
  avatar, badge, brandLockup, brandMark, closeModal, confirmDialog, copyText, debounce, downloadFile,
  emptyState, field, formToObject, icon, openModal, printHTML, readFileText, selectField, statusBadge, textareaField, toast,
} from './ui.js';
import { barChart, gauge, miniLegend, progressBar } from './charts.js';
import { renderReceiptSheet } from './receipt.js';
import { createShortReceipt, shortReceiptLink } from './cloud.js';

const NAV = [
  { page: 'dashboard', label: 'لوحة التحكم', icon: 'dashboard' },
  { page: 'properties', label: 'العقارات', icon: 'building' },
  { page: 'tenants', label: 'المستأجرون', icon: 'users' },
  { page: 'payments', label: 'الدفعات', icon: 'wallet' },
  { page: 'links', label: 'روابط المستأجرين', icon: 'link' },
  { page: 'settings', label: 'الإعدادات', icon: 'settings' },
];

const PAGE_META = {
  dashboard: { title: 'لوحة التحكم', sub: 'ملخص الأداء والتحصيل' },
  properties: { title: 'العقارات', sub: 'إدارة العقارات والوحدات' },
  tenants: { title: 'المستأجرون', sub: 'عقود الإيجار وبيانات التواصل' },
  payments: { title: 'الدفعات', sub: 'تسجيل ومتابعة الإيجارات الشهرية' },
  links: { title: 'روابط المستأجرين', sub: 'كشف حساب خاص لكل مستأجر' },
  settings: { title: 'الإعدادات', sub: 'بيانات المكتب والنسخ الاحتياطي' },
  tenant: { title: 'ملف المستأجر', sub: 'السجل المالي وحالة السداد' },
};

const SYNC_LABELS = {
  idle: 'سحابي',
  syncing: 'جارٍ الحفظ…',
  synced: 'محفوظ سحابياً',
  error: 'تعذر الاتصال',
  local: 'محلي',
};

let current = { db: null, route: null, ctx: null };

const money = (db, value) => formatMoney(value, db.settings.currency);
const num = (db, value) => formatNumber(value);
const cur = (db) => currencySymbol(db.settings.currency);

function siteBase() {
  return `${location.origin}${location.pathname}`.replace(/index\.html?$/i, '');
}

function propertyOf(db, id) {
  return db.properties.find((p) => p.id === id) || null;
}

function tenantOf(db, id) {
  return db.tenants.find((t) => t.id === id) || null;
}

function activeTenants(db) {
  return db.tenants.filter((t) => t.status !== 'ended');
}

/* =====================================================================
   الهيكل العام
   ===================================================================== */

export function renderAdmin(db, route, ctx) {
  current = { db, route, ctx };
  const page = route.page || 'dashboard';
  const content = page === 'tenant'
    ? tenantProfilePage(db, route)
    : {
      dashboard: dashboardPage,
      properties: propertiesPage,
      tenants: tenantsPage,
      payments: paymentsPage,
      links: linksPage,
      settings: settingsPage,
    }[page](db);

  return `<div class="admin-shell">
    <div class="nav-scrim" data-act="nav-close"></div>
    ${sidebar(db, page)}
    <div class="admin-main">
      ${topbar(db, page, route)}
      <main class="admin-content" id="admin-content">${content}</main>
    </div>
    <input type="file" id="import-file" accept="application/json,.json" class="hidden">
  </div>`;
}

function sidebar(db, page) {
  const tenantCount = activeTenants(db).length;
  return `<aside class="sidebar" aria-label="التنقل الرئيسي">
    <div class="brand-lockup">
      ${brandMark(42)}
      <div class="brand-text"><strong>عقار</strong><span>لوحة إدارة العقارات</span></div>
    </div>
    <nav class="side-nav">
      <div class="nav-label">الإدارة</div>
      ${NAV.map((item) => {
        const count = item.page === 'tenants' ? tenantCount : 0;
        return `<a class="nav-item ${page === item.page || (page === 'tenant' && item.page === 'tenants') ? 'is-active' : ''}" href="#/admin${item.page === 'dashboard' ? '' : `/${item.page}`}">
          ${icon(item.icon)}<span>${item.label}</span>
          ${count ? `<span class="nav-count">${count}</span>` : ''}
        </a>`;
      }).join('')}
      <div class="nav-label">البيانات</div>
      <a class="nav-item" href="#/admin/settings">${icon('database')}<span>النسخ الاحتياطي</span></a>
    </nav>
    <div class="side-foot">
      <div class="side-user">
        <span class="avatar">${e((db.settings.ownerName || db.settings.managementName || 'ع').slice(0, 2))}</span>
        <div class="side-user-info">
          <strong>${e(db.settings.ownerName || 'مالك العقارات')}</strong>
          <span>${e(db.settings.managementName || 'إدارة عقار')}</span>
        </div>
      </div>
      <div class="side-actions">
        <button class="side-btn" type="button" data-act="lock">${icon('lock')} قفل</button>
        <a class="side-btn" href="#/admin/settings">${icon('settings')} إعدادات</a>
      </div>
      <p class="side-note">بياناتك محفوظة على هذا المتصفح — خذ نسخة احتياطية دورياً.</p>
    </div>
  </aside>`;
}

function topbar(db, page, route) {
  const meta = PAGE_META[page] || PAGE_META.dashboard;
  const cloud = current.ctx?.cloud?.info?.() || { configured: false, status: 'local' };
  const cloudChip = cloud.configured
    ? `<button class="sync-chip sync-${cloud.status}" type="button" data-act="sync-now" data-sync-chip title="${e(cloud.error || 'مزامنة الآن')}">${icon(cloud.status === 'error' ? 'cloud-off' : 'cloud-check')}<span>${e(SYNC_LABELS[cloud.status] || 'سحابي')}</span></button>`
    : '';
  return `<header class="topbar">
    <button class="icon-btn menu-btn" type="button" data-act="nav-open" aria-label="فتح القائمة">${icon('menu')}</button>
    <div class="topbar-title">
      <h1>${meta.title}</h1>
      <p>${meta.sub}</p>
    </div>
    <div class="topbar-actions">
      ${cloudChip}
      <span class="today-chip">${icon('calendar')} ${e(dateLabel(todayISO(), { weekday: true }))}</span>
      <button class="icon-btn" type="button" data-act="lock" title="قفل اللوحة" aria-label="قفل اللوحة">${icon('lock')}</button>
      <span class="avatar avatar-sm" title="${e(db.settings.ownerName || 'المالك')}">${e((db.settings.ownerName || db.settings.managementName || 'ع').slice(0, 2))}</span>
    </div>
  </header>`;
}

/* =====================================================================
   لوحة التحكم
   ===================================================================== */

function dashboardPage(db) {
  if (!db.properties.length && !db.tenants.length) return `${cloudBannerHTML()}${onboarding(db)}`;

  const today = todayISO();
  const month = currentMonth();
  const compact = isCompactViewport();
  const months = compact ? 6 : 12;
  const summary = collectionSummary(db, month, today);
  const series = monthlySeries(db, months, today, db.settings.currency);
  const late = lateTenants(db, db.settings, today);
  const arrears = late.reduce((sum, item) => sum + item.fin.arrears, 0);
  const active = activeTenants(db);
  const rentRoll = active.filter((t) => monthOf(t.startDate) <= month).reduce((sum, t) => sum + t.rent, 0);
  const upcoming = upcomingDues(db, db.settings, 14, today).slice(0, 5);

  const kpis = `<div class="kpi-grid">
    <article class="kpi">
      <div class="kpi-top"><span class="kpi-label">التحصيل هذا الشهر</span><span class="kpi-ico">${icon('wallet')}</span></div>
      <div class="kpi-value">${num(db, summary.collected)} <span class="unit">${e(cur(db))}</span></div>
      <div class="kpi-sub">${progressBar(summary.rate)} <span>${formatPercent(summary.rate)} من ${num(db, summary.expected)}</span></div>
    </article>
    <article class="kpi">
      <div class="kpi-top"><span class="kpi-label">إجمالي المتأخرات</span><span class="kpi-ico tone-danger">${icon('alert')}</span></div>
      <div class="kpi-value">${num(db, arrears)} <span class="unit">${e(cur(db))}</span></div>
      <div class="kpi-sub">${late.length ? `<span class="down">${late.length}</span> مستأجر بحاجة إلى متابعة` : 'لا توجد متأخرات — أداء ممتاز'}</div>
    </article>
    <article class="kpi">
      <div class="kpi-top"><span class="kpi-label">الإيجار الشهري المتوقع</span><span class="kpi-ico tone-gold">${icon('building')}</span></div>
      <div class="kpi-value">${num(db, rentRoll)} <span class="unit">${e(cur(db))}</span></div>
      <div class="kpi-sub">${active.length} مستأجر نشط في ${db.properties.length} عقار</div>
    </article>
    <article class="kpi">
      <div class="kpi-top"><span class="kpi-label">مستأجرون سددوا هذا الشهر</span><span class="kpi-ico tone-info">${icon('users')}</span></div>
      <div class="kpi-value">${summary.paidCount} <span class="unit">من ${summary.tenantsCount}</span></div>
      <div class="kpi-sub">${summary.partialCount ? `${summary.partialCount} دفعة جزئية` : 'لا دفعات جزئية'} ${summary.unpaidCount ? `· ${summary.unpaidCount} بدون سداد` : ''}</div>
    </article>
  </div>`;

  const chartCard = `<section class="card">
    <div class="card-head">
      <div><h3>التحصيل مقابل المطلوب</h3><p>آخر ${months} ${months === 6 ? 'أشهر' : 'شهراً'} — ${e(monthLabel(month))} حتى الآن</p></div>
      <a class="head-link" href="#/admin/payments">سجل الدفعات ${icon('chevron-left')}</a>
    </div>
    <div class="card-body">${barChart(series, { currency: db.settings.currency, compact })}</div>
  </section>`;

  const gaugeCard = `<section class="card">
    <div class="card-head"><div><h3>نسبة التحصيل</h3><p>${e(monthLabel(month))}</p></div>${badge(summary.rate >= 0.9 ? 'ممتاز' : summary.rate >= 0.7 ? 'جيد' : 'يحتاج متابعة', summary.rate >= 0.9 ? 'success' : summary.rate >= 0.7 ? 'warning' : 'danger')}</div>
    <div class="card-body">
      ${gauge({ ratio: summary.rate, caption: 'نسبة التحصيل', sub: `${num(db, summary.collected)} من ${num(db, summary.expected)}` })}
      ${miniLegend([
        { color: 'var(--green-600)', label: 'سددوا كاملاً', value: summary.paidCount },
        { color: 'var(--gold)', label: 'جزئي', value: summary.partialCount },
        { color: '#d7cbb6', label: 'بدون سداد', value: summary.unpaidCount },
      ])}
    </div>
  </section>`;

  const lateCard = `<section class="card">
    <div class="card-head">
      <div><h3>متأخرات تحتاج متابعة</h3><p>مرتبة حسب المبلغ المستحق</p></div>
      ${late.length ? `<button class="btn btn-sm btn-soft" type="button" data-act="remind-all">${icon('whatsapp')} تذكير الجميع</button>` : ''}
    </div>
    ${late.length ? `<div class="list-rows">${late.slice(0, 5).map((item) => lateRow(db, item)).join('')}</div>` : `<div class="empty" style="padding:34px 20px"><div class="empty-icon">${icon('check')}</div><h3>لا توجد متأخرات</h3><p>جميع المستأجرين منتظمون في السداد حتى الآن.</p></div>`}
    ${late.length > 5 ? `<div class="card-foot"><span class="small muted">و${late.length - 5} حالة أخرى</span><a class="head-link" href="#/admin/tenants">عرض الكل</a></div>` : ''}
  </section>`;

  const upcomingCard = `<section class="card">
    <div class="card-head"><div><h3>استحقاقات قريبة</h3><p>خلال 14 يوماً القادمة</p></div><span class="badge badge-neutral">${upcoming.length} استحقاق</span></div>
    ${upcoming.length ? `<div class="list-rows">${upcoming.map((item) => `<div class="list-row">
        ${avatar(item.tenant.name)}
        <div class="list-row-main"><strong>${e(item.tenant.name)}</strong><span>${e(item.property?.name || '—')} · ${e(item.tenant.unit || 'بدون وحدة')}</span></div>
        <div class="list-row-side"><b>${e(formatNumber(item.fin.nextDue.amount))} ${e(cur(db))}</b><small>${item.diff === 0 ? 'يستحق اليوم' : `بعد ${item.diff} يوم`}</small></div>
        <button class="icon-btn" type="button" data-act="add-payment" data-tenant="${e(item.tenant.id)}" data-period="${e(item.fin.nextDue.month)}" title="تسجيل دفعة">${icon('plus')}</button>
      </div>`).join('')}</div>` : `<div class="empty" style="padding:34px 20px"><div class="empty-icon">${icon('calendar')}</div><h3>لا استحقاقات قريبة</h3><p>ستظهر هنا الدفعات المستحقة خلال أسبوعين.</p></div>`}
  </section>`;

  const demoBanner = db.isDemo && !isDemoDismissed() ? `<div class="banner">
    ${icon('sparkles')}
    <div class="banner-body"><strong>وضع العرض:</strong> هذه بيانات تجريبية لاستعراض النظام. امسحها وابدأ بإدخال عقاراتك ومستأجريك.</div>
    <div class="banner-actions">
      <button class="btn btn-sm btn-ghost" type="button" data-act="import-json">${icon('upload')} استيراد نسخة</button>
      <button class="btn btn-sm btn-ghost" type="button" data-act="dismiss-demo">إخفاء</button>
      <button class="btn btn-sm btn-gold" type="button" data-act="clear-demo">ابدأ ببياناتي</button>
    </div>
  </div>` : '';

  return `${cloudBannerHTML()}${demoBanner}
    <div class="page-head">
      <div>
        <span class="eyebrow">${icon('sparkles')} ملخص ${monthLabel(month)}</span>
        <h2>أهلاً ${e(db.settings.ownerName || 'بك')} 👋</h2>
        <p>تابع تحصيل الإيجارات، وسجّل الدفعات، وذكّر المتأخرين عبر واتساب.</p>
      </div>
      <div class="page-actions">
        <button class="btn btn-ghost" type="button" data-act="add-tenant">${icon('plus')} مستأجر جديد</button>
        <button class="btn btn-primary" type="button" data-act="add-payment">${icon('wallet')} تسجيل دفعة</button>
      </div>
    </div>
    ${kpis}
    <div class="dash-grid">${chartCard}${gaugeCard}</div>
    <div class="dash-grid dash-grid-2">${lateCard}${upcomingCard}</div>`;
}

function cloudBannerHTML() {
  const cloud = current.ctx?.cloud?.info?.() || { configured: false, status: 'local' };
  if (!cloud.configured && cloud.siteAvailable) {
    return `<div class="banner banner-cloud">
      ${icon('cloud')}
      <div class="banner-body"><strong>توجد بيانات سحابية لهذا الموقع.</strong> حمّلها الآن لتظهر لك نفس العقارات والمستأجرين والدفعات الموجودة على أجهزتك الأخرى.</div>
      <div class="banner-actions">
        <button class="btn btn-sm btn-ghost" type="button" data-act="lock">${icon('logout')} الدخول بالرقم الصحيح</button>
        <button class="btn btn-sm btn-primary" type="button" data-act="cloud-load-site">${icon('cloud')} تحميل بياناتي السحابية</button>
      </div>
    </div>`;
  }
  if (!cloud.configured) {
    return `<div class="banner banner-cloud">
      ${icon('cloud')}
      <div class="banner-body"><strong>بياناتك الآن على هذا المتصفح فقط.</strong> فعّل الحفظ السحابي مرة واحدة، وستفتح نفس البيانات من أي جهاز بالرقم السري.</div>
      <div class="banner-actions">
        <a class="btn btn-sm btn-ghost" href="#/admin/settings">${icon('link')} ربط جهاز موجود</a>
        <button class="btn btn-sm btn-primary" type="button" data-act="cloud-enable">${icon('cloud')} تفعيل الحفظ السحابي</button>
      </div>
    </div>`;
  }
  if (cloud.status === 'error') {
    return `<div class="banner banner-error">
      ${icon('cloud-off')}
      <div class="banner-body"><strong>تعذر الاتصال بالسحابة.</strong> بياناتك محفوظة على هذا الجهاز، وسيُعاد المحاولة تلقائياً عند عودة الاتصال.</div>
      <div class="banner-actions"><button class="btn btn-sm btn-ghost" type="button" data-act="sync-now">${icon('refresh')} إعادة المحاولة</button></div>
    </div>`;
  }
  return '';
}

function lateRow(db, item) {
  const { tenant, property, fin } = item;
  return `<div class="list-row">
    ${avatar(tenant.name)}
    <div class="list-row-main"><strong><a class="table-link" href="#/admin/tenant/${e(tenant.id)}">${e(tenant.name)}</a></strong><span>${e(property?.name || '—')} · ${e(tenant.unit || 'بدون وحدة')} · ${fin.arrearsMonths} ${fin.arrearsMonths === 1 ? 'شهر' : 'أشهر'}</span></div>
    <div class="list-row-side"><b class="text-danger">${e(formatNumber(fin.arrears))} ${e(cur(db))}</b><small>${e(monthLabel(fin.overdueRows[0]?.month || currentMonth()))}</small></div>
    <div class="list-actions">
      <a class="icon-btn hide-xs" href="#/admin/tenant/${e(tenant.id)}" title="ملف المستأجر">${icon('file')}</a>
      <button class="icon-btn" type="button" data-act="remind" data-tenant="${e(tenant.id)}" title="تذكير واتساب">${icon('whatsapp')}</button>
    </div>
  </div>`;
}

function onboarding(db) {
  return `<div class="page-head">
      <div><span class="eyebrow">${icon('sparkles')} البداية</span><h2>مرحباً بك في عقار</h2><p>خطوات بسيطة تجهّز نظامك لإدارة العقارات وتحصيل الإيجارات.</p></div>
      <div class="page-actions"><button class="btn btn-ghost" type="button" data-act="import-json">${icon('upload')} استيراد نسخة</button><button class="btn btn-primary" type="button" data-act="add-property">${icon('plus')} إضافة عقار</button></div>
    </div>
    <div class="prop-grid">
      <article class="card prop-card">
        <div class="prop-head"><span class="prop-ico">${icon('building')}</span><div class="prop-title"><h3>1. أضف عقاراتك</h3><p>عمارة، فيلا، مجمع تجاري…</p></div></div>
        <p class="small muted">سجّل اسم العقار وموقعه وعدد وحداته، ثم أضف المستأجرين إليه.</p>
        <button class="btn btn-soft" type="button" data-act="add-property">${icon('plus')} إضافة عقار</button>
      </article>
      <article class="card prop-card">
        <div class="prop-head"><span class="prop-ico">${icon('users')}</span><div class="prop-title"><h3>2. أضف المستأجرين</h3><p>البيانات المالية ورقم الواتساب</p></div></div>
        <p class="small muted">الإيجار يستحق يوم 1 من كل شهر. أضف بيانات العقد ورقم الجوال لإرسال التذكيرات.</p>
        <button class="btn btn-soft" type="button" data-act="add-tenant">${icon('plus')} إضافة مستأجر</button>
      </article>
      <article class="card prop-card">
        <div class="prop-head"><span class="prop-ico">${icon('link')}</span><div class="prop-title"><h3>3. شارك روابط الحساب</h3><p>كشف حساب لكل مستأجر</p></div></div>
        <p class="small muted">لكل مستأجر رابط خاص يعرض دفعاته وحالته ورسماً بيانياً — دون رقم سري.</p>
        <button class="btn btn-soft" type="button" data-act="add-tenant">${icon('users')} ابدأ بمستأجر</button>
      </article>
    </div>`;
}

/* =====================================================================
   العقارات
   ===================================================================== */

function propertiesPage(db) {
  const stats = propertyStats(db, db.settings);
  return `<div class="page-head">
    <div><span class="eyebrow">${icon('building')} ${db.properties.length} عقار</span><h2>العقارات</h2><p>بيانات العقارات والوحدات والإيجارات الشهرية.</p></div>
    <div class="page-actions"><button class="btn btn-primary" type="button" data-act="add-property">${icon('plus')} إضافة عقار</button></div>
  </div>
  ${db.properties.length ? `<div class="prop-grid">${stats.map((entry) => propertyCard(db, entry)).join('')}</div>` : `<div class="card">${emptyState('building', 'لا توجد عقارات بعد', 'ابدأ بإضافة عقارك الأول لتسجيل المستأجرين والدفعات.', `<button class="btn btn-primary" type="button" data-act="add-property">${icon('plus')} إضافة عقار</button>`)}</div>`}`;
}

function propertyCard(db, entry) {
  const p = entry.property;
  const tenantCount = db.tenants.filter((t) => t.propertyId === p.id && t.status !== 'ended').length;
  const meta = [p.city, p.district].filter(Boolean).join(' · ');
  return `<article class="card prop-card">
    <div class="prop-head">
      <span class="prop-ico">${icon('building')}</span>
      <div class="prop-title">
        <h3>${e(p.name)}</h3>
        <p>${e(meta || 'بدون موقع مسجل')}</p>
      </div>
      ${badge(p.type || 'عقار', 'neutral')}
    </div>
    <div class="prop-stats">
      <div class="prop-stat"><span>الوحدات</span><b>${p.units || '—'}</b></div>
      <div class="prop-stat"><span>المستأجرون</span><b>${tenantCount}</b></div>
      <div class="prop-stat"><span>الإيجار الشهري</span><b>${num(db, entry.rent)} <small class="muted">${e(cur(db))}</small></b></div>
    </div>
    ${entry.arrears > 0 ? `<div class="banner" style="margin:0;padding:9px 12px;font-size:12px">${icon('alert')}<div class="banner-body">متأخرات هذا العقار <b>${e(formatMoney(entry.arrears, db.settings.currency))}</b></div></div>` : ''}
    <div class="prop-foot">
      <button class="btn btn-sm btn-ghost" type="button" data-act="filter-property" data-id="${e(p.id)}">${icon('users')} المستأجرون</button>
      <button class="btn btn-sm btn-soft" type="button" data-act="add-tenant" data-property="${e(p.id)}">${icon('plus')} مستأجر</button>
      <button class="icon-btn" type="button" data-act="edit-property" data-id="${e(p.id)}" title="تعديل العقار">${icon('edit')}</button>
    </div>
  </article>`;
}

/* =====================================================================
   المستأجرون
   ===================================================================== */

function tenantsPage(db) {
  const propertyOptions = db.properties.map((p) => ({ value: p.id, label: p.name }));
  const today = todayISO();
  const rows = db.tenants.map((tenant) => {
    const property = propertyOf(db, tenant.propertyId);
    const fin = computeTenant(tenant, db.payments, db.settings, today);
    const search = [tenant.name, tenant.phone, tenant.unit, property?.name].filter(Boolean).join(' ').toLowerCase();
    return `<tr data-tenant-row data-search="${e(search)}" data-property="${e(tenant.propertyId)}" data-status="${e(fin.status)}">
      <td>
        <div class="cell-main">${avatar(tenant.name)}
          <div class="cell-text"><strong><a class="table-link" href="#/admin/tenant/${e(tenant.id)}">${e(tenant.name)}</a></strong><span dir="ltr">${e(tenant.phone || 'بدون رقم')}</span></div>
        </div>
      </td>
      <td class="hide-sm"><div class="cell-text"><strong>${e(property?.name || '—')}</strong><span>${e(tenant.unit || 'بدون وحدة')}</span></div></td>
      <td class="num">${e(formatNumber(tenant.rent))}</td>
      <td class="hide-sm"><div class="cell-text"><strong>${e(dateLabel(tenant.startDate))}</strong><span>استحقاق يوم 1</span></div></td>
      <td>${statusBadge(fin, tenant)}</td>
      <td class="num">${fin.arrears > 0 ? `<b class="text-danger">${e(formatNumber(fin.arrears))}</b>` : '<span class="muted">—</span>'}</td>
      <td>
        <div class="table-actions">
          <button class="icon-btn" type="button" data-act="copy-link" data-tenant="${e(tenant.id)}" title="نسخ رابط المستأجر">${icon('link')}</button>
          <button class="icon-btn" type="button" data-act="remind" data-tenant="${e(tenant.id)}" title="تذكير واتساب">${icon('whatsapp')}</button>
          <button class="icon-btn" type="button" data-act="add-payment" data-tenant="${e(tenant.id)}" title="تسجيل دفعة">${icon('plus')}</button>
          <button class="icon-btn" type="button" data-act="edit-tenant" data-id="${e(tenant.id)}" title="تعديل">${icon('edit')}</button>
        </div>
      </td>
    </tr>`;
  }).join('');

  return `<div class="page-head">
    <div><span class="eyebrow">${icon('users')} ${activeTenants(db).length} مستأجر نشط</span><h2>المستأجرون</h2><p>بيانات المستأجرين، عقودهم، وحالة السداد.</p></div>
    <div class="page-actions"><button class="btn btn-primary" type="button" data-act="add-tenant">${icon('plus')} إضافة مستأجر</button></div>
  </div>
  <div class="card">
    <div class="toolbar">
      <div class="search-box">${icon('search')}<input class="input" id="tenant-search" type="search" placeholder="ابحث بالاسم أو الجوال أو الوحدة…" value="${e(current.ctx?.ui?.search || '')}"></div>
      <select class="select-sm" id="filter-property">
        <option value="">كل العقارات</option>
        ${propertyOptions.map((o) => `<option value="${e(o.value)}" ${current.ctx?.ui?.propertyFilter === o.value ? 'selected' : ''}>${e(o.label)}</option>`).join('')}
      </select>
      <select class="select-sm" id="filter-status">
        <option value="">كل الحالات</option>
        <option value="late" ${current.ctx?.ui?.statusFilter === 'late' ? 'selected' : ''}>متأخر</option>
        <option value="due" ${current.ctx?.ui?.statusFilter === 'due' ? 'selected' : ''}>مستحق قريباً</option>
        <option value="ok" ${current.ctx?.ui?.statusFilter === 'ok' ? 'selected' : ''}>منتظم</option>
        <option value="ended" ${current.ctx?.ui?.statusFilter === 'ended' ? 'selected' : ''}>منتهي</option>
      </select>
      <div class="toolbar-spacer"></div>
      <a class="btn btn-sm btn-ghost" href="#/admin/payments">${icon('wallet')} جدول الدفعات</a>
    </div>
    <div class="table-wrap">
      <table class="table">
        <thead><tr>
          <th>المستأجر</th><th class="hide-sm">العقار / الوحدة</th><th class="num">الإيجار (${e(cur(db))})</th><th class="hide-sm">بداية العقد</th><th>الحالة</th><th class="num">المتأخرات</th><th></th>
        </tr></thead>
        <tbody>${rows || `<tr><td colspan="7" class="table-empty">لا يوجد مستأجرون بعد — أضف أول مستأجر.</td></tr>`}</tbody>
      </table>
    </div>
    <p class="table-foot-note" id="tenant-empty-filter" style="display:none">لا نتائج مطابقة للبحث.</p>
  </div>`;
}

/* =====================================================================
   ملف المستأجر
   ===================================================================== */

function tenantProfilePage(db, route) {
  const tenant = tenantOf(db, route.id);
  const back = `<a class="btn btn-sm btn-ghost" href="#/admin/tenants" style="margin-bottom:14px">${icon('chevron-right')} المستأجرون</a>`;
  if (!tenant) {
    return `<div class="page-head"><div><h2>ملف المستأجر</h2></div></div><div class="card">${emptyState('users', 'المستأجر غير موجود', 'ربما تم حذف السجل أو أن الرابط غير صحيح.', `<a class="btn btn-primary" href="#/admin/tenants">العودة للمستأجرين</a>`)}</div>`;
  }
  const property = propertyOf(db, tenant.propertyId);
  const today = todayISO();
  const fin = computeTenant(tenant, db.payments, db.settings, today);
  const payments = paymentsForTenant(db, tenant.id).slice().sort((a, b) => (a.period === b.period ? (a.paidAt < b.paidAt ? 1 : -1) : a.period < b.period ? 1 : -1));
  const verdict = fin.status === 'late' ? { cls: 'hero-danger', text: 'متأخر عن السداد' } : fin.status === 'due' ? { cls: 'hero-warning', text: 'دفعة قادمة' } : { cls: '', text: 'منتظم في السداد' };

  const series = tenantSeries(db, tenant, isCompactViewport() ? 6 : 12);
  const hero = `<section class="card tenant-hero ${verdict.cls}">
    <div class="tenant-hero-id">
      ${avatar(tenant.name, 'avatar-lg')}
      <div>
        <h2>${e(tenant.name)}</h2>
        <p>${e(property?.name || 'بدون عقار')} · ${e(tenant.unit || 'بدون وحدة')} · <span dir="ltr">${e(tenant.phone || 'بدون رقم')}</span></p>
      </div>
    </div>
    <div class="tenant-hero-state">
      ${statusBadge(fin, tenant)}
      <b class="${fin.arrears > 0 ? 'text-danger' : 'text-success'}">${fin.arrears > 0 ? `${e(formatMoney(fin.arrears, db.settings.currency))} متأخرات` : 'لا متأخرات'}</b>
    </div>
    <div class="tenant-hero-actions">
      <button class="btn btn-primary btn-sm" type="button" data-act="add-payment" data-tenant="${e(tenant.id)}">${icon('plus')} تسجيل دفعة</button>
      <button class="btn btn-sm btn-wa" type="button" data-act="remind" data-tenant="${e(tenant.id)}">${icon('whatsapp')} تذكير</button>
      <button class="btn btn-sm btn-ghost" type="button" data-act="copy-link" data-tenant="${e(tenant.id)}">${icon('link')} رابط الحساب</button>
      <button class="btn btn-sm btn-ghost" type="button" data-act="edit-tenant" data-id="${e(tenant.id)}">${icon('edit')} تعديل</button>
    </div>
  </section>`;

  const facts = `<div class="fact-grid">
    <div class="fact"><span>${icon('wallet')} الإيجار الشهري</span><b>${e(formatMoney(tenant.rent, db.settings.currency))}</b><small>يستحق يوم 1 من كل شهر</small></div>
    <div class="fact"><span>${icon('calendar')} الدفعة القادمة</span><b>${e(dateLabel(fin.nextDue.dueISO))}</b><small>${e(formatMoney(fin.nextDue.amount, db.settings.currency))}</small></div>
    <div class="fact"><span>${icon('chart')} نسبة الانتظام</span><b>${formatPercent(fin.onTimeRate)}</b><small>${fin.paidDueCount} من ${fin.dueCount} دفعة مستحقة</small></div>
    <div class="fact"><span>${icon('receipt')} إجمالي المدفوع</span><b>${e(formatMoney(fin.totalPaid, db.settings.currency))}</b><small>${fin.paymentsCount} دفعة مسجلة</small></div>
  </div>`;

  const arrears = fin.overdueRows.length ? `<section class="card" style="margin-bottom:16px;border-color:#eccdc3">
    <div class="card-head"><div><h3 class="text-danger">أشهر متأخرة</h3><p>المبالغ المتبقية من الأشهر السابقة</p></div><span class="badge badge-danger">${fin.overdueRows.length} ${fin.overdueRows.length === 1 ? 'شهر' : 'أشهر'}</span></div>
    <div class="table-wrap"><table class="table"><thead><tr><th>الشهر</th><th class="num">المطلوب</th><th class="num">المدفوع</th><th class="num">المتبقي</th><th>تاريخ الاستحقاق</th></tr></thead>
    <tbody>${fin.overdueRows.map((r) => `<tr><td class="row-strong">${e(monthLabel(r.month))}</td><td class="num">${e(formatNumber(r.expected))}</td><td class="num">${e(formatNumber(r.paid))}</td><td class="num"><b class="text-danger">${e(formatNumber(r.remaining))}</b></td><td>${e(dateLabel(r.dueISO))}</td></tr>`).join('')}</tbody></table></div>
  </section>` : '';

  const chart = `<section class="card" style="margin-bottom:16px">
    <div class="card-head"><div><h3>سجل الدفعات</h3><p>${series.length === 6 ? 'آخر 6 أشهر' : 'آخر 12 شهراً'} — المدفوع مقابل المطلوب</p></div><span class="badge badge-neutral">${e(monthLabel(currentMonth()))}</span></div>
    <div class="card-body">${barChart(series, { currency: db.settings.currency, compact: series.length === 6 })}</div>
  </section>`;

  const table = `<section class="card">
    <div class="card-head"><div><h3>كل الدفعات (${payments.length})</h3><p>سجل كامل للمدفوعات المسجلة</p></div><button class="btn btn-sm btn-ghost" type="button" data-act="add-payment" data-tenant="${e(tenant.id)}">${icon('plus')} دفعة</button></div>
    <div class="table-wrap"><table class="table">
      <thead><tr><th>الشهر</th><th class="num">المبلغ (${e(cur(db))})</th><th class="hide-sm">تاريخ السداد</th><th class="hide-sm">الطريقة</th><th class="hide-sm">المرجع</th><th></th></tr></thead>
      <tbody>${payments.length ? payments.map((p) => `<tr>
        <td class="row-strong"><div class="cell-text"><strong>${e(monthLabel(p.period))}</strong><span class="only-sm">${e(dateLabel(p.paidAt))}</span></div></td>
        <td class="num">${e(formatNumber(p.amount))}</td>
        <td class="hide-sm">${e(dateLabel(p.paidAt))}</td>
        <td class="hide-sm">${e(p.method)}</td>
        <td class="hide-sm"><span class="hash">${e(p.ref || '—')}</span></td>
        <td><div class="table-actions">
          <button class="icon-btn" type="button" data-act="receipt" data-id="${e(p.id)}" title="سند قبض">${icon('receipt')}</button>
          <button class="icon-btn is-wa" type="button" data-act="send-receipt" data-id="${e(p.id)}" title="إرسال إشعار استلام واتساب">${icon('whatsapp')}</button>
          <button class="btn btn-sm btn-cancel hide-sm" type="button" data-act="delete-payment" data-id="${e(p.id)}" title="إلغاء هذه الدفعة">${icon('x')} إلغاء السداد</button>
        </div></td>
      </tr>`).join('') : `<tr><td colspan="6" class="table-empty">لم تُسجل أي دفعة لهذا المستأجر بعد.</td></tr>`}</tbody>
    </table></div>
    <p class="table-foot-note">بيانات العقد: بداية ${e(dateLabel(tenant.startDate))}${tenant.endDate ? ` · نهاية ${e(dateLabel(tenant.endDate))}` : ''} · وديعة ${e(formatMoney(tenant.deposit || 0, db.settings.currency))}</p>
  </section>`;

  return `${back}${hero}${facts}${arrears}${chart}${table}`;
}

function tenantSeries(db, tenant, count = 12) {
  const now = currentMonth();
  const rows = new Map(tenantRows(tenant, db.payments, db.settings).map((r) => [r.month, r]));
  const out = [];
  for (let i = count - 1; i >= 0; i--) {
    const month = addMonths(now, -i);
    const row = rows.get(month);
    out.push({
      month,
      label: monthLabelShort(month),
      fullLabel: monthLabel(month),
      expected: row ? row.expected : 0,
      collected: row ? row.paid : 0,
    });
  }
  return out;
}

/* =====================================================================
   الدفعات
   ===================================================================== */

function paymentsPage(db) {
  const month = current.ctx?.ui?.month || currentMonth();
  const today = todayISO();
  const grace = Number(db.settings.graceDays) || 0;
  const tenants = db.tenants.filter((t) => monthOf(t.startDate) <= month && (!t.endDate || monthOf(t.endDate) >= month));
  const rows = tenants.map((tenant) => {
    const property = propertyOf(db, tenant.propertyId);
    const paid = db.payments.filter((p) => p.tenantId === tenant.id && p.period === month).reduce((s, p) => s + p.amount, 0);
    const rent = Number(tenant.rent) || 0;
    const remaining = Math.max(0, rent - paid);
    const due = dueDateFor(month, tenant.dueDay);
    const graceEnd = `${due}`;
    const late = remaining > 0 && daysBetween(due, today) > grace;
    const status = remaining <= 0.009 ? 'paid' : paid > 0 ? 'partial' : 'unpaid';
    return { tenant, property, paid, rent, remaining, due, late, status };
  }).sort((a, b) => {
    const rank = { unpaid: 0, partial: 1, paid: 2 };
    return (rank[a.status] - rank[b.status]) || (a.tenant.name.localeCompare(b.tenant.name, 'ar'));
  });
  const totals = rows.reduce((acc, r) => { acc.rent += r.rent; acc.paid += Math.min(r.paid, r.rent); acc.remaining += r.remaining; return acc; }, { rent: 0, paid: 0, remaining: 0 });
  const rate = totals.rent ? totals.paid / totals.rent : 0;
  const recent = db.payments.slice().sort((a, b) => (a.paidAt === b.paidAt ? (a.createdAt < b.createdAt ? 1 : -1) : a.paidAt < b.paidAt ? 1 : -1)).slice(0, 8);
  const isCurrent = month === currentMonth();

  return `<div class="page-head">
    <div><span class="eyebrow">${icon('wallet')} ${rows.length} مستأجر مستحق</span><h2>الدفعات</h2><p>سجّل الدفعات الشهرية وتابع من لم يسدد بعد.</p></div>
    <div class="page-actions">
      <div class="month-switcher">
        <button class="icon-btn" type="button" data-act="month-prev" aria-label="الشهر السابق">${icon('chevron-right')}</button>
        <span class="current">${e(monthLabel(month))}</span>
        <button class="icon-btn" type="button" data-act="month-next" aria-label="الشهر التالي">${icon('chevron-left')}</button>
      </div>
      ${isCurrent ? '' : `<button class="btn btn-sm btn-ghost" type="button" data-act="month-today">الشهر الحالي</button>`}
      <button class="btn btn-primary" type="button" data-act="add-payment" data-period="${e(month)}">${icon('plus')} تسجيل دفعة</button>
    </div>
  </div>

  <div class="summary-strip">
    <div class="summary-item"><span>المطلوب</span><b>${num(db, totals.rent)} <small>${e(cur(db))}</small></b></div>
    <div class="summary-item"><span>المحصّل</span><b class="text-success">${num(db, totals.paid)} <small>${e(cur(db))}</small></b></div>
    <div class="summary-item"><span>المتبقي</span><b class="${totals.remaining > 0 ? 'text-danger' : ''}">${num(db, totals.remaining)} <small>${e(cur(db))}</small></b></div>
    <div class="summary-item"><span>نسبة التحصيل</span><b>${formatPercent(rate)}</b></div>
  </div>

  <div class="card" style="margin-bottom:16px">
    <div class="card-head"><div><h3>جدول استلام الدفعات — ${e(monthLabel(month))}</h3><p>سجّل الدفعة، أو ألغِ السداد لتصحيح دفعة مسجلة بالخطأ.</p></div>${badge(`${rows.filter((r) => r.status === 'paid').length} مكتمل`, 'success')}</div>
    <div class="table-wrap"><table class="table">
      <thead><tr><th>المستأجر</th><th class="hide-sm">العقار</th><th class="num">المطلوب</th><th class="num">المدفوع</th><th class="num">المتبقي</th><th>الاستحقاق</th><th>الحالة</th><th></th></tr></thead>
      <tbody>${rows.length ? rows.map((r) => `<tr>
        <td><div class="cell-main">${avatar(r.tenant.name)}<div class="cell-text"><strong><a class="table-link" href="#/admin/tenant/${e(r.tenant.id)}">${e(r.tenant.name)}</a></strong><span>${e(r.tenant.unit || 'بدون وحدة')}</span></div></div></td>
        <td class="hide-sm">${e(r.property?.name || '—')}</td>
        <td class="num">${e(formatNumber(r.rent))}</td>
        <td class="num">${r.paid ? `<b class="text-success">${e(formatNumber(r.paid))}</b>` : '<span class="muted">0</span>'}</td>
        <td class="num">${r.remaining > 0 ? `<b class="${r.late ? 'text-danger' : ''}">${e(formatNumber(r.remaining))}</b>` : '<span class="muted">—</span>'}</td>
        <td><div class="cell-text"><strong>${e(dateLabel(r.due))}</strong><span>${r.late ? `<span class="text-danger">متأخر ${Math.max(0, daysBetween(r.due, today) - grace)} يوم</span>` : 'يوم 1'}</span></div></td>
        <td>${r.status === 'paid' ? badge('مسدد', 'success', true) : r.status === 'partial' ? badge('جزئي', 'warning', true) : badge('لم يسدد', 'neutral', true)}</td>
        <td><div class="table-actions">
          ${r.paid > 0 ? `<button class="btn btn-sm btn-wa-soft" type="button" data-act="notify-month" data-tenant="${e(r.tenant.id)}" data-period="${e(month)}" title="إرسال إشعار سداد وشكر عبر واتساب">${icon('whatsapp')} إشعار</button>` : ''}
          ${r.paid > 0 ? `<button class="btn btn-sm btn-cancel" type="button" data-act="cancel-month" data-tenant="${e(r.tenant.id)}" data-period="${e(month)}" title="إلغاء سداد هذا الشهر">${icon('x')} إلغاء</button>` : ''}
          <button class="btn btn-sm ${r.status === 'paid' ? 'btn-ghost' : 'btn-primary'}" type="button" data-act="add-payment" data-tenant="${e(r.tenant.id)}" data-period="${e(month)}">${icon('plus')} تسجيل</button>
        </div></td>
      </tr>`).join('') : `<tr><td colspan="8" class="table-empty">لا يوجد مستأجرون مستحقون في هذا الشهر.</td></tr>`}</tbody>
      <tfoot><tr><td colspan="2">الإجمالي</td><td class="num">${e(formatNumber(totals.rent))}</td><td class="num">${e(formatNumber(totals.paid))}</td><td class="num">${e(formatNumber(totals.remaining))}</td><td colspan="3"></td></tr></tfoot>
    </table></div>
  </div>

  <div class="card">
    <div class="card-head"><div><h3>آخر الدفعات المسجلة</h3><p>أحدث 8 عمليات على مستوى جميع العقارات</p></div></div>
    <div class="table-wrap"><table class="table">
      <thead><tr><th>المستأجر</th><th>عن شهر</th><th class="num">المبلغ</th><th class="hide-sm">تاريخ السداد</th><th class="hide-sm">الطريقة</th><th></th></tr></thead>
      <tbody>${recent.length ? recent.map((p) => {
        const tenant = tenantOf(db, p.tenantId);
        return `<tr><td class="row-strong">${e(tenant?.name || '—')}</td><td>${e(monthLabel(p.period))}</td><td class="num">${e(formatNumber(p.amount))}</td><td class="hide-sm">${e(dateLabel(p.paidAt))}</td><td class="hide-sm">${e(p.method)}</td>
          <td><div class="table-actions">
            <button class="icon-btn" type="button" data-act="receipt" data-id="${e(p.id)}" title="سند قبض">${icon('receipt')}</button>
            <button class="icon-btn is-wa" type="button" data-act="send-receipt" data-id="${e(p.id)}" title="إرسال إشعار واتساب">${icon('whatsapp')}</button>
            <button class="btn btn-sm btn-cancel hide-sm" type="button" data-act="delete-payment" data-id="${e(p.id)}" title="إلغاء السداد">${icon('x')} إلغاء</button>
          </div></td></tr>`;
      }).join('') : `<tr><td colspan="6" class="table-empty">لا توجد دفعات مسجلة بعد.</td></tr>`}</tbody>
    </table></div>
  </div>`;
}

/* =====================================================================
   روابط المستأجرين
   ===================================================================== */

function linksPage(db) {
  const today = todayISO();
  const cloud = current.ctx?.cloud?.info?.() || { configured: false };
  const adminLink = cloud.configured ? cloud.adminLink : `${siteBase()}#/admin`;
  const rows = db.tenants.map((tenant) => {
    const property = propertyOf(db, tenant.propertyId);
    const fin = computeTenant(tenant, db.payments, db.settings, today);
    return `<tr>
      <td><div class="cell-main">${avatar(tenant.name)}<div class="cell-text"><strong>${e(tenant.name)}</strong><span>${e(property?.name || '—')} · ${e(tenant.unit || 'بدون وحدة')}</span></div></div></td>
      <td class="hide-sm"><div class="cell-text"><strong dir="ltr" style="text-align:start">${e(tenant.phone || 'بدون رقم')}</strong><span>${fin.paymentsCount} دفعة مسجلة</span></div></td>
      <td>${statusBadge(fin, tenant)}</td>
      <td><div class="table-actions">
        <button class="btn btn-sm btn-soft" type="button" data-act="copy-link" data-tenant="${e(tenant.id)}">${icon('copy')} نسخ</button>
        <button class="btn btn-sm btn-ghost" type="button" data-act="open-link" data-tenant="${e(tenant.id)}">${icon('external')} فتح</button>
        <button class="icon-btn" type="button" data-act="wa-link" data-tenant="${e(tenant.id)}" title="إرسال الرابط واتساب">${icon('whatsapp')}</button>
      </div></td>
    </tr>`;
  }).join('');

  return `<div class="page-head">
    <div><span class="eyebrow">${icon('link')} رابط لكل مستأجر</span><h2>روابط المستأجرين</h2><p>كشف حساب مستقل لكل مستأجر — بدون رقم سري، يعرض الدفعات والانتظام والرسم البياني.</p></div>
    <div class="page-actions"><button class="btn btn-primary" type="button" data-act="download-links">${icon('download')} تنزيل كل الروابط</button></div>
  </div>

  <div class="card" style="margin-bottom:16px">
    <div class="card-head"><div><h3>رابط لوحة الإدارة${cloud.configured ? ' الموحّد' : ''}</h3><p>هذا الرابط خاص بك — لا تشاركه مع المستأجرين.</p></div><div style="display:flex;gap:6px;flex-wrap:wrap">${cloud.configured ? badge('مزامنة سحابية', 'success', true) : ''}${badge('محمي برقم سري', 'gold')}</div></div>
    <div class="card-body" style="display:flex;gap:8px;flex-wrap:wrap;align-items:center">
      <input class="input" dir="ltr" readonly value="${e(adminLink)}" style="flex:1;min-width:240px;font-size:12px">
      <button class="btn btn-sm btn-ghost" type="button" data-act="copy-admin-link">${icon('copy')} نسخ</button>
      <a class="btn btn-sm btn-soft" href="${e(adminLink)}" target="_blank" rel="noopener">${icon('external')} فتح</a>
    </div>
    <div class="link-note">${icon('shield')}<span>${cloud.configured ? 'هذا الرابط يحمل مفتاح المزامنة السحابية: افتحه على الجوال والكمبيوتر لتجد بياناتك نفسها. لا تشاركه مع أحد.' : 'الحماية برقم سري (PIN). فعّل الحفظ السحابي من الإعدادات لتفتح بياناتك من أي جهاز.'}</span></div>
  </div>

  <div class="card">
    <div class="card-head"><div><h3>روابط كشوف الحساب (${db.tenants.length})</h3><p>كل رابط يحمل بيانات المستأجر فقط وقت الإنشاء.</p></div><button class="btn btn-sm btn-ghost" type="button" data-act="remind-all">${icon('whatsapp')} تذكير المتأخرين</button></div>
    <div class="table-wrap"><table class="table">
      <thead><tr><th>المستأجر</th><th class="hide-sm">الجوال</th><th>الحالة</th><th></th></tr></thead>
      <tbody>${rows || `<tr><td colspan="4" class="table-empty">أضف مستأجرين أولاً لإنشاء روابط الحساب.</td></tr>`}</tbody>
    </table></div>
    <div class="link-note">${icon('alert')}<span><b>مهم:</b> الرابط يعكس البيانات وقت إنشائه/نسخه. بعد تسجيل دفعة جديدة أو تعديل بيانات المستأجر، انسخ الرابط مرة أخرى وأرسله له ليرى التحديث.</span></div>
  </div>`;
}

/* =====================================================================
   الإعدادات
   ===================================================================== */

function cloudSettingsCard() {
  const cloud = current.ctx?.cloud?.info?.() || { configured: false, status: 'local' };
  if (!cloud.configured) {
    return `<section class="card cloud-card">
      <div class="card-head">
        <div><h3>الحفظ السحابي</h3><p>احفظ بياناتك في السحابة وافتحها من الجوال والكمبيوتر</p></div>
        ${badge('غير مفعّل', 'neutral')}
      </div>
      <div class="card-body">
        ${cloud.siteAvailable ? `
        <div class="cloud-intro">
          ${icon('cloud')}
          <div>
            <strong>توجد بيانات سحابية لهذا الموقع</strong>
            <p>اضغط «تحميل بياناتي السحابية» لعرض نفس العقارات والمستأجرين والدفعات الموجودة على أجهزتك الأخرى، أو سجّل الخروج وأدخل الرقم السري الصحيح.</p>
          </div>
        </div>
        <div class="cloud-actions">
          <button class="btn btn-primary" type="button" data-act="cloud-load-site">${icon('cloud')} تحميل بياناتي السحابية</button>
          <button class="btn btn-ghost" type="button" data-act="lock">${icon('logout')} الدخول بالرقم الصحيح</button>
        </div>
        ` : `
        <div class="cloud-intro">
          ${icon('cloud')}
          <div>
            <strong>بياناتك الآن محفوظة داخل هذا المتصفح فقط</strong>
            <p>فعّل الحفظ السحابي مرة واحدة، وستُحفظ كل التعديلات تلقائياً في سحابة Cloudflare، وتظهر على أي جهاز بالرقم السري.</p>
          </div>
        </div>
        <div class="cloud-actions">
          <button class="btn btn-primary" type="button" data-act="cloud-enable">${icon('cloud')} تفعيل الحفظ السحابي</button>
        </div>
        <div class="form-note">فعّل الحفظ على جهاز واحد فقط. على بقية الأجهزة أدخل الرقم السري نفسه، أو استخدم «رابط الإدارة الموحّد» — لا تُفعّل خزنة جديدة حتى لا تنفصل بياناتك.</div>
        `}
        <div class="cloud-divider"><span>أو اربط هذا الجهاز بخزنة موجودة</span></div>
        <form data-form="cloud-link" class="cloud-link-form">
          <input class="input" name="code" dir="ltr" placeholder="الصق رمز المزامنة أو رابط الإدارة من جهازك الآخر" autocomplete="off" required>
          <button class="btn btn-soft" type="submit">${icon('link')} ربط الجهاز</button>
        </form>
        <p class="form-error"></p>
        <div class="form-note">عند الربط ستُستبدل بيانات هذا المتصفح ببياناتك السحابية. إيقاف المزامنة على أي جهاز لا يحذف بياناتك من السحابة.</div>
      </div>
    </section>`;
  }

  const adminLink = cloud.adminLink || `${siteBase()}#/admin`;
  const statusText = cloud.status === 'error'
    ? 'تعذر الاتصال بالسحابة'
    : cloud.status === 'syncing'
      ? 'جارٍ المزامنة…'
      : 'متصل — بياناتك محفوظة سحابياً';
  const lastSync = cloud.lastSyncedAt ? dateTimeLabel(cloud.lastSyncedAt) : 'لم تتم المزامنة بعد';
  return `<section class="card cloud-card">
    <div class="card-head">
      <div><h3>الحفظ السحابي</h3><p>بياناتك محفوظة في Cloudflare وتُحدَّث تلقائياً بين أجهزتك</p></div>
      ${badge('مفعّل', 'success', true)}
    </div>
    <div class="card-body">
      <div class="cloud-status-row">
        <div class="cloud-status cloud-${e(cloud.status)}">
          ${icon(cloud.status === 'error' ? 'cloud-off' : 'cloud-check')}
          <div><strong>${e(statusText)}</strong><span>آخر مزامنة: ${e(lastSync)}</span></div>
        </div>
        <div class="cloud-actions">
          <button class="btn btn-sm btn-primary" type="button" data-act="cloud-sync">${icon('refresh')} مزامنة الآن</button>
          <button class="btn btn-sm btn-ghost" type="button" data-act="cloud-copy-code">${icon('copy')} رمز الربط</button>
        </div>
      </div>
      <div class="cloud-link-box">
        <label>رابط الإدارة الموحّد — افتحه على الجوال والكمبيوتر</label>
        <div class="cloud-link-row">
          <input class="input" dir="ltr" readonly value="${e(adminLink)}">
          <button class="btn btn-sm btn-soft" type="button" data-act="cloud-copy-link">${icon('copy')} نسخ الرابط</button>
          <a class="btn btn-sm btn-ghost" href="${e(adminLink)}" target="_blank" rel="noopener">${icon('external')} فتح</a>
        </div>
        <p class="small muted">يمكنك الآن فتح نفس البيانات من أي جهاز بإدخال الرقم السري. الرابط الموحّد يربط الجهاز مباشرة دون خطوة إضافية — احفظه في مكان آمن.</p>
        <p class="small" style="color:var(--danger);margin-top:4px">تنبيه: من يعرف الرقم السري يمكنه فتح بياناتك من أي جهاز. غيّره إلى رقم أقوى إن أمكن.</p>
      </div>
      <div class="cloud-meta">
        <span>معرّف الخزنة: <code dir="ltr">${e(cloud.vaultId.slice(0, 8))}…</code></span>
        <button class="btn btn-sm btn-cancel" type="button" data-act="cloud-disable">${icon('x')} إيقاف المزامنة على هذا الجهاز</button>
      </div>
    </div>
  </section>`;
}

function settingsPage(db) {
  const s = db.settings;
  const cloud = current.ctx?.cloud?.info?.() || { configured: false };
  const templatePreview = e(templatePreviewText(db));
  return `<div class="page-head">
    <div><span class="eyebrow">${icon('settings')} التخصيص</span><h2>الإعدادات</h2><p>الحفظ السحابي، بيانات المكتب، قالب الواتساب، والنسخ الاحتياطي.</p></div>
  </div>
  <div class="split-grid">
    ${cloudSettingsCard()}
    <section class="card">
      <div class="card-head"><div><h3>بيانات المكتب</h3><p>تظهر في كشوف الحساب والرسائل</p></div></div>
      <div class="card-body">
        <form data-form="settings">
          <div class="form-grid">
            ${field({ label: 'اسم المكتب / الإدارة', name: 'managementName', value: s.managementName, required: true })}
            ${field({ label: 'اسم المالك', name: 'ownerName', value: s.ownerName, placeholder: 'مثال: عبدالرحمن السالم' })}
            ${selectField({ label: 'العملة', name: 'currency', value: s.currency, options: Object.entries(CURRENCIES).map(([code, c]) => ({ value: code, label: `${c.label} (${c.symbol})` })) })}
            ${field({ label: 'رمز الدولة للواتساب', name: 'countryCode', value: s.countryCode, placeholder: '966', hint: 'يُستخدم لأرقام الجوال المحلية التي تبدأ بـ 0' })}
            ${field({ label: 'مهلة السماح (أيام)', name: 'graceDays', type: 'number', value: String(s.graceDays), attrs: 'min="0" max="60" step="1"', hint: 'بعد انتهاء المهلة يُعد المستأجر متأخراً — اجعلها 0 للمطالبة الفورية من يوم 1' })}
            ${field({ label: 'مهلة الإجراءات النظامية (أيام)', name: 'legalDays', type: 'number', value: String(s.legalDays ?? 3), attrs: 'min="1" max="30" step="1"', hint: 'تُذكر في رسالة تذكير المتأخرين' })}
            ${field({ label: 'الرقم السري للوحة', name: 'pin', value: s.pin, attrs: 'inputmode="numeric" autocomplete="off"', hint: 'من 4 إلى 8 أرقام' })}
          </div>
          <div style="margin-top:16px"><button class="btn btn-primary" type="submit">${icon('check')} حفظ الإعدادات</button></div>
        </form>
      </div>
    </section>

    <section class="card">
      <div class="card-head"><div><h3>رسالة تذكير الواتساب</h3><p>تُستخدم عند إرسال تذكير للمتأخرين</p></div>${badge('قابل للتعديل', 'neutral')}</div>
      <div class="card-body">
        <form data-form="template">
          ${textareaField({ label: 'نص الرسالة', name: 'waTemplate', value: s.waTemplate, rows: 8, hint: 'المتغيرات: {name} الاسم · {property} العقار · {unit} الوحدة · {amount} المبلغ · {months} الأشهر · {details} تفاصيل الأشهر · {legalDays} مهلة الإجراءات · {legalNotice} نص الإجراء النظامي · {dueDate} تاريخ الاستحقاق · {management} اسم الإدارة · {today} اليوم' })}
          <div class="form-note" id="template-preview" style="white-space:pre-line">${templatePreview}</div>
          <div style="margin-top:14px;display:flex;gap:8px;flex-wrap:wrap">
            <button class="btn btn-primary" type="submit">${icon('check')} حفظ القالب</button>
            <button class="btn btn-ghost" type="button" data-act="reset-template">استعادة القالب الافتراضي</button>
          </div>
        </form>
      </div>
    </section>

    <section class="card">
      <div class="card-head"><div><h3>النسخ الاحتياطي</h3><p>${cloud.configured ? 'نسخة إضافية للحماية والاستعادة على أي جهاز' : 'بياناتك محفوظة في هذا المتصفح فقط'}</p></div>${icon('database', 'muted')}</div>
      <div class="card-body">
        <p class="small muted" style="margin-bottom:14px">صدّر نسخة JSON احتفظ بها في مكان آمن، أو استوردها على جهاز آخر لاستكمال العمل. يُنصح بأخذ نسخة بعد كل تسجيل دفعات.</p>
        <div style="display:flex;gap:8px;flex-wrap:wrap">
          <button class="btn btn-primary" type="button" data-act="export-json">${icon('download')} تصدير نسخة JSON</button>
          <button class="btn btn-ghost" type="button" data-act="import-json">${icon('upload')} استيراد نسخة</button>
          <button class="btn btn-ghost" type="button" data-act="export-csv">${icon('file')} تصدير الدفعات CSV</button>
        </div>
        <div class="form-note">آخر حفظ: ${e(dateLabel(db.updatedAt ? isoOf(new Date(db.updatedAt)) : todayISO()))} · ${db.properties.length} عقار · ${db.tenants.length} مستأجر · ${db.payments.length} دفعة</div>
      </div>
    </section>

    <section class="card">
      <div class="card-head"><div><h3>البيانات التجريبية</h3><p>ابدأ من جديد ببياناتك الحقيقية</p></div></div>
      <div class="card-body">
        <p class="small muted" style="margin-bottom:14px">مسح البيانات يحذف كل العقارات والمستأجرين والدفعات من هذا المتصفح نهائياً. صدّر نسخة احتياطية أولاً إن كنت تريد الاحتفاظ بها.</p>
        <div style="display:flex;gap:8px;flex-wrap:wrap">
          ${db.isDemo ? `<button class="btn btn-gold" type="button" data-act="clear-demo">${icon('sparkles')} مسح البيانات التجريبية والبدء</button>` : ''}
          <button class="btn btn-danger" type="button" data-act="reset-data">${icon('trash')} مسح كل البيانات</button>
        </div>
      </div>
    </section>
  </div>`;
}

function templatePreviewText(db, template = db.settings.waTemplate) {
  const settings = { ...db.settings, waTemplate: template };
  const late = lateTenants(db, settings)[0];
  if (late) return buildReminder(late, settings).text;

  const tenant = db.tenants.find((t) => t.status !== 'ended') || {
    id: 'preview',
    propertyId: db.properties[0]?.id,
    name: 'أحمد الشمري',
    unit: 'شقة 101',
    rent: 3200,
    dueDay: 1,
    startDate: `${addMonths(currentMonth(), -2)}-01`,
    phone: '0551234567',
  };
  const property = propertyOf(db, tenant.propertyId) || db.properties[0] || { name: 'عمارة النخيل' };
  let fin = computeTenant(tenant, db.payments.filter((p) => p.tenantId === tenant.id), settings);
  if (!fin.arrears) {
    const m1 = addMonths(currentMonth(), -2);
    const m2 = addMonths(currentMonth(), -1);
    fin = {
      arrears: 6400,
      overdueRows: [
        { month: m1, remaining: 3200, dueISO: `${m1}-05` },
        { month: m2, remaining: 3200, dueISO: `${m2}-05` },
      ],
      rows: [],
      nextDue: { dueISO: `${currentMonth()}-05`, amount: 3200 },
    };
  }
  return buildReminder({ tenant, property, fin }, settings).text;
}

/* =====================================================================
   الربط والأحداث
   ===================================================================== */

export function bindAdmin(root, db, route, ctx) {
  current = { db, route, ctx };
  const search = document.getElementById('tenant-search');
  const propFilter = document.getElementById('filter-property');
  const statusFilter = document.getElementById('filter-status');

  const applyFilters = () => {
    const term = (search?.value || '').trim().toLowerCase();
    const prop = propFilter?.value || '';
    const status = statusFilter?.value || '';
    if (ctx?.ui) {
      if (search) ctx.ui.search = search.value;
      if (propFilter) ctx.ui.propertyFilter = prop;
      if (statusFilter) ctx.ui.statusFilter = status;
    }
    let visible = 0;
    root.querySelectorAll('[data-tenant-row]').forEach((row) => {
      const matchesTerm = !term || (row.dataset.search || '').includes(term);
      const matchesProp = !prop || row.dataset.property === prop;
      const matchesStatus = !status || row.dataset.status === status;
      const show = matchesTerm && matchesProp && matchesStatus;
      row.classList.toggle('hidden', !show);
      if (show) visible += 1;
    });
    const note = document.getElementById('tenant-empty-filter');
    if (note) note.style.display = visible ? 'none' : 'block';
  };

  if (search) {
    search.addEventListener('input', debounce(applyFilters, 120));
    if (search.value) applyFilters();
  }
  propFilter?.addEventListener('change', applyFilters);
  statusFilter?.addEventListener('change', applyFilters);

  const templateInput = document.querySelector('textarea[name="waTemplate"]');
  const previewBox = document.getElementById('template-preview');
  if (templateInput && previewBox) {
    templateInput.addEventListener('input', () => {
      previewBox.textContent = templatePreviewText(db, templateInput.value);
    });
  }

  const fileInput = document.getElementById('import-file');
  if (fileInput) {
    fileInput.addEventListener('change', async () => {
      const file = fileInput.files?.[0];
      if (!file) return;
      fileInput.value = '';
      await importBackup(file);
    });
  }

  document.body.classList.remove('nav-open');
}

document.addEventListener('click', (ev) => {
  const el = ev.target.closest('[data-act]');
  if (!el) return;
  if (!document.querySelector('.admin-shell')) return;
  const act = el.dataset.act;
  if (act === 'nav-open' || act === 'nav-close') {
    ev.preventDefault();
    document.body.classList.toggle('nav-open', act === 'nav-open');
    return;
  }
  ev.preventDefault();
  handleAction(act, el).catch((err) => {
    console.error(err);
    toast(err?.message || 'حدث خطأ غير متوقع', 'error');
  });
});

document.addEventListener('submit', (ev) => {
  const form = ev.target.closest('form[data-form]');
  if (!form || !document.querySelector('.admin-shell')) return;
  ev.preventDefault();
  handleForm(form, ev.submitter).catch((err) => {
    console.error(err);
    setFormError(form, err?.message || 'تعذر حفظ البيانات');
  });
});

function setFormError(form, message) {
  const box = form.querySelector('.form-error');
  if (box) {
    box.textContent = message;
    return;
  }
  toast(message, 'error');
}

async function handleAction(act, el) {
  const { db, ctx } = current;
  const id = el.dataset.id;
  const tenantId = el.dataset.tenant;

  switch (act) {
    case 'lock':
      ctx.lock();
      break;
    case 'dismiss-demo':
      sessionStorage.setItem('iqar.demoDismissed', '1');
      ctx.refresh();
      break;
    case 'clear-demo':
      if (await confirmDialog({ title: 'مسح البيانات التجريبية', message: 'سيتم حذف جميع العقارات والمستأجرين والدفعات التجريبية والبدء ببيانات فارغة. هل أنت متأكد؟', confirmText: 'نعم، ابدأ من جديد', danger: true })) {
        ctx.replaceDb(createEmptyDb());
        ctx.save();
        ctx.navigate('#/admin');
        toast('تم مسح البيانات التجريبية — أضف عقارك الأول');
      }
      break;
    case 'add-property':
      openPropertyForm();
      break;
    case 'edit-property':
      openPropertyForm(propertyOf(db, id));
      break;
    case 'delete-property':
      await deleteProperty(id);
      break;
    case 'add-tenant':
      openTenantForm(null, el.dataset.property || '');
      break;
    case 'edit-tenant':
      openTenantForm(tenantOf(db, id));
      break;
    case 'delete-tenant':
      await deleteTenant(id);
      break;
    case 'filter-property':
      if (ctx.ui) {
        ctx.ui.propertyFilter = id;
        ctx.ui.statusFilter = '';
        ctx.ui.search = '';
      }
      ctx.navigate('#/admin/tenants');
      break;
    case 'add-payment':
      openPaymentForm({ tenantId, period: el.dataset.period });
      break;
    case 'delete-payment':
      await deletePayment(id);
      break;
    case 'cancel-month':
      await cancelMonthPayment(tenantId, el.dataset.period);
      break;
    case 'receipt':
      openReceipt(id);
      break;
    case 'remind':
      await remindTenant(tenantId);
      break;
    case 'remind-all':
      openRemindAll();
      break;
    case 'copy-link':
      await copyTenantLink(tenantId);
      break;
    case 'open-link':
      await openTenantLink(tenantId);
      break;
    case 'wa-link':
      await sendTenantLink(tenantId);
      break;
    case 'download-links':
      await downloadAllLinks();
      break;
    case 'copy-admin-link': {
      const info = current.ctx?.cloud?.info?.();
      const link = info?.configured ? info.adminLink : `${siteBase()}#/admin`;
      if (await copyText(link)) toast('تم نسخ رابط الإدارة');
      else toast('تعذر النسخ', 'error');
      break;
    }
    case 'sync-now':
    case 'cloud-sync':
      await ctx.cloud.syncNow();
      break;
    case 'cloud-enable':
      await enableCloud();
      break;
    case 'cloud-load-site':
      await loadCloudFromSite();
      break;
    case 'cloud-disable':
      await disableCloud();
      break;
    case 'cloud-copy-code': {
      const info = ctx.cloud.info();
      if (await copyText(info.syncCode)) toast('تم نسخ رمز الربط — الصقه في الجهاز الآخر');
      else toast('تعذر النسخ', 'error');
      break;
    }
    case 'cloud-copy-link': {
      const info = ctx.cloud.info();
      if (await copyText(info.adminLink)) toast('تم نسخ رابط الإدارة الموحّد');
      else toast('تعذر النسخ', 'error');
      break;
    }
    case 'export-json':
      exportJson();
      break;
    case 'import-json':
      document.getElementById('import-file')?.click();
      break;
    case 'export-csv':
      downloadFile(`عقار-الدفعات-${todayISO()}.csv`, paymentsCsv(db), 'text/csv');
      toast('تم تصدير ملف الدفعات');
      break;
    case 'reset-template':
      if (await confirmDialog({ title: 'استعادة القالب الافتراضي', message: 'سيتم استبدال نص رسالة التذكير الحالية بالقالب الافتراضي.', confirmText: 'استعادة' })) {
        db.settings.waTemplate = DEFAULT_WA_TEMPLATE;
        ctx.save();
        ctx.refresh();
        toast('تمت استعادة القالب الافتراضي');
      }
      break;
    case 'month-prev':
      if (ctx.ui) ctx.ui.month = addMonths(ctx.ui.month || currentMonth(), -1);
      ctx.refresh({ keepScroll: false });
      break;
    case 'month-next':
      if (ctx.ui) ctx.ui.month = addMonths(ctx.ui.month || currentMonth(), 1);
      ctx.refresh({ keepScroll: false });
      break;
    case 'month-today':
      if (ctx.ui) ctx.ui.month = currentMonth();
      ctx.refresh({ keepScroll: false });
      break;
    case 'reset-data':
      await resetEverything();
      break;
    case 'print': {
      const sheet = document.querySelector('#modal-root .receipt-sheet');
      if (sheet) printHTML(sheet.outerHTML);
      else window.print();
      break;
    }
    case 'send-receipt':
      await sendReceiptMessage(id);
      break;
    case 'notify-month':
      await notifyMonth(tenantId, el.dataset.period);
      break;
    default:
      break;
  }
}

async function handleForm(form, submitter) {
  const kind = form.dataset.form;
  const { db, ctx } = current;
  const data = formToObject(form);

  if (kind === 'cloud-link') {
    const code = String(data.code || '').trim();
    if (!code) return setFormError(form, 'الصق رمز المزامنة أو رابط الإدارة أولاً');
    const hasLocalData = db.tenants.length > 0 && !db.isDemo;
    if (hasLocalData) {
      const proceed = await confirmDialog({
        title: 'ربط هذا الجهاز بالسحابة',
        message: 'سيتم استبدال بيانات هذا المتصفح ببياناتك المحفوظة في السحابة. هل تريد المتابعة؟',
        confirmText: 'ربط واستبدال',
        danger: true,
      });
      if (!proceed) return;
    }
    await ctx.cloud.link(code);
    ctx.refresh();
    toast('تم ربط هذا الجهاز بالسحابة وتحميل بياناتك');
    return true;
  }

  if (kind === 'property') {
    const name = (data.name || '').trim();
    if (!name) return setFormError(form, 'اسم العقار مطلوب');
    const payload = {
      id: form.dataset.id || undefined,
      name,
      type: data.type || PROPERTY_TYPES[0],
      city: data.city || '',
      district: data.district || '',
      address: data.address || '',
      units: Number(data.units) || 0,
      notes: data.notes || '',
    };
    if (form.dataset.id) {
      const existing = propertyOf(db, form.dataset.id);
      if (existing) Object.assign(existing, payload);
    } else {
      db.properties.push({ ...payload, id: `pr_${Math.random().toString(36).slice(2, 9)}`, createdAt: new Date().toISOString() });
    }
    ctx.save();
    closeModal();
    ctx.refresh();
    toast(form.dataset.id ? 'تم تحديث بيانات العقار' : 'تمت إضافة العقار');
    return true;
  }

  if (kind === 'tenant') {
    const name = (data.name || '').trim();
    if (!name) return setFormError(form, 'اسم المستأجر مطلوب');
    if (!data.propertyId) return setFormError(form, 'اختر العقار التابع له المستأجر');
    if (!db.properties.some((p) => p.id === data.propertyId)) return setFormError(form, 'العقار المحدد غير موجود');
    const rent = Number(data.rent);
    if (!Number.isFinite(rent) || rent <= 0) return setFormError(form, 'أدخل قيمة إيجار شهرية صحيحة');
    if (!data.startDate) return setFormError(form, 'تاريخ بداية العقد مطلوب');
    if (data.endDate && data.endDate < data.startDate) return setFormError(form, 'تاريخ نهاية العقد يجب أن يكون بعد بدايته');
    const payload = {
      name,
      phone: data.phone || '',
      propertyId: data.propertyId,
      unit: data.unit || '',
      rent: Math.round(rent * 100) / 100,
      dueDay: 1,
      startDate: data.startDate,
      endDate: data.status === 'ended' ? data.endDate || '' : '',
      status: data.status === 'ended' ? 'ended' : 'active',
      deposit: Number(data.deposit) || 0,
      notes: data.notes || '',
    };
    if (form.dataset.id) {
      const existing = tenantOf(db, form.dataset.id);
      if (existing) Object.assign(existing, payload);
    } else {
      db.tenants.push({
        ...payload,
        id: `tn_${Math.random().toString(36).slice(2, 9)}`,
        publicId: Math.random().toString(36).slice(2, 12),
        createdAt: new Date().toISOString(),
      });
    }
    ctx.save();
    closeModal();
    ctx.refresh();
    toast(form.dataset.id ? 'تم تحديث بيانات المستأجر' : 'تمت إضافة المستأجر');
    return true;
  }

  if (kind === 'payment') {
    const tenant = tenantOf(db, data.tenantId);
    if (!tenant) return setFormError(form, 'اختر المستأجر');
    const amount = Number(data.amount);
    if (!Number.isFinite(amount) || amount <= 0) return setFormError(form, 'أدخل مبلغاً صحيحاً أكبر من صفر');
    if (!/^\d{4}-\d{2}$/.test(data.period || '')) return setFormError(form, 'اختر شهر الدفعة');
    if (!data.paidAt) return setFormError(form, 'تاريخ السداد مطلوب');
    const payment = {
      id: `pm_${Math.random().toString(36).slice(2, 9)}`,
      tenantId: tenant.id,
      period: data.period,
      amount: Math.round(amount * 100) / 100,
      paidAt: data.paidAt,
      method: DEFAULT_PAY_METHOD,
      ref: data.ref || '',
      notes: data.notes || '',
      createdAt: new Date().toISOString(),
    };
    if (form.dataset.id) {
      const existing = db.payments.find((p) => p.id === form.dataset.id);
      if (existing) Object.assign(existing, payment, { id: existing.id });
    } else {
      db.payments.push(payment);
    }
    ctx.save();
    closeModal();
    ctx.refresh();
    toast(form.dataset.id ? 'تم تحديث الدفعة' : 'تم تسجيل الدفعة بنجاح');
    if (submitter?.dataset.mode === 'receipt') setTimeout(() => openReceipt(payment.id), 120);
    return true;
  }

  if (kind === 'settings') {
    const pin = String(data.pin || '').trim();
    if (!/^\d{4,8}$/.test(pin)) return setFormError(form, 'الرقم السري يجب أن يتكون من 4 إلى 8 أرقام');
    const graceDays = Number(data.graceDays);
    if (!Number.isFinite(graceDays) || graceDays < 0 || graceDays > 60) return setFormError(form, 'مهلة السماح بين 0 و60 يوماً');
    const legalDays = Number(data.legalDays);
    if (!Number.isFinite(legalDays) || legalDays < 1 || legalDays > 30) return setFormError(form, 'مهلة الإجراءات النظامية بين 1 و30 يوماً');
    db.settings.managementName = data.managementName || 'إدارة عقار';
    db.settings.ownerName = data.ownerName || '';
    db.settings.currency = CURRENCIES[data.currency] ? data.currency : 'SAR';
    db.settings.countryCode = String(data.countryCode || '966').replace(/\D/g, '') || '966';
    db.settings.graceDays = Math.round(graceDays);
    db.settings.legalDays = Math.round(legalDays);
    db.settings.pin = pin;
    ctx.save();
    ctx.cloud?.registerSite?.();
    ctx.refresh();
    toast('تم حفظ الإعدادات');
    return true;
  }

  if (kind === 'template') {
    if (!String(data.waTemplate || '').trim()) return setFormError(form, 'نص الرسالة لا يمكن أن يكون فارغاً');
    db.settings.waTemplate = data.waTemplate;
    ctx.save();
    ctx.refresh();
    toast('تم حفظ قالب الرسالة');
    return true;
  }

  return false;
}

/* =====================================================================
   نماذج العقارات والمستأجرين والدفعات
   ===================================================================== */

function openPropertyForm(property = null) {
  const { db, ctx } = current;
  const isEdit = !!property;
  openModal({
    title: isEdit ? 'تعديل العقار' : 'إضافة عقار جديد',
    subtitle: 'بيانات العقار تظهر في كشوف حساب المستأجرين',
    body: `<form data-form="property" data-id="${isEdit ? e(property.id) : ''}" id="property-form">
      <div class="form-grid">
        ${field({ label: 'اسم العقار', name: 'name', value: property?.name || '', required: true, placeholder: 'مثال: عمارة النخيل', span: 2 })}
        ${selectField({ label: 'نوع العقار', name: 'type', value: property?.type || PROPERTY_TYPES[0], options: PROPERTY_TYPES })}
        ${field({ label: 'عدد الوحدات', name: 'units', type: 'number', value: property?.units ? String(property.units) : '', attrs: 'min="0" step="1"', placeholder: '8' })}
        ${field({ label: 'المدينة', name: 'city', value: property?.city || '', placeholder: 'الرياض' })}
        ${field({ label: 'الحي', name: 'district', value: property?.district || '', placeholder: 'حي الملقا' })}
        ${field({ label: 'العنوان التفصيلي', name: 'address', value: property?.address || '', span: 2, placeholder: 'شارع…' })}
        ${textareaField({ label: 'ملاحظات', name: 'notes', value: property?.notes || '', rows: 2, span: 2 })}
      </div>
      <p class="form-error"></p>
    </form>`,
    footer: `${isEdit ? `<button class="btn btn-danger" type="button" data-act="delete-property" data-id="${e(property.id)}">${icon('trash')} حذف</button>` : ''}
      <button class="btn btn-ghost" type="button" data-close="1">إلغاء</button>
      <button class="btn btn-primary" type="submit" form="property-form">${icon('check')} ${isEdit ? 'حفظ التعديلات' : 'إضافة العقار'}</button>`,
  });
}

function openTenantForm(tenant = null, presetPropertyId = '') {
  const { db } = current;
  if (!db.properties.length) {
    toast('أضف عقاراً أولاً قبل تسجيل المستأجرين', 'error');
    openPropertyForm();
    return;
  }
  const isEdit = !!tenant;
  const propertyOptions = db.properties.map((p) => ({ value: p.id, label: p.name }));
  const value = tenant || {
    name: '', phone: '', propertyId: presetPropertyId || db.properties[0].id, unit: '',
    rent: '', dueDay: 1, startDate: `${currentMonth()}-01`, status: 'active', endDate: '', deposit: '', notes: '',
  };
  openModal({
    title: isEdit ? 'تعديل بيانات المستأجر' : 'إضافة مستأجر جديد',
    subtitle: isEdit ? 'يمكنك تعديل بيانات العقد والإيجار' : 'املأ بيانات العقد ورقم الواتساب للتذكيرات',
    size: 'lg',
    body: `<form data-form="tenant" data-id="${isEdit ? e(tenant.id) : ''}" id="tenant-form">
      <div class="form-grid">
        ${field({ label: 'اسم المستأجر', name: 'name', value: value.name || '', required: true, placeholder: 'الاسم الكامل' })}
        ${field({ label: 'رقم الجوال (واتساب)', name: 'phone', value: value.phone || '', placeholder: '05xxxxxxxx', attrs: 'inputmode="tel" dir="ltr"', hint: 'يُستخدم لإرسال التذكيرات وروابط الحساب' })}
        ${selectField({ label: 'العقار', name: 'propertyId', value: value.propertyId, options: propertyOptions, required: true })}
        ${field({ label: 'الوحدة', name: 'unit', value: value.unit || '', placeholder: 'شقة 101' })}
        ${field({ label: 'الإيجار الشهري', name: 'rent', type: 'number', value: value.rent ? String(value.rent) : '', required: true, attrs: 'min="1" step="0.01"' })}
        <div class="field">
          <span class="field-label">يوم الاستحقاق</span>
          <div class="static-value">${icon('calendar')} يوم 1 من كل شهر</div>
          <span class="field-hint">ثابت لجميع المستأجرين</span>
        </div>
        ${field({ label: 'تاريخ بداية العقد', name: 'startDate', type: 'date', value: value.startDate || '', required: true })}
        ${field({ label: 'الوديعة', name: 'deposit', type: 'number', value: value.deposit ? String(value.deposit) : '', attrs: 'min="0" step="0.01"' })}
        ${selectField({ label: 'حالة العقد', name: 'status', value: value.status || 'active', options: [{ value: 'active', label: 'نشط' }, { value: 'ended', label: 'منتهي' }] })}
        ${field({ label: 'تاريخ نهاية العقد', name: 'endDate', type: 'date', value: value.endDate || '', hint: 'اختياري — مطلوب إن كانت الحالة منتهي' })}
        ${textareaField({ label: 'ملاحظات', name: 'notes', value: value.notes || '', rows: 2, span: 2 })}
      </div>
      <p class="form-error"></p>
    </form>`,
    footer: `${isEdit ? `<button class="btn btn-danger" type="button" data-act="delete-tenant" data-id="${e(tenant.id)}">${icon('trash')} حذف</button>` : ''}
      <button class="btn btn-ghost" type="button" data-close="1">إلغاء</button>
      <button class="btn btn-primary" type="submit" form="tenant-form">${icon('check')} ${isEdit ? 'حفظ التعديلات' : 'إضافة المستأجر'}</button>`,
  });
}

function openPaymentForm({ tenantId = '', period = '' } = {}) {
  const { db } = current;
  if (!db.tenants.length) {
    toast('أضف مستأجراً أولاً', 'error');
    return;
  }
  const selectedPeriod = period || current.ctx?.ui?.month || currentMonth();
  const tenantOptions = db.tenants.map((t) => ({ value: t.id, label: `${t.name} — ${propertyOf(db, t.propertyId)?.name || ''}` }));
  const tenant = tenantOf(db, tenantId) || db.tenants[0];
  const alreadyPaid = db.payments.filter((p) => p.tenantId === tenant.id && p.period === selectedPeriod).reduce((s, p) => s + p.amount, 0);
  const remaining = Math.max(0, tenant.rent - alreadyPaid);
  openModal({
    title: 'تسجيل دفعة إيجار',
    subtitle: 'تُضاف الدفعة إلى سجل المستأجر مباشرة',
    body: `<form data-form="payment" id="payment-form">
      <div class="form-grid">
        ${selectField({ label: 'المستأجر', name: 'tenantId', value: tenant.id, options: tenantOptions, required: true })}
        ${field({ label: 'عن شهر', name: 'period', type: 'month', value: selectedPeriod, required: true })}
        ${field({ label: 'المبلغ', name: 'amount', type: 'number', value: remaining ? String(remaining) : String(tenant.rent), required: true, attrs: 'min="1" step="0.01"' })}
        ${field({ label: 'تاريخ السداد', name: 'paidAt', type: 'date', value: todayISO(), required: true })}
        <div class="field">
          <span class="field-label">طريقة السداد</span>
          <div class="static-value">${icon('wallet')} ${DEFAULT_PAY_METHOD}</div>
          <span class="field-hint">تُسجَّل كل الدفعات تلقائياً كتحويل بنكي</span>
        </div>
        ${field({ label: 'المرجع / رقم الإيصال', name: 'ref', value: '', placeholder: 'اختياري' })}
        ${textareaField({ label: 'ملاحظات', name: 'notes', value: '', rows: 2, span: 2, placeholder: 'اختياري — مثال: دفعة جزئية' })}
      </div>
      <div class="form-note" id="payment-hint">المتبقي على هذا المستأجر لهذا الشهر: <b>${e(formatMoney(remaining, db.settings.currency))}</b>${alreadyPaid ? ` — المسدد: ${e(formatMoney(alreadyPaid, db.settings.currency))}` : ''}</div>
      <p class="form-error"></p>
    </form>`,
    footer: `<button class="btn btn-ghost" type="button" data-close="1">إلغاء</button>
      <button class="btn btn-soft" type="submit" form="payment-form" data-mode="receipt">${icon('receipt')} حفظ وسند قبض</button>
      <button class="btn btn-primary" type="submit" form="payment-form" data-mode="save">${icon('check')} حفظ الدفعة</button>`,
    onMount(modal) {
      const form = modal.querySelector('#payment-form');
      const tenantSelect = form?.querySelector('[name="tenantId"]');
      const periodInput = form?.querySelector('[name="period"]');
      const amountInput = form?.querySelector('[name="amount"]');
      const hint = modal.querySelector('#payment-hint');
      if (!form || !tenantSelect) return;
      let touched = false;
      amountInput?.addEventListener('input', () => { touched = true; });
      const refreshHint = () => {
        const t = tenantOf(db, tenantSelect.value);
        const p = periodInput?.value || selectedPeriod;
        if (!t) return;
        const paid = db.payments.filter((x) => x.tenantId === t.id && x.period === p).reduce((s, x) => s + x.amount, 0);
        const rest = Math.max(0, t.rent - paid);
        if (hint) hint.innerHTML = `المتبقي على هذا المستأجر لهذا الشهر: <b>${e(formatMoney(rest, db.settings.currency))}</b>${paid ? ` — المسدد: ${e(formatMoney(paid, db.settings.currency))}` : ''}`;
        if (!touched && amountInput) amountInput.value = rest ? String(rest) : String(t.rent);
      };
      tenantSelect.addEventListener('change', refreshHint);
      periodInput?.addEventListener('change', refreshHint);
    },
  });
}

/* =====================================================================
   إجراءات الحذف
   ===================================================================== */

async function enableCloud() {
  const { ctx } = current;
  try {
    const info = ctx.cloud.info();
    if (info.configured) {
      toast('الحفظ السحابي مفعّل بالفعل', 'info');
      return;
    }
    const proceed = await confirmDialog({
      title: 'تفعيل الحفظ السحابي',
      message: 'سيتم رفع بياناتك الحالية إلى سحابة Cloudflare وحفظ كل تعديل تلقائياً. إن كنت فعّلت المزامنة على جهاز آخر، لا تُفعّلها هنا — استخدم «ربط جهاز موجود» برمز المزامنة بدلاً من ذلك.',
      confirmText: 'تفعيل الآن',
    });
    if (!proceed) return;
    await ctx.cloud.enable();
    ctx.navigate('#/admin/settings');
    ctx.refresh();
    let copied = false;
    try {
      copied = await copyText(ctx.cloud.info().adminLink);
    } catch {
      copied = false;
    }
    toast(copied
      ? 'تم تفعيل الحفظ السحابي ونسخ رابط الإدارة الموحّد — افتحه على جوالك'
      : 'تم تفعيل الحفظ السحابي — انسخ رابط الإدارة الموحّد لبقية أجهزتك');
  } catch (err) {
    console.error(err);
    toast(err?.message || 'تعذر تفعيل الحفظ السحابي', 'error');
  }
}

async function loadCloudFromSite() {
  const { db, ctx } = current;
  try {
    const result = await ctx.cloud.loadFromPin(db.settings.pin);
    if (result === 'cancelled') {
      toast('أُلغي تحميل البيانات السحابية', 'info');
      return;
    }
    ctx.refresh();
    toast(result === 'uploaded'
      ? 'تم رفع بيانات هذا الجهاز إلى السحابة'
      : 'تم تحميل بياناتك السحابية — نفس البيانات على كل أجهزتك');
  } catch (err) {
    console.error(err);
    if (err?.status === 401) {
      toast('الرقم السري المحلي لا يطابق بيانات السحابة — استخدم «الدخول بالرقم الصحيح»', 'error');
    } else {
      toast(err?.message || 'تعذر تحميل البيانات السحابية', 'error');
    }
  }
}

async function disableCloud() {
  const { ctx } = current;
  const proceed = await confirmDialog({
    title: 'إيقاف المزامنة على هذا الجهاز',
    message: 'ستبقى بياناتك محفوظة في السحابة وعلى هذا الجهاز، لكن التعديلات الجديدة هنا لن تُزامن حتى تعيد الربط.',
    confirmText: 'إيقاف المزامنة',
    danger: true,
  });
  if (!proceed) return;
  ctx.cloud.disable();
  ctx.refresh();
  toast('تم إيقاف المزامنة على هذا الجهاز — بياناتك السحابية محفوظة');
}

async function deleteProperty(id) {
  const { db, ctx } = current;
  const property = propertyOf(db, id);
  if (!property) return;
  const tenants = db.tenants.filter((t) => t.propertyId === id);
  if (tenants.length) {
    toast('لا يمكن حذف عقار مرتبط بمستأجرين — احذف أو انقل المستأجرين أولاً', 'error');
    return;
  }
  if (!(await confirmDialog({ title: 'حذف العقار', message: `سيتم حذف «${property.name}» نهائياً. هل أنت متأكد؟`, confirmText: 'حذف العقار', danger: true }))) return;
  db.properties = db.properties.filter((p) => p.id !== id);
  ctx.save();
  ctx.refresh();
  toast('تم حذف العقار');
}

async function deleteTenant(id) {
  const { db, ctx } = current;
  const tenant = tenantOf(db, id);
  if (!tenant) return;
  const count = db.payments.filter((p) => p.tenantId === id).length;
  if (!(await confirmDialog({ title: 'حذف المستأجر', message: `سيتم حذف «${tenant.name}» و${count} دفعة مسجلة له نهائياً. هل أنت متأكد؟`, confirmText: 'حذف المستأجر', danger: true }))) return;
  db.tenants = db.tenants.filter((t) => t.id !== id);
  db.payments = db.payments.filter((p) => p.tenantId !== id);
  ctx.save();
  closeModal();
  ctx.navigate('#/admin/tenants');
  ctx.refresh();
  toast('تم حذف المستأجر');
}

async function deletePayment(id) {
  const { db, ctx } = current;
  const payment = db.payments.find((p) => p.id === id);
  if (!payment) return;
  const tenant = tenantOf(db, payment.tenantId);
  const message = `سيتم إلغاء دفعة ${monthLabel(payment.period)} بمبلغ ${formatMoney(payment.amount, db.settings.currency)} للمستأجر «${tenant?.name || ''}»، وسيُعاد احتساب المتبقي وحالة السداد تلقائياً.`;
  if (!(await confirmDialog({ title: 'إلغاء السداد', message, confirmText: 'نعم، إلغاء السداد', danger: true }))) return;
  db.payments = db.payments.filter((p) => p.id !== id);
  ctx.save();
  ctx.refresh();
  toast('تم إلغاء السداد');
}

async function cancelMonthPayment(tenantId, period) {
  const { db, ctx } = current;
  const tenant = tenantOf(db, tenantId);
  if (!tenant) return;
  const list = db.payments.filter((p) => p.tenantId === tenantId && p.period === period);
  if (!list.length) {
    toast('لا توجد دفعات مسجلة لهذا الشهر', 'info');
    return;
  }
  const total = list.reduce((sum, p) => sum + p.amount, 0);
  const countText = list.length === 1 ? 'الدفعة المسجلة' : `${list.length} دفعات مسجلة`;
  const message = `سيتم إلغاء ${countText} عن ${monthLabel(period)} بمبلغ ${formatMoney(total, db.settings.currency)} للمستأجر «${tenant.name}»، وسيعود الشهر غير مسدد وتُحدَّث المتأخرات تلقائياً.`;
  if (!(await confirmDialog({ title: 'إلغاء سداد الشهر', message, confirmText: 'نعم، إلغاء السداد', danger: true }))) return;
  db.payments = db.payments.filter((p) => !(p.tenantId === tenantId && p.period === period));
  ctx.save();
  ctx.refresh();
  toast(`تم إلغاء سداد ${monthLabel(period)}`);
}

async function resetEverything() {
  const { ctx } = current;
  if (!(await confirmDialog({ title: 'مسح كل البيانات', message: 'سيتم حذف جميع العقارات والمستأجرين والدفعات نهائياً من هذا المتصفح. لا يمكن التراجع. تأكد من أخذ نسخة احتياطية أولاً.', confirmText: 'مسح كل البيانات', danger: true }))) return;
  ctx.replaceDb(createEmptyDb());
  ctx.save();
  closeModal();
  ctx.navigate('#/admin');
  ctx.refresh();
  toast('تم مسح كل البيانات');
}

/* =====================================================================
   الروابط
   ===================================================================== */

async function buildLink(tenant) {
  const { db } = current;
  const property = propertyOf(db, tenant.propertyId);
  const payments = db.payments.filter((p) => p.tenantId === tenant.id);
  const payload = buildTenantPayload(tenant, property, payments, db.settings);
  const encoded = await encodePayload(payload);
  return tenantLink(siteBase(), tenant.publicId, encoded);
}

async function copyTenantLink(tenantId) {
  const { db } = current;
  const tenant = tenantOf(db, tenantId);
  if (!tenant) return;
  const url = await buildLink(tenant);
  const ok = await copyText(url);
  if (ok) toast(`تم نسخ رابط ${tenant.name}`);
  else toast('تعذر النسخ — جرّب متصفحاً آخر', 'error');
}

async function openTenantLink(tenantId) {
  const { db } = current;
  const tenant = tenantOf(db, tenantId);
  if (!tenant) return;
  const win = window.open('about:blank', '_blank');
  const url = await buildLink(tenant);
  if (win) win.location.replace(url);
  else window.open(url, '_blank', 'noopener');
}

async function sendTenantLink(tenantId) {
  const { db } = current;
  const tenant = tenantOf(db, tenantId);
  if (!tenant) return;
  const url = await buildLink(tenant);
  const text = `السلام عليكم ${tenant.name}،\nهذا رابط كشف حسابك لدى ${db.settings.managementName || 'الإدارة'}:\n${url}\n\nيمكنك من خلاله الاطلاع على سجل دفعاتك وحالة انتظامك.`;
  const link = waLink(tenant.phone, text, db.settings.countryCode);
  if (!link) {
    toast('لا يوجد رقم جوال صحيح لهذا المستأجر — أضف الرقم أولاً', 'error');
    return;
  }
  window.open(link, '_blank', 'noopener');
}

async function downloadAllLinks() {
  const { db } = current;
  if (!db.tenants.length) {
    toast('لا يوجد مستأجرون بعد', 'error');
    return;
  }
  const lines = [`روابط كشوف حساب المستأجرين — ${db.settings.managementName || 'عقار'}`, `تاريخ الإنشاء: ${dateLabel(todayISO())}`, ''];
  for (const tenant of db.tenants) {
    const property = propertyOf(db, tenant.propertyId);
    const url = await buildLink(tenant);
    lines.push(`■ ${tenant.name} — ${property?.name || ''} ${tenant.unit ? `(${tenant.unit})` : ''}`);
    lines.push(`  الجوال: ${tenant.phone || '—'}`);
    lines.push(`  الرابط: ${url}`);
    lines.push('');
  }
  downloadFile(`روابط-المستأجرين-${todayISO()}.txt`, lines.join('\r\n'), 'text/plain');
  toast('تم تنزيل ملف الروابط');
}

async function remindTenant(tenantId) {
  const { db } = current;
  const tenant = tenantOf(db, tenantId);
  if (!tenant) return;
  const property = propertyOf(db, tenant.propertyId);
  const fin = computeTenant(tenant, db.payments, db.settings);
  const message = buildReminder({ tenant, property, fin }, db.settings);
  if (!message.link) {
    toast('أضف رقم جوال صحيح للمستأجر لإرسال التذكير', 'error');
    return;
  }
  if (!fin.arrears && !fin.overdueRows.length) {
    const proceed = await confirmDialog({ title: 'لا توجد متأخرات', message: 'هذا المستأجر غير متأخر حالياً. هل تريد إرسال رسالة تذكير مع ذلك؟', confirmText: 'إرسال الرسالة' });
    if (!proceed) return;
  }
  window.open(message.link, '_blank', 'noopener');
}

function openRemindAll() {
  const { db } = current;
  const late = lateTenants(db, db.settings);
  if (!late.length) {
    toast('لا يوجد متأخرون حالياً — كل المستأجرين منتظمون', 'info');
    return;
  }
  const rowsHtml = late.map(({ tenant, property, fin }) => {
    return `<div class="list-row">
      ${avatar(tenant.name)}
      <div class="list-row-main"><strong>${e(tenant.name)}</strong><span>${e(property?.name || '')} · ${e(formatMoney(fin.arrears, db.settings.currency))} · ${fin.arrearsMonths} ${fin.arrearsMonths === 1 ? 'شهر' : 'أشهر'}</span></div>
      <button class="btn btn-sm btn-wa" type="button" data-act="remind" data-tenant="${e(tenant.id)}" ${tenant.phone ? '' : 'disabled'}>${icon('whatsapp')} إرسال</button>
    </div>`;
  }).join('');
  openModal({
    title: 'تذكير المتأخرين عبر واتساب',
    subtitle: `${late.length} مستأجر لديه متأخرات — ستفتح رسالة جاهزة لكل مستأجر`,
    size: 'lg',
    body: `<div class="form-note" style="margin:0 0 12px">${icon('alert')} تأكد من صحة أرقام الجوال. تُفتح محادثة واتساب برسالة معبأة تلقائياً، ويمكنك مراجعتها قبل الإرسال.</div>
      <div class="list-rows" style="border:1px solid var(--line);border-radius:12px;overflow:hidden">${rowsHtml}</div>`,
    footer: `<button class="btn btn-ghost" type="button" data-close="1">إغلاق</button>`,
  });
}

/* =====================================================================
   سند القبض
   ===================================================================== */

function buildReceiptData(payment) {
  const { db } = current;
  const tenant = tenantOf(db, payment.tenantId);
  const property = propertyOf(db, tenant?.propertyId);
  if (!tenant) return null;
  const fin = computeTenant(tenant, db.payments, db.settings);
  const row = fin.rows.find((r) => r.month === payment.period);
  return {
    tenant: { name: tenant.name, unit: tenant.unit || '', rent: Number(tenant.rent) || 0 },
    property: { name: property?.name || '', city: property?.city || '' },
    payment: {
      id: payment.id,
      period: payment.period,
      amount: payment.amount,
      paidAt: payment.paidAt,
      method: payment.method,
      ref: payment.ref || '',
      notes: payment.notes || '',
    },
    settings: {
      currency: db.settings.currency,
      managementName: db.settings.managementName || 'الإدارة',
      ownerName: db.settings.ownerName || '',
    },
    receiptNo: receiptNumber(payment),
    summary: {
      remaining: row ? row.remaining : Math.max(0, (Number(tenant.rent) || 0) - payment.amount),
      totalPaid: fin.totalPaid,
      arrears: fin.arrears,
      nextDueISO: fin.nextDue?.dueISO || '',
      nextAmount: fin.nextDue?.amount || 0,
    },
    issuedAt: new Date().toISOString(),
  };
}

function receiptHTML(payment) {
  const data = buildReceiptData(payment);
  return data ? renderReceiptSheet(data) : '';
}

function openReceipt(paymentId) {
  const { db } = current;
  const payment = db.payments.find((p) => p.id === paymentId);
  if (!payment) return;
  const tenant = tenantOf(db, payment.tenantId);
  openModal({
    title: 'سند استلام الدفعة',
    subtitle: `${tenant?.name || ''} — ${monthLabel(payment.period)}`,
    size: 'lg',
    body: receiptHTML(payment),
    footer: `<button class="btn btn-ghost" type="button" data-close="1">إغلاق</button>
      <button class="btn btn-cancel" type="button" data-act="delete-payment" data-id="${e(payment.id)}">${icon('x')} إلغاء السداد</button>
      <button class="btn btn-primary" type="button" data-act="send-receipt" data-id="${e(payment.id)}">${icon('whatsapp')} إرسال الإشعار واتساب</button>
      <button class="btn btn-soft" type="button" data-act="print" data-id="${e(payment.id)}">${icon('printer')} طباعة / PDF</button>`,
  });
}

async function notifyMonth(tenantId, period) {
  const { db } = current;
  const tenant = tenantOf(db, tenantId);
  if (!tenant) return;
  const payments = db.payments
    .filter((p) => p.tenantId === tenantId && p.period === period)
    .sort((a, b) => (a.paidAt === b.paidAt ? (a.createdAt < b.createdAt ? 1 : -1) : a.paidAt < b.paidAt ? 1 : -1));
  if (!payments.length) {
    toast('لا توجد دفعة مسجلة لهذا الشهر', 'info');
    return;
  }
  if (payments.length === 1) {
    await sendReceiptMessage(payments[0].id);
    return;
  }
  const rows = payments.map((p) => `<div class="list-row">
    ${avatar(tenant.name)}
    <div class="list-row-main">
      <strong>${e(formatMoney(p.amount, db.settings.currency))}</strong>
      <span>${e(dateLabel(p.paidAt))} · ${e(p.method)}${p.ref ? ` · ${e(p.ref)}` : ''}</span>
    </div>
    <button class="btn btn-sm btn-wa-soft" type="button" data-act="send-receipt" data-id="${e(p.id)}">${icon('whatsapp')} إرسال الإشعار</button>
  </div>`).join('');
  openModal({
    title: `إشعارات سداد ${monthLabel(period)}`,
    subtitle: `${tenant.name} — هذا الشهر فيه ${payments.length} دفعات، اختر الدفعة المطلوبة`,
    body: `<div class="form-note" style="margin:0 0 12px">${icon('whatsapp')} سيُفتح واتساب برسالة استلام كاملة مع رابط السند، ويُرسل إلى رقم المستأجر المسجل.</div>
      <div class="list-rows" style="border:1px solid var(--line);border-radius:12px;overflow:hidden">${rows}</div>`,
    footer: `<button class="btn btn-ghost" type="button" data-close="1">إغلاق</button>`,
  });
}

async function sendReceiptMessage(paymentId) {
  const { db } = current;
  const payment = db.payments.find((p) => p.id === paymentId);
  if (!payment) return;
  const tenant = tenantOf(db, payment.tenantId);
  if (!tenant) return;
  try {
    const data = buildReceiptData(payment);
    const payload = buildReceiptPayload(data);
    let url;
    try {
      const receiptId = await createShortReceipt(payload);
      url = shortReceiptLink(siteBase(), receiptId);
    } catch (shortError) {
      console.warn('تعذر إنشاء رابط مختصر للسند، سيُستخدم الرابط الطويل', shortError);
      url = receiptLink(siteBase(), await encodePayload(payload));
    }
    const text = buildReceiptNotification(data, url);
    const link = waLink(tenant.phone, text, db.settings.countryCode);
    if (!link) {
      toast('لا يوجد رقم جوال صحيح لهذا المستأجر — أضف الرقم أولاً', 'error');
      return;
    }
    const opened = window.open(link, '_blank', 'noopener');
    if (!opened) {
      toast('اسمح بالنوافذ المنبثقة لإرسال الإشعار', 'error');
      return;
    }
    toast('تم تجهيز إشعار الاستلام مع رابط السند المختصر في واتساب');
  } catch (err) {
    console.error(err);
    toast(err?.message || 'تعذر تجهيز إشعار الاستلام', 'error');
  }
}

/* =====================================================================
   النسخ الاحتياطي
   ===================================================================== */

function exportJson() {
  const { db } = current;
  const payload = {
    app: 'iqar',
    version: 1,
    exportedAt: new Date().toISOString(),
    data: db,
  };
  downloadFile(`عقار-نسخة-${todayISO()}.json`, JSON.stringify(payload, null, 2), 'application/json');
  toast('تم تصدير النسخة الاحتياطية');
}

async function importBackup(file) {
  const { ctx } = current;
  try {
    const text = await readFileText(file);
    const parsed = JSON.parse(text);
    const raw = parsed?.data || parsed;
    if (!raw || typeof raw !== 'object' || !Array.isArray(raw.properties)) throw new Error('ملف النسخة الاحتياطية غير صالح');
    const next = normalizeDb(raw);
    next.isDemo = false;
    const proceed = await confirmDialog({
      title: 'استيراد نسخة احتياطية',
      message: `سيتم استبدال البيانات الحالية بـ ${next.properties.length} عقار و${next.tenants.length} مستأجر و${next.payments.length} دفعة من النسخة المحددة. هل تريد المتابعة؟`,
      confirmText: 'استيراد واستبدال',
      danger: true,
    });
    if (!proceed) return;
    ctx.replaceDb(next);
    ctx.save();
    ctx.refresh();
    toast('تم استيراد النسخة الاحتياطية بنجاح');
  } catch (err) {
    console.error(err);
    toast(err?.message || 'تعذر قراءة ملف النسخة الاحتياطية', 'error');
  }
}

function isDemoDismissed() {
  try {
    return sessionStorage.getItem('iqar.demoDismissed') === '1';
  } catch {
    return false;
  }
}
