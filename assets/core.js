/* =====================================================================
   عقار — منطق العمل الأساسي (بدون اعتماد على DOM)
   يعمل في المتصفح وفي Node للاختبارات
   ===================================================================== */

export const APP_NAME = 'عقار';
export const APP_TAGLINE = 'إدارة العقارات وتحصيل الإيجارات';
export const APP_VERSION = '1.0.0';
export const STORAGE_KEY = 'iqar.db.v1';
export const SESSION_KEY = 'iqar.session.v1';
export const DEFAULT_PIN = '545454';

export const CURRENCIES = {
  SAR: { label: 'ريال سعودي', symbol: 'ر.س' },
  AED: { label: 'درهم إماراتي', symbol: 'د.إ' },
  KWD: { label: 'دينار كويتي', symbol: 'د.ك' },
  QAR: { label: 'ريال قطري', symbol: 'ر.ق' },
  BHD: { label: 'دينار بحريني', symbol: 'د.ب' },
  OMR: { label: 'ريال عماني', symbol: 'ر.ع' },
  JOD: { label: 'دينار أردني', symbol: 'د.أ' },
  EGP: { label: 'جنيه مصري', symbol: 'ج.م' },
  USD: { label: 'دولار أمريكي', symbol: '$' },
};

export const PROPERTY_TYPES = ['عمارة سكنية', 'فيلا', 'شقة', 'مجمع تجاري', 'محل تجاري', 'مكتب', 'أرض', 'أخرى'];
export const PAY_METHODS = ['نقداً', 'تحويل بنكي', 'شيك', 'نقطة بيع', 'أخرى'];
export const DEFAULT_PAY_METHOD = 'تحويل بنكي';

export const DEFAULT_WA_TEMPLATE =
  'السلام عليكم {name}،\n' +
  'نود تذكيركم بأن إيجار {months} لم يُسدَّد بعد، والمبلغ المستحق {amount}.\n' +
  '{details}\n' +
  'نرجو التكرم بالسداد في أقرب وقت، ويسعدنا تواصلكم لأي استفسار.\n' +
  '{legalNotice}\n' +
  'شكراً لتعاونكم،\n' +
  '{management} — {property}';

const LEGACY_WA_TEMPLATE =
  'السلام عليكم {name}،\n' +
  'نود تذكيركم بأن إيجار {months} لم يُسدَّد بعد، والمبلغ المستحق {amount}.\n' +
  'نرجو التكرم بالسداد في أقرب وقت، ويسعدنا تواصلكم لأي استفسار.\n\n' +
  'شكراً لتعاونكم،\n' +
  '{management} — {property}';

export const DEFAULT_RECEIPT_TEMPLATE =
  'تم استلام دفعة إيجار {months} بمبلغ {amount} من {name}.\nشكراً لكم — {management}';

const MONTHS = ['يناير', 'فبراير', 'مارس', 'أبريل', 'مايو', 'يونيو', 'يوليو', 'أغسطس', 'سبتمبر', 'أكتوبر', 'نوفمبر', 'ديسمبر'];
const MONTHS_SHORT = ['ينا', 'فبر', 'مار', 'أبر', 'ماي', 'يون', 'يول', 'أغس', 'سبت', 'أكت', 'نوف', 'ديس'];
const WEEKDAYS = ['الأحد', 'الاثنين', 'الثلاثاء', 'الأربعاء', 'الخميس', 'الجمعة', 'السبت'];

/* ------------------------------ أدوات عامة ------------------------------ */

export function uid(prefix = 'id') {
  return `${prefix}_${Math.random().toString(36).slice(2, 10)}`;
}

export function publicId() {
  return Math.random().toString(36).slice(2, 12);
}

export function pad2(n) {
  return String(n).padStart(2, '0');
}

export function clamp(n, min, max) {
  return Math.min(max, Math.max(min, n));
}

export function round2(n) {
  return Math.round((Number(n) + Number.EPSILON) * 100) / 100;
}

export function toNumber(v, fallback = 0) {
  const n = Number(String(v ?? '').replace(/[^\d.-]/g, ''));
  return Number.isFinite(n) ? n : fallback;
}

export function isoOf(date) {
  return `${date.getFullYear()}-${pad2(date.getMonth() + 1)}-${pad2(date.getDate())}`;
}

export function todayISO() {
  return isoOf(new Date());
}

export function parseISO(value) {
  if (value instanceof Date) return value;
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(value || ''));
  if (!m) return null;
  const d = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
  return Number.isNaN(d.getTime()) ? null : d;
}

export function isValidISO(value) {
  return !!parseISO(value);
}

export function monthOf(value) {
  if (typeof value === 'string' && /^\d{4}-\d{2}$/.test(value)) return value;
  const d = parseISO(value) || (value instanceof Date ? value : null);
  if (!d) return '';
  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}`;
}

export function currentMonth() {
  return monthOf(new Date());
}

export function addMonths(month, count) {
  const [y, m] = String(month).split('-').map(Number);
  const d = new Date(y, m - 1 + count, 1);
  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}`;
}

export function monthDiff(a, b) {
  const [ay, am] = String(a).split('-').map(Number);
  const [by, bm] = String(b).split('-').map(Number);
  return (by - ay) * 12 + (bm - am);
}

export function monthList(from, to) {
  if (!from || !to || monthDiff(from, to) < 0) return [];
  const out = [];
  const count = monthDiff(from, to);
  for (let i = 0; i <= count; i++) out.push(addMonths(from, i));
  return out;
}

export function minMonth(a, b) {
  return a <= b ? a : b;
}

export function maxMonth(a, b) {
  return a >= b ? a : b;
}

export function daysInMonth(month) {
  const [y, m] = String(month).split('-').map(Number);
  return new Date(y, m, 0).getDate();
}

export function dueDateFor(month, dueDay) {
  const day = clamp(Number(dueDay) || 1, 1, 28);
  return `${month}-${pad2(Math.min(day, daysInMonth(month)))}`;
}

export function addDaysISO(iso, days) {
  const d = parseISO(iso);
  if (!d) return iso;
  d.setDate(d.getDate() + days);
  return isoOf(d);
}

export function daysBetween(fromISO, toISOValue) {
  const a = parseISO(fromISO);
  const b = parseISO(toISOValue);
  if (!a || !b) return 0;
  return Math.round((b - a) / 86400000);
}

export function monthLabel(month, short = false) {
  const [y, m] = String(month || '').split('-').map(Number);
  if (!y || !m) return '—';
  return `${(short ? MONTHS_SHORT : MONTHS)[m - 1]} ${y}`;
}

export function monthLabelShort(month) {
  const [, m] = String(month || '').split('-').map(Number);
  return m ? MONTHS_SHORT[m - 1] : '';
}

export function dateLabel(iso, opts = {}) {
  const d = parseISO(iso);
  if (!d) return '—';
  const base = `${d.getDate()} ${MONTHS[d.getMonth()]} ${d.getFullYear()}`;
  return opts.weekday ? `${WEEKDAYS[d.getDay()]}، ${base}` : base;
}

export function dateTimeLabel(isoDate) {
  const d = isoDate ? new Date(isoDate) : null;
  if (!d || Number.isNaN(d.getTime())) return '—';
  return `${dateLabel(isoOf(d))} — ${pad2(d.getHours())}:${pad2(d.getMinutes())}`;
}

export function formatNumber(n) {
  const value = Number(n) || 0;
  return value.toLocaleString('en-US', {
    minimumFractionDigits: Number.isInteger(value) ? 0 : 2,
    maximumFractionDigits: 2,
  });
}

export function currencySymbol(code) {
  return (CURRENCIES[code] || CURRENCIES.SAR).symbol;
}

export function formatMoney(n, currency = 'SAR') {
  return `${formatNumber(n)}\u00a0${currencySymbol(currency)}`;
}

export function isCompactViewport(max = 720) {
  return typeof window !== 'undefined'
    && typeof window.matchMedia === 'function'
    && window.matchMedia(`(max-width: ${max}px)`).matches;
}

export function formatPercent(ratio) {
  if (ratio == null || Number.isNaN(ratio)) return '—';
  return `${Math.round(ratio * 100)}%`;
}

export function initials(name) {
  const parts = String(name || '').trim().split(/\s+/).filter(Boolean);
  if (!parts.length) return '؟';
  if (parts.length === 1) return parts[0].slice(0, 2);
  return `${parts[0][0]}${parts[1][0]}`;
}

export function normalizePhone(raw, defaultCC = '966') {
  let d = String(raw || '').replace(/[^\d+]/g, '');
  if (!d) return '';
  d = d.replace(/^\+/, '').replace(/^00/, '');
  if (d.startsWith('0')) return (defaultCC + d.slice(1)).replace(/\D/g, '');
  if (d.length === 9 && d.startsWith('5')) return `${defaultCC}${d}`;
  return d.replace(/\D/g, '');
}

export function waLink(phone, text, cc = '966') {
  const digits = normalizePhone(phone, cc);
  if (!digits) return '';
  return `https://wa.me/${digits}?text=${encodeURIComponent(text)}`;
}

export function escapeHTML(value) {
  return String(value ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

/* ------------------------------ الإعدادات ------------------------------ */

export const DEFAULT_SETTINGS = {
  pin: DEFAULT_PIN,
  currency: 'SAR',
  countryCode: '966',
  graceDays: 3,
  legalDays: 3,
  managementName: 'إدارة عقار',
  ownerName: '',
  waTemplate: DEFAULT_WA_TEMPLATE,
  receiptTemplate: DEFAULT_RECEIPT_TEMPLATE,
  compactTables: false,
};

export function createEmptyDb() {
  return {
    version: 1,
    isDemo: false,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
    settings: { ...DEFAULT_SETTINGS },
    properties: [],
    tenants: [],
    payments: [],
  };
}

export function normalizeDb(raw) {
  const base = createEmptyDb();
  if (!raw || typeof raw !== 'object') return base;
  const settings = { ...base.settings, ...(raw.settings && typeof raw.settings === 'object' ? raw.settings : {}) };
  settings.graceDays = clamp(Math.round(toNumber(settings.graceDays, 3)), 0, 60);
  settings.legalDays = clamp(Math.round(toNumber(settings.legalDays, 3)), 1, 30);
  if (!String(settings.waTemplate || '').trim() || String(settings.waTemplate).trim() === LEGACY_WA_TEMPLATE.trim()) {
    settings.waTemplate = DEFAULT_WA_TEMPLATE;
  }
  if (!CURRENCIES[settings.currency]) settings.currency = 'SAR';
  if (!/^\d{4,8}$/.test(String(settings.pin || ''))) settings.pin = DEFAULT_PIN;
  if (!String(settings.managementName || '').trim()) settings.managementName = base.settings.managementName;

  const properties = (Array.isArray(raw.properties) ? raw.properties : [])
    .map((p) => ({
      id: String(p.id || uid('pr')),
      name: String(p.name || '').trim(),
      type: String(p.type || 'عمارة سكنية'),
      city: String(p.city || '').trim(),
      district: String(p.district || '').trim(),
      address: String(p.address || '').trim(),
      units: Math.max(0, Math.round(toNumber(p.units, 0))),
      notes: String(p.notes || ''),
      createdAt: p.createdAt || new Date().toISOString(),
    }))
    .filter((p) => p.name);

  const propertiesById = new Map(properties.map((p) => [p.id, p]));
  const tenants = (Array.isArray(raw.tenants) ? raw.tenants : [])
    .map((t) => ({
      id: String(t.id || uid('tn')),
      propertyId: propertiesById.has(String(t.propertyId)) ? String(t.propertyId) : (properties[0]?.id || ''),
      name: String(t.name || '').trim(),
      phone: String(t.phone || '').trim(),
      unit: String(t.unit || '').trim(),
      rent: Math.max(0, round2(toNumber(t.rent, 0))),
      dueDay: clamp(Math.round(toNumber(t.dueDay, 1)), 1, 28),
      startDate: isValidISO(t.startDate) ? t.startDate : todayISO(),
      endDate: isValidISO(t.endDate) ? t.endDate : '',
      deposit: Math.max(0, round2(toNumber(t.deposit, 0))),
      status: t.status === 'ended' ? 'ended' : 'active',
      notes: String(t.notes || ''),
      publicId: String(t.publicId || publicId()).replace(/[^a-z0-9]/gi, '').slice(0, 24) || publicId(),
      createdAt: t.createdAt || new Date().toISOString(),
    }))
    .filter((t) => t.name);

  const tenantsById = new Map(tenants.map((t) => [t.id, t]));
  const payments = (Array.isArray(raw.payments) ? raw.payments : [])
    .map((p) => ({
      id: String(p.id || uid('pm')),
      tenantId: String(p.tenantId || ''),
      period: /^\d{4}-\d{2}$/.test(String(p.period)) ? String(p.period) : currentMonth(),
      amount: Math.max(0, round2(toNumber(p.amount, 0))),
      paidAt: isValidISO(p.paidAt) ? p.paidAt : todayISO(),
      method: DEFAULT_PAY_METHOD,
      ref: String(p.ref || ''),
      notes: String(p.notes || ''),
      createdAt: p.createdAt || new Date().toISOString(),
    }))
    .filter((p) => tenantsById.has(p.tenantId) && p.amount > 0);

  const usedPublicIds = new Set();
  for (const t of tenants) {
    while (!t.publicId || usedPublicIds.has(t.publicId)) t.publicId = publicId();
    usedPublicIds.add(t.publicId);
  }

  return {
    ...base,
    ...raw,
    version: 1,
    isDemo: !!raw.isDemo,
    settings,
    properties,
    tenants,
    payments,
  };
}

export function checkPin(db, input) {
  const expected = String(db?.settings?.pin || DEFAULT_PIN);
  return String(input || '').trim() === expected;
}

/* ------------------------------ التخزين ------------------------------ */

export function loadDb(storage) {
  const store = storage || (typeof localStorage !== 'undefined' ? localStorage : null);
  if (!store) return createDemoDb();
  try {
    const raw = store.getItem(STORAGE_KEY);
    if (raw) return normalizeDb(JSON.parse(raw));
  } catch (err) {
    console.warn('تعذر قراءة البيانات المحفوظة', err);
  }
  const demo = createDemoDb();
  try {
    store.setItem(STORAGE_KEY, JSON.stringify(demo));
  } catch (err) {
    console.warn('تعذر حفظ البيانات التجريبية', err);
  }
  return demo;
}

export function saveDb(db, storage) {
  const store = storage || (typeof localStorage !== 'undefined' ? localStorage : null);
  if (!store) return false;
  db.updatedAt = new Date().toISOString();
  try {
    store.setItem(STORAGE_KEY, JSON.stringify(db));
    return true;
  } catch (err) {
    console.warn('تعذر حفظ البيانات', err);
    return false;
  }
}

/* ------------------------------ الحسابات المالية ------------------------------ */

export function paymentsForTenant(db, tenantId) {
  return db.payments.filter((p) => p.tenantId === tenantId);
}

/**
 * يحسب صفوف الأشهر المستحقة لمستأجر مع حالة كل شهر.
 */
export function tenantRows(tenant, payments, settings, today = todayISO()) {
  const start = monthOf(tenant.startDate);
  const now = monthOf(today);
  if (!start) return [];
  const end = tenant.endDate ? minMonth(monthOf(tenant.endDate), now) : now;
  if (monthDiff(start, end) < 0) return [];

  const paidByPeriod = new Map();
  const tenantPayments = payments.filter((p) => p.tenantId === tenant.id);
  for (const p of tenantPayments) {
    paidByPeriod.set(p.period, round2((paidByPeriod.get(p.period) || 0) + p.amount));
  }

  const grace = clamp(Number(settings?.graceDays ?? 3), 0, 60);
  const rent = Number(tenant.rent) || 0;
  const rows = [];
  for (const month of monthList(start, end)) {
    const paid = paidByPeriod.get(month) || 0;
    const remaining = round2(Math.max(0, rent - paid));
    const dueISO = dueDateFor(month, tenant.dueDay);
    const graceEndISO = addDaysISO(dueISO, grace);
    const status = remaining <= 0.009 ? 'paid' : paid > 0 ? 'partial' : 'unpaid';
    rows.push({
      month,
      label: monthLabel(month),
      expected: rent,
      paid,
      remaining,
      dueISO,
      graceEndISO,
      status,
      overdue: remaining > 0.009 && today > graceEndISO,
      due: today > graceEndISO,
      isCurrent: month === now,
    });
  }
  return rows;
}

export function computeTenant(tenant, payments, settings, today = todayISO()) {
  const rows = tenantRows(tenant, payments, settings, today);
  const all = payments.filter((p) => p.tenantId === tenant.id);
  const dueRows = rows.filter((r) => r.due);
  const paidDueRows = dueRows.filter((r) => r.status === 'paid');
  const overdueRows = rows.filter((r) => r.overdue);
  const arrears = round2(overdueRows.reduce((sum, r) => sum + r.remaining, 0));
  const currentRow = rows.find((r) => r.isCurrent) || null;
  const lastPayment = all.slice().sort((a, b) => (a.paidAt < b.paidAt ? 1 : -1))[0] || null;

  let nextDue = null;
  for (const r of rows) {
    if (r.remaining > 0.009 && today <= r.graceEndISO) {
      nextDue = { month: r.month, dueISO: r.dueISO, amount: r.remaining };
      break;
    }
  }
  if (!nextDue) {
    const startMonth = monthOf(tenant.startDate);
    const nextMonth = startMonth && startMonth > monthOf(today) ? startMonth : addMonths(monthOf(today), 1);
    nextDue = { month: nextMonth, dueISO: dueDateFor(nextMonth, tenant.dueDay), amount: Number(tenant.rent) || 0 };
  }

  let status = 'ok';
  if (tenant.status === 'ended') status = 'ended';
  else if (arrears > 0.009) status = 'late';
  else if (currentRow && currentRow.remaining > 0.009 && daysBetween(today, currentRow.dueISO) >= -7) status = 'due';

  return {
    rows,
    dueCount: dueRows.length,
    paidDueCount: paidDueRows.length,
    onTimeRate: dueRows.length ? paidDueRows.length / dueRows.length : null,
    overdueRows,
    arrears,
    arrearsMonths: overdueRows.length,
    expectedTotal: round2(rows.reduce((s, r) => s + r.expected, 0)),
    collectedTotal: round2(rows.reduce((s, r) => s + Math.min(r.paid, r.expected), 0)),
    totalPaid: round2(all.reduce((s, p) => s + p.amount, 0)),
    paymentsCount: all.length,
    lastPayment,
    currentRow,
    nextDue,
    status,
    currency: settings?.currency || 'SAR',
  };
}

export function regularity(fin) {
  if (!fin || !fin.dueCount) {
    return { key: 'new', label: 'مستأجر جديد', detail: 'لم يحن موعد أول دفعة مستحقة بعد.', tone: 'neutral' };
  }
  if (fin.arrears > 0.009) {
    return {
      key: 'late',
      label: 'متأخر عن السداد',
      detail: `عليه متأخرات بقيمة ${formatMoney(fin.arrears, fin.currency)} عن ${fin.arrearsMonths} ${fin.arrearsMonths === 1 ? 'شهر' : 'أشهر'}.`,
      tone: 'danger',
    };
  }
  const rate = fin.onTimeRate ?? 0;
  if (rate >= 0.95) return { key: 'excellent', label: 'منتظم في السداد', detail: 'جميع الدفعات المستحقة سُددت في وقتها.', tone: 'success' };
  if (rate >= 0.8) return { key: 'good', label: 'منتظم غالباً', detail: 'سُددت معظم الدفعات في وقتها.', tone: 'success' };
  if (rate >= 0.5) return { key: 'fair', label: 'متأخر أحياناً', detail: 'تأخر السداد في بعض الأشهر.', tone: 'warning' };
  return { key: 'poor', label: 'غير منتظم', detail: 'تكرار التأخر في السداد.', tone: 'danger' };
}

export function collectionSummary(db, month, today = todayISO()) {
  const active = db.tenants.filter((t) => {
    const start = monthOf(t.startDate);
    if (!start || start > month) return false;
    if (t.endDate && monthOf(t.endDate) < month) return false;
    return true;
  });
  const paidByTenant = new Map();
  for (const p of db.payments) {
    if (p.period !== month) continue;
    if (!active.some((t) => t.id === p.tenantId)) continue;
    paidByTenant.set(p.tenantId, round2((paidByTenant.get(p.tenantId) || 0) + p.amount));
  }
  let expected = 0;
  let collected = 0;
  let paidCount = 0;
  let partialCount = 0;
  let unpaidCount = 0;
  for (const t of active) {
    const rent = Number(t.rent) || 0;
    const paid = paidByTenant.get(t.id) || 0;
    expected += rent;
    collected += Math.min(paid, rent);
    if (paid >= rent - 0.009 && rent > 0) paidCount += 1;
    else if (paid > 0) partialCount += 1;
    else unpaidCount += 1;
  }
  const rate = expected > 0 ? collected / expected : 0;
  return {
    month,
    expected: round2(expected),
    collected: round2(collected),
    outstanding: round2(Math.max(0, expected - collected)),
    rate,
    tenantsCount: active.length,
    paidCount,
    partialCount,
    unpaidCount,
  };
}

export function monthlySeries(db, count = 12, today = todayISO(), currency = 'SAR') {
  const now = monthOf(today);
  const months = [];
  for (let i = count - 1; i >= 0; i--) months.push(addMonths(now, -i));
  return months.map((month) => {
    const summary = collectionSummary(db, month, today);
    return { month, label: monthLabelShort(month), fullLabel: monthLabel(month), expected: summary.expected, collected: summary.collected, rate: summary.rate };
  });
}

export function lateTenants(db, settings, today = todayISO()) {
  const list = [];
  const properties = new Map(db.properties.map((p) => [p.id, p]));
  for (const tenant of db.tenants) {
    const fin = computeTenant(tenant, db.payments, settings, today);
    if (fin.status === 'late') {
      list.push({ tenant, property: properties.get(tenant.propertyId), fin });
    }
  }
  return list.sort((a, b) => b.fin.arrears - a.fin.arrears);
}

export function upcomingDues(db, settings, days = 14, today = todayISO()) {
  const out = [];
  const properties = new Map(db.properties.map((p) => [p.id, p]));
  for (const tenant of db.tenants) {
    if (tenant.status === 'ended') continue;
    const fin = computeTenant(tenant, db.payments, settings, today);
    const diff = daysBetween(today, fin.nextDue.dueISO);
    if (diff >= 0 && diff <= days && fin.nextDue.amount > 0) {
      out.push({ tenant, property: properties.get(tenant.propertyId), fin, diff });
    }
  }
  return out.sort((a, b) => a.diff - b.diff);
}

export function propertyStats(db, settings, today = todayISO()) {
  const map = new Map();
  for (const p of db.properties) {
    map.set(p.id, { property: p, tenants: 0, rent: 0, arrears: 0, late: 0, collected: 0 });
  }
  for (const t of db.tenants) {
    const entry = map.get(t.propertyId);
    if (!entry) continue;
    const fin = computeTenant(t, db.payments, settings, today);
    entry.tenants += 1;
    entry.rent += Number(t.rent) || 0;
    entry.arrears += fin.arrears;
    entry.late += fin.status === 'late' ? 1 : 0;
  }
  return [...map.values()];
}

/* ------------------------------ رسائل واتساب ------------------------------ */

export function fillTemplate(template, vars) {
  return String(template || '').replace(/\{(\w+)\}/g, (match, key) => (key in vars ? String(vars[key]) : match));
}

export function formatUnitLabel(unit, property) {
  const value = String(unit || '').trim();
  if (!value) return '';
  if (/^(شقة|وحدة|محل|مكتب|فيلا|أرض|قطعة|دور|ملحق|استوديو|غرفة|مستودع|معرض|صالة|مخزن|بناية|عمارة)/.test(value)) {
    return value;
  }
  const type = String(property?.type || '');
  let prefix = 'شقة';
  if (type.includes('تجاري')) prefix = 'محل';
  else if (type.includes('مكتب')) prefix = 'مكتب';
  else if (type.includes('أرض')) prefix = 'قطعة';
  else if (type.includes('فيلا')) prefix = 'فيلا';
  else if (type.includes('مستودع')) prefix = 'مستودع';
  return `${prefix} ${value}`;
}

export function monthsPhrase(rows) {
  const labels = rows.map((r) => monthLabel(r.month));
  if (!labels.length) return 'الشهر الحالي';
  if (labels.length === 1) return labels[0];
  if (labels.length === 2) return `${labels[0]} و${labels[1]}`;
  return `${labels[0]} و${labels[1]} و${labels.length - 2} ${labels.length - 2 === 1 ? 'شهر آخر' : 'أشهر أخرى'}`;
}

export function buildReminder(entry, settings, today = todayISO()) {
  const { tenant, property, fin } = entry;
  const currency = settings.currency || 'SAR';
  const rows = fin.overdueRows.length ? fin.overdueRows : fin.rows.filter((r) => r.remaining > 0).slice(-1);
  const legalDays = clamp(Math.round(toNumber(settings.legalDays, 3)), 1, 30);
  const details = fin.arrears > 0
    ? [
      'تفاصيل الأشهر غير المسددة:',
      ...fin.overdueRows.map((r) => `• ${monthLabel(r.month)} — المتبقي ${formatMoney(r.remaining, currency)} — تاريخ الاستحقاق ${dateLabel(r.dueISO)}`),
    ].join('\n')
    : '';
  const legalNotice = fin.arrears > 0
    ? `في حال عدم السداد خلال ${legalDays} أيام من تاريخ هذه الرسالة، سنضطر لاتخاذ الإجراءات النظامية اللازمة لتحصيل المبلغ.`
    : '';
  const vars = {
    name: tenant.name,
    property: property?.name || 'العقار',
    unit: tenant.unit || '—',
    amount: formatMoney(fin.arrears > 0 ? fin.arrears : fin.nextDue.amount, currency),
    months: monthsPhrase(rows),
    count: rows.length,
    details,
    legalDays,
    legalNotice,
    dueDate: fin.overdueRows[0]?.dueISO ? dateLabel(fin.overdueRows[0].dueISO) : dateLabel(fin.nextDue.dueISO),
    today: dateLabel(today),
    management: settings.managementName || 'الإدارة',
    currency: currencySymbol(currency),
  };
  const text = fillTemplate(settings.waTemplate || DEFAULT_WA_TEMPLATE, vars);
  return { text, vars, link: waLink(tenant.phone, text, settings.countryCode) };
}

export function buildReceiptMessage(tenant, payment, settings) {
  const vars = {
    name: tenant.name,
    property: '',
    unit: tenant.unit || '',
    amount: formatMoney(payment.amount, settings.currency),
    months: monthLabel(payment.period),
    count: 1,
    dueDate: dateLabel(payment.paidAt),
    today: dateLabel(todayISO()),
    management: settings.managementName || 'الإدارة',
    currency: currencySymbol(settings.currency),
  };
  const text = fillTemplate(settings.receiptTemplate || DEFAULT_RECEIPT_TEMPLATE, vars);
  return { text, link: waLink(tenant.phone, text, settings.countryCode) };
}

export function receiptNumber(payment) {
  const idPart = String(payment?.id || '').replace(/[^a-z0-9]/gi, '').slice(-4).toUpperCase() || '0000';
  return `RC-${String(payment?.period || currentMonth()).replace('-', '')}-${idPart}`;
}

/**
 * بيانات سند الاستلام المشتركة بين لوحة الإدارة والسند العام.
 * data: { tenant, property, payment, settings, receiptNo, summary, issuedAt }
 */
export function buildReceiptPayload(data) {
  return {
    v: 1,
    rn: data.receiptNo,
    n: data.tenant?.name || '',
    p: data.property?.name || '',
    u: data.tenant?.unit || '',
    r: Number(data.tenant?.rent) || 0,
    c: data.settings?.currency || 'SAR',
    mg: data.settings?.managementName || 'الإدارة',
    ow: data.settings?.ownerName || '',
    per: data.payment?.period,
    amt: Number(data.payment?.amount) || 0,
    paid: data.payment?.paidAt,
    mi: Math.max(0, PAY_METHODS.indexOf(data.payment?.method)),
    ref: data.payment?.ref || '',
    notes: data.payment?.notes || '',
    rem: Number(data.summary?.remaining) || 0,
    total: Number(data.summary?.totalPaid) || 0,
    arr: Number(data.summary?.arrears) || 0,
    next: data.summary?.nextDueISO || '',
    nextAmt: Number(data.summary?.nextAmount) || 0,
    t: data.issuedAt || new Date().toISOString(),
  };
}

export function payloadToReceipt(payload) {
  if (!payload || typeof payload !== 'object' || !payload.n || !payload.per) {
    throw new Error('بيانات السند غير صالحة');
  }
  return {
    tenant: {
      name: String(payload.n),
      unit: String(payload.u || ''),
      rent: Number(payload.r) || 0,
    },
    property: {
      name: String(payload.p || 'العقار'),
      city: '',
    },
    payment: {
      id: 'shared',
      period: /^\d{4}-\d{2}$/.test(String(payload.per)) ? String(payload.per) : currentMonth(),
      amount: Number(payload.amt) || 0,
      paidAt: isValidISO(payload.paid) ? payload.paid : todayISO(),
      method: PAY_METHODS[Number(payload.mi)] || PAY_METHODS[0],
      ref: String(payload.ref || ''),
      notes: String(payload.notes || ''),
    },
    settings: {
      currency: CURRENCIES[payload.c] ? payload.c : 'SAR',
      managementName: String(payload.mg || 'الإدارة'),
      ownerName: String(payload.ow || ''),
    },
    receiptNo: String(payload.rn || '—'),
    summary: {
      remaining: Number(payload.rem) || 0,
      totalPaid: Number(payload.total) || 0,
      arrears: Number(payload.arr) || 0,
      nextDueISO: isValidISO(payload.next) ? payload.next : '',
      nextAmount: Number(payload.nextAmt) || 0,
    },
    issuedAt: payload.t || new Date().toISOString(),
  };
}

export function buildReceiptNotification(data, receiptUrl) {
  const currency = data.settings?.currency || 'SAR';
  const payment = data.payment || {};
  const tenant = data.tenant || {};
  const summary = data.summary || {};
  const unitLabel = formatUnitLabel(tenant.unit, data.property);
  const propertyLine = [data.property?.name || '—', unitLabel].filter(Boolean).join(' ');
  const lines = [
    'سند استلام دفعة إيجار',
    `رقم السند: ${data.receiptNo}`,
    `تاريخ السداد: ${dateLabel(payment.paidAt)}`,
    '',
    `المستأجر: ${tenant.name || '—'}`,
    `العقار: ${propertyLine}`,
    `عن شهر: ${monthLabel(payment.period)}`,
    `المبلغ المستلم: ${formatMoney(payment.amount, currency)}`,
    `طريقة السداد: ${payment.method || '—'}`,
  ];
  if (payment.ref) lines.push(`المرجع / الإيصال: ${payment.ref}`);
  lines.push(
    '',
    `المتبقي عن الشهر: ${formatMoney(summary.remaining || 0, currency)}`,
    `إجمالي المسدد: ${formatMoney(summary.totalPaid || 0, currency)}`,
    `المتأخرات الحالية: ${summary.arrears > 0 ? formatMoney(summary.arrears, currency) : 'لا توجد متأخرات'}`
  );
  if (summary.nextDueISO) {
    lines.push(`الاستحقاق القادم: ${dateLabel(summary.nextDueISO)} — ${formatMoney(summary.nextAmount || 0, currency)}`);
  }
  if (payment.notes) lines.push('', `ملاحظات: ${payment.notes}`);
  if (receiptUrl) lines.push('', 'سند الاستلام للطباعة أو الحفظ:', receiptUrl);
  lines.push('', 'نشكركم على سدادكم والتزامكم، ونسعد بخدمتكم دائماً.', `— ${data.settings?.managementName || 'الإدارة'}`);
  return lines.join('\n');
}

export function receiptLink(base, encoded) {
  const root = String(base || '').replace(/index\.html?$/i, '').replace(/#.*$/, '');
  const clean = root.endsWith('/') ? root : `${root}/`;
  return `${clean}#/r/${encoded}`;
}

/* ------------------------------ الروابط المشفرة ------------------------------ */

function bytesToB64url(bytes) {
  let binary = '';
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode.apply(null, bytes.subarray(i, i + chunk));
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
}

function b64urlToBytes(str) {
  let s = String(str || '').replace(/-/g, '+').replace(/_/g, '/');
  while (s.length % 4) s += '=';
  const binary = atob(s);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return bytes;
}

async function deflateRaw(text) {
  const stream = new Blob([text]).stream().pipeThrough(new CompressionStream('deflate-raw'));
  return new Uint8Array(await new Response(stream).arrayBuffer());
}

async function inflateRaw(bytes) {
  const stream = new Blob([bytes]).stream().pipeThrough(new DecompressionStream('deflate-raw'));
  return await new Response(stream).text();
}

export function buildTenantPayload(tenant, property, payments, settings, generatedAt = new Date().toISOString()) {
  const list = payments
    .filter((p) => p.tenantId === tenant.id)
    .slice()
    .sort((a, b) => (a.period === b.period ? (a.paidAt < b.paidAt ? -1 : 1) : a.period < b.period ? -1 : 1))
    .map((p) => [p.period, p.amount, p.paidAt, Math.max(0, PAY_METHODS.indexOf(p.method)), p.ref || '']);
  return {
    v: 1,
    i: tenant.publicId,
    n: tenant.name,
    p: property?.name || '',
    a: [property?.city, property?.district].filter(Boolean).join('، '),
    u: tenant.unit || '',
    r: Number(tenant.rent) || 0,
    d: Number(tenant.dueDay) || 1,
    c: settings.currency || 'SAR',
    g: clamp(Number(settings.graceDays) || 0, 0, 60),
    m: settings.managementName || 'الإدارة',
    s: tenant.startDate,
    e: tenant.endDate || '',
    t: generatedAt,
    pay: list,
  };
}

export function payloadToData(payload) {
  if (!payload || typeof payload !== 'object' || !payload.n) throw new Error('بيانات الرابط غير صالحة');
  const settings = {
    currency: CURRENCIES[payload.c] ? payload.c : 'SAR',
    graceDays: clamp(Number(payload.g) || 0, 0, 60),
    managementName: payload.m || 'الإدارة',
  };
  const tenant = {
    id: 'shared',
    publicId: payload.i || '',
    name: payload.n,
    propertyId: 'shared',
    unit: payload.u || '',
    rent: Number(payload.r) || 0,
    dueDay: clamp(Number(payload.d) || 1, 1, 28),
    startDate: payload.s,
    endDate: payload.e || '',
    status: 'active',
    phone: '',
    notes: '',
  };
  const property = { id: 'shared', name: payload.p || 'العقار', city: payload.a || '', district: '', address: '' };
  const payments = (Array.isArray(payload.pay) ? payload.pay : []).map((row, index) => ({
    id: `shared_${index}`,
    tenantId: 'shared',
    period: /^\d{4}-\d{2}$/.test(String(row[0])) ? row[0] : currentMonth(),
    amount: Number(row[1]) || 0,
    paidAt: isValidISO(row[2]) ? row[2] : todayISO(),
    method: PAY_METHODS[Number(row[3])] || PAY_METHODS[0],
    ref: String(row[4] || ''),
  }));
  return { tenant, property, payments, settings, generatedAt: payload.t || '', publicId: payload.i || '' };
}

export async function encodePayload(payload) {
  const json = JSON.stringify(payload);
  if (typeof CompressionStream !== 'undefined' && typeof Blob !== 'undefined' && typeof Response !== 'undefined') {
    try {
      const bytes = await deflateRaw(json);
      return `z${bytesToB64url(bytes)}`;
    } catch (err) {
      console.warn('ضغط الرابط غير متاح، سيتم استخدام صيغة أطول', err);
    }
  }
  return `j${bytesToB64url(new TextEncoder().encode(json))}`;
}

export async function decodePayload(encoded) {
  const value = String(encoded || '').trim();
  if (!value) throw new Error('الرابط لا يحتوي على بيانات');
  const kind = value[0];
  const body = value.slice(1);
  const bytes = b64urlToBytes(body);
  let json;
  if (kind === 'z') {
    if (typeof DecompressionStream === 'undefined') throw new Error('متصفحك لا يدعم فك ضغط هذا الرابط');
    json = await inflateRaw(bytes);
  } else if (kind === 'j') {
    json = new TextDecoder().decode(bytes);
  } else {
    try {
      json = await inflateRaw(b64urlToBytes(value));
    } catch {
      json = new TextDecoder().decode(b64urlToBytes(value));
    }
  }
  return JSON.parse(json);
}

export function tenantLink(base, id, encoded) {
  const root = String(base || '').replace(/index\.html?$/i, '').replace(/#.*$/, '');
  const clean = root.endsWith('/') ? root : `${root}/`;
  return `${clean}#/t/${id}/${encoded}`;
}

/* ------------------------------ بيانات تجريبية ------------------------------ */

function mulberry32(seed) {
  let a = seed >>> 0;
  return function random() {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function createDemoDb(today = todayISO()) {
  const rand = mulberry32(20261201);
  const now = monthOf(today);
  const db = createEmptyDb();
  db.isDemo = true;
  db.settings = { ...db.settings, ownerName: 'عبدالرحمن السالم', managementName: 'إدارة عقار' };

  const properties = [
    { id: 'pr_nakheel', name: 'عمارة النخيل', type: 'عمارة سكنية', city: 'الرياض', district: 'حي الملقا', address: 'شارع أنس بن مالك', units: 8, notes: 'عمارة سكنية جديدة — قريبة من الخدمات.' },
    { id: 'pr_yasmin', name: 'فيلا الياسمين', type: 'فيلا', city: 'جدة', district: 'حي الياسمين', address: 'شارع الياسمين', units: 2, notes: 'فيلا وملحق مستقل.' },
    { id: 'pr_waha', name: 'مجمع الواحة التجاري', type: 'مجمع تجاري', city: 'الدمام', district: 'حي الفيصلية', address: 'طريق الملك فهد', units: 5, notes: 'محلات ومكاتب تجارية.' },
  ].map((p) => ({ ...p, createdAt: new Date().toISOString() }));
  db.properties = properties;

  const profiles = [
    { id: 'tn_ahmad', name: 'أحمد عبدالله الشمري', phone: '0551234567', propertyId: 'pr_nakheel', unit: 'شقة 101', rent: 3200, dueDay: 1, startOffset: 14, deposit: 3200, late: [], prepay: true },
    { id: 'tn_sara', name: 'سارة محمد العتيبي', phone: '0552345678', propertyId: 'pr_nakheel', unit: 'شقة 102', rent: 2800, dueDay: 5, startOffset: 12, deposit: 2800, late: ['current-1', 'current-2'], prepay: false },
    { id: 'tn_khaled', name: 'خالد سعد القحطاني', phone: '0553456789', propertyId: 'pr_nakheel', unit: 'شقة 201', rent: 3500, dueDay: 10, startOffset: 9, deposit: 3500, late: [], prepay: true },
    { id: 'tn_noura', name: 'نورة فهد الدوسري', phone: '0554567890', propertyId: 'pr_yasmin', unit: 'الفيلا', rent: 6500, dueDay: 1, startOffset: 11, deposit: 6500, late: [], prepay: true },
    { id: 'tn_aziz', name: 'عبدالعزيز ناصر الحربي', phone: '0555678901', propertyId: 'pr_yasmin', unit: 'ملحق', rent: 2400, dueDay: 15, startOffset: 7, deposit: 2400, late: [], prepay: true },
    { id: 'tn_ufuq', name: 'شركة أفق التجارية', phone: '0556789012', propertyId: 'pr_waha', unit: 'محل 1', rent: 9000, dueDay: 5, startOffset: 10, deposit: 9000, late: [], partial: { 'current-1': 4000 }, prepay: true },
    { id: 'tn_majed', name: 'ماجد عمر الزهراني', phone: '0557890123', propertyId: 'pr_waha', unit: 'مكتب 3', rent: 4500, dueDay: 28, startOffset: 6, deposit: 4500, late: [], prepay: true },
  ];

  const todayDay = parseISO(today).getDate();
  db.tenants = profiles.map((p) => {
    const startMonth = addMonths(now, -p.startOffset);
    const startDate = `${startMonth}-${pad2(Math.min(p.dueDay, 5))}`;
    return {
      id: p.id,
      propertyId: p.propertyId,
      name: p.name,
      phone: p.phone,
      unit: p.unit,
      rent: p.rent,
      dueDay: p.dueDay,
      startDate,
      endDate: '',
      deposit: p.deposit,
      status: 'active',
      notes: '',
      publicId: `${p.id.slice(3, 6)}-${Math.floor(rand() * 9000 + 1000)}`,
      createdAt: new Date().toISOString(),
    };
  });

  const months = monthList(addMonths(now, -14), now);
  for (const profile of profiles) {
    const tenant = db.tenants.find((t) => t.id === profile.id);
    for (const month of months) {
      if (month < monthOf(tenant.startDate)) continue;
      const offsetFromNow = monthDiff(month, now);
      const isCurrent = month === now;
      if (isCurrent && todayDay < tenant.dueDay && !profile.prepay) continue;
      const missKey = isCurrent ? 'current' : `current-${offsetFromNow}`;
      if (profile.late.includes(missKey)) continue;
      const partialKey = profile.partial && profile.partial[missKey];
      const amount = partialKey ? partialKey : tenant.rent;
      const due = dueDateFor(month, tenant.dueDay);
      const jitter = Math.floor(rand() * 5) - 3;
      let paidAt = addDaysISO(due, jitter);
      if (paidAt < `${month}-01`) paidAt = `${month}-01`;
      if (paidAt > today) paidAt = today;
      db.payments.push({
        id: uid('pm'),
        tenantId: tenant.id,
        period: month,
        amount,
        paidAt,
        method: DEFAULT_PAY_METHOD,
        ref: `RV-${month.replace('-', '')}-${Math.floor(rand() * 900 + 100)}`,
        notes: partialKey ? 'دفعة جزئية — بانتظار استكمال المبلغ' : '',
        createdAt: new Date().toISOString(),
      });
    }
  }
  return normalizeDb(db);
}

/* ------------------------------ تصدير CSV ------------------------------ */

export function paymentsCsv(db) {
  const tenants = new Map(db.tenants.map((t) => [t.id, t]));
  const properties = new Map(db.properties.map((p) => [p.id, p]));
  const rows = [['الشهر', 'المستأجر', 'العقار', 'الوحدة', 'المبلغ', 'تاريخ السداد', 'طريقة السداد', 'المرجع', 'ملاحظات']];
  for (const p of db.payments.slice().sort((a, b) => (a.paidAt < b.paidAt ? 1 : -1))) {
    const t = tenants.get(p.tenantId);
    const pr = properties.get(t?.propertyId);
    rows.push([
      monthLabel(p.period),
      t?.name || '',
      pr?.name || '',
      t?.unit || '',
      p.amount,
      p.paidAt,
      p.method,
      p.ref || '',
      p.notes || '',
    ]);
  }
  const escape = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`;
  return `\ufeff${rows.map((row) => row.map(escape).join(',')).join('\r\n')}`;
}
