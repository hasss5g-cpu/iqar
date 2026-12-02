/* اختبارات منطق العمل والرسم — تُشغّل بـ node tests/core.test.mjs */
import assert from 'node:assert/strict';
import {
  buildTenantPayload, collectionSummary, computeTenant, createDemoDb, createEmptyDb, decodePayload,
  dueDateFor, encodePayload, fillTemplate, formatMoney, formatUnitLabel, lateTenants, monthLabel, monthOf, monthsPhrase, normalizeDb,
  normalizePhone, paymentsCsv, propertyStats, tenantLink, upcomingDues, buildReminder, waLink,
  buildReceiptNotification, buildReceiptPayload, payloadToReceipt, receiptLink, receiptNumber,
} from '../assets/core.js';
import { shortReceiptLink } from '../assets/cloud.js';

const TODAY = '2026-12-01';
const db = createDemoDb(TODAY);
const settings = db.settings;

console.log('— البيانات التجريبية —');
assert.equal(db.properties.length, 3);
assert.equal(db.tenants.length, 7);
assert.ok(db.payments.length > 60, 'يجب أن تحتوي البيانات التجريبية على دفعات كافية');
assert.ok(db.payments.every((p) => p.method === 'تحويل بنكي'), 'كل الدفعات تحويل بنكي');
assert.ok(db.tenants.every((t) => t.dueDay === 1), 'الإيجار يستحق يوم 1 لكل المستأجرين');
assert.equal(new Set(db.tenants.map((t) => t.publicId)).size, db.tenants.length, 'معرّفات الروابط فريدة');

console.log('— التحصيل الشهري —');
const dec = collectionSummary(db, '2026-12', TODAY);
assert.equal(dec.expected, 31900);
assert.equal(dec.collected, 29100);
assert.equal(dec.unpaidCount, 1);
assert.equal(dec.rate.toFixed(4), '0.9122');

console.log('— المتأخرات —');
const late = lateTenants(db, settings, TODAY);
assert.equal(late.length, 2);
assert.equal(late[0].tenant.name, 'سارة محمد العتيبي');
assert.equal(late[0].fin.arrears, 5600);
assert.equal(late[0].fin.arrearsMonths, 2);
assert.equal(late[1].fin.arrears, 5000);

const sara = db.tenants.find((t) => t.name.includes('سارة'));
const saraFin = computeTenant(sara, db.payments, settings, TODAY);
assert.equal(saraFin.status, 'late');
assert.equal(saraFin.overdueRows.length, 2);
assert.ok(saraFin.onTimeRate < 1);
assert.equal(computeTenant(sara, db.payments, settings, TODAY).nextDue.amount > 0, true);

console.log('— حالة المستأجر المنتظم —');
const ahmad = db.tenants.find((t) => t.name.includes('أحمد'));
const ahmadFin = computeTenant(ahmad, db.payments, settings, TODAY);
assert.equal(ahmadFin.arrears, 0);
assert.equal(ahmadFin.status, 'ok');
assert.equal(ahmadFin.onTimeRate, 1);

console.log('— تحويل الأرقام —');
assert.equal(normalizePhone('0551234567', '966'), '966551234567');
assert.equal(normalizePhone('+966 55 123 4567', '966'), '966551234567');
assert.equal(normalizePhone('00966551234567', '966'), '966551234567');
assert.equal(normalizePhone('551234567', '966'), '966551234567');
assert.equal(normalizePhone('', '966'), '');

console.log('— رسالة التذكير —');
const reminder = buildReminder(late[0], settings, TODAY);
assert.ok(reminder.text.includes('سارة محمد العتيبي'));
assert.ok(reminder.text.includes('5,600'));
assert.ok(reminder.text.includes('تفاصيل الأشهر غير المسددة'));
assert.ok(reminder.text.includes('• أكتوبر 2026'));
assert.ok(reminder.text.includes('• نوفمبر 2026'));
assert.ok(reminder.text.includes('خلال 3 أيام'));
assert.ok(reminder.text.includes('الإجراءات النظامية'));
assert.ok(reminder.text.includes('إدارة عقار — عمارة النخيل'));
const healthyReminder = buildReminder({ tenant: ahmad, property: db.properties[0], fin: ahmadFin }, settings, TODAY);
assert.ok(!healthyReminder.text.includes('الإجراءات النظامية'));
assert.ok(reminder.link.includes('wa.me'));
assert.ok(reminder.link.startsWith('https://wa.me/966552345678?text='));
assert.equal(fillTemplate('مرحباً {name}', { name: 'علي' }), 'مرحباً علي');
assert.equal(fillTemplate('قيمة {missing}', {}), 'قيمة {missing}');

console.log('— صياغة الأشهر —');
assert.equal(monthsPhrase([{ month: '2026-11' }]), 'نوفمبر 2026');
assert.equal(monthsPhrase([{ month: '2026-10' }, { month: '2026-11' }]), 'أكتوبر 2026 ونوفمبر 2026');
assert.equal(monthsPhrase([{ month: '2026-09' }, { month: '2026-10' }, { month: '2026-11' }]), 'سبتمبر 2026 وأكتوبر 2026 و1 شهر آخر');
assert.ok(monthsPhrase([{ month: '2026-08' }, { month: '2026-09' }, { month: '2026-10' }]).includes('شهر آخر'));

console.log('— التنقل بين الأشهر —');
assert.equal(monthOf('2026-12-15'), '2026-12');
assert.equal(monthLabel('2026-01'), 'يناير 2026');
assert.equal(monthLabel('2026-12'), 'ديسمبر 2026');

console.log('— الروابط المشفرة —');
const payload = buildTenantPayload(sara, db.properties.find((p) => p.id === sara.propertyId), db.payments, settings);
const encoded = await encodePayload(payload);
assert.ok(encoded.length < 4000, 'طول الرابط معقول');
assert.ok(/^[zj][A-Za-z0-9_-]+$/.test(encoded), 'ترميز آمن للروابط');
const decoded = await decodePayload(encoded);
assert.equal(decoded.n, sara.name);
assert.equal(decoded.i, sara.publicId);
assert.equal(decoded.pay.length, db.payments.filter((p) => p.tenantId === sara.id).length);
assert.ok(tenantLink('https://user.github.io/iqar/', sara.publicId, encoded).startsWith(`https://user.github.io/iqar/#/t/${sara.publicId}/z`));

console.log('— إعدادات البيانات —');
const empty = createEmptyDb();
assert.equal(empty.tenants.length, 0);
const normalized = normalizeDb({
  settings: { currency: 'XXX', pin: '12', graceDays: 500 },
  properties: [{ id: 'p1', name: 'عمارة' }],
  tenants: [{ id: 't1', name: 'مستأجر', propertyId: 'p1', rent: '3000', dueDay: '40', startDate: '2026-01-01' }],
  payments: [{ id: 'x', tenantId: 't1', period: '2026-01', amount: '3000', paidAt: '2026-01-02' }],
});
assert.equal(normalized.settings.currency, 'SAR');
assert.equal(normalized.settings.pin, '545454');
assert.equal(normalized.settings.graceDays, 60);
assert.equal(normalized.settings.legalDays, 3);
assert.ok(normalized.settings.waTemplate.includes('{details}'));
assert.equal(normalized.payments[0].method, 'تحويل بنكي');
assert.equal(normalized.tenants[0].dueDay, 1);
assert.equal(dueDateFor('2026-12', 1), '2026-12-01');
assert.equal(normalized.tenants[0].publicId.length >= 6, true);
assert.equal(normalized.payments.length, 1);

console.log('— إحصاءات العقارات —');
const stats = propertyStats(db, settings, TODAY);
assert.equal(stats.length, 3);
assert.ok(stats.reduce((sum, s) => sum + s.rent, 0) > 0);
assert.ok(upcomingDues(db, settings, 30, TODAY).length > 0);

console.log('— CSV —');
const csv = paymentsCsv(db);
assert.ok(csv.startsWith('\ufeff'));
assert.ok(csv.includes('"الشهر","المستأجر"'));
assert.equal(csv.split('\r\n').length, db.payments.length + 1);

console.log('— إشعار استلام الدفعة —');
const saraPayment = db.payments.filter((p) => p.tenantId === sara.id).sort((a, b) => (a.paidAt < b.paidAt ? 1 : -1))[0];
assert.match(receiptNumber(saraPayment), /^RC-2026\d{2}-[A-Z0-9]{4}$/);
const receiptData = {
  tenant: { name: sara.name, unit: sara.unit, rent: sara.rent },
  property: { name: 'عمارة النخيل', city: 'الرياض' },
  payment: { id: saraPayment.id, period: saraPayment.period, amount: saraPayment.amount, paidAt: saraPayment.paidAt, method: saraPayment.method, ref: saraPayment.ref, notes: '' },
  settings: { currency: 'SAR', managementName: 'إدارة عقار', ownerName: 'عبدالرحمن السالم' },
  receiptNo: receiptNumber(saraPayment),
  summary: { remaining: 0, totalPaid: saraFin.totalPaid, arrears: saraFin.arrears, nextDueISO: saraFin.nextDue.dueISO, nextAmount: saraFin.nextDue.amount },
  issuedAt: new Date().toISOString(),
};
const receiptPayload = buildReceiptPayload(receiptData);
const receiptRound = payloadToReceipt(await decodePayload(await encodePayload(receiptPayload)));
assert.equal(receiptRound.tenant.name, sara.name);
assert.equal(receiptRound.receiptNo, receiptData.receiptNo);
assert.equal(receiptRound.payment.amount, saraPayment.amount);
assert.equal(receiptRound.summary.totalPaid, saraFin.totalPaid);
assert.ok(receiptLink('https://user.github.io/iqar/', 'zPAYLOAD').endsWith('#/r/zPAYLOAD'));
assert.equal(shortReceiptLink('https://user.github.io/iqar/', 'AbC123xYz9'), 'https://user.github.io/iqar/#/r/AbC123xYz9');
const receiptText = buildReceiptNotification(receiptData, 'https://user.github.io/iqar/#/r/zPAYLOAD');
assert.ok(receiptText.includes('سند استلام دفعة إيجار'));
assert.ok(receiptText.includes(sara.name));
assert.ok(receiptText.includes('العقار: عمارة النخيل شقة 102'));
assert.ok(!receiptText.includes('— شقة 102'));
assert.ok(receiptText.includes('2,800'));
assert.ok(receiptText.includes('#/r/zPAYLOAD'));
assert.ok(receiptText.includes('إدارة عقار'));
assert.ok(receiptText.includes('نشكركم على سدادكم'));

console.log('— تنسيق —');
assert.equal(formatMoney(5600, 'SAR'), '5,600\u00a0ر.س');
assert.equal(formatUnitLabel('2', { type: 'عمارة سكنية' }), 'شقة 2');
assert.equal(formatUnitLabel('شقة 102', { type: 'عمارة سكنية' }), 'شقة 102');
assert.equal(formatUnitLabel('4', { type: 'محل تجاري' }), 'محل 4');
assert.equal(formatUnitLabel('', { type: 'عمارة سكنية' }), '');
assert.equal(waLink('', 'x'), '');

/* ------------------------- اختبار رسم الواجهات ------------------------- */
globalThis.location = { origin: 'https://hasss5g-cpu.github.io', pathname: '/iqar/', hash: '#/admin' };
globalThis.window = { location: globalThis.location, addEventListener() {}, scrollTo() {}, print() {}, open() { return null; } };
globalThis.document = {
  addEventListener() {},
  getElementById() { return null; },
  querySelector() { return null; },
  querySelectorAll() { return []; },
  createElement() { return { style: {}, setAttribute() {}, appendChild() {}, remove() {}, addEventListener() {} }; },
  body: { classList: { add() {}, remove() {}, toggle() {} } },
};

const { renderAdmin } = await import('../assets/admin.js');
const ctx = {
  db,
  ui: { month: '2026-12', search: '', propertyFilter: '', statusFilter: '' },
  save() {}, refresh() {}, navigate() {}, lock() {}, replaceDb() {},
};

console.log('— رسم صفحات الإدارة —');
for (const page of ['dashboard', 'properties', 'tenants', 'payments', 'links', 'settings']) {
  const html = renderAdmin(db, { page }, ctx);
  assert.ok(html.includes('admin-shell'), `صفحة ${page}`);
  assert.ok(html.includes('sidebar'), `قائمة ${page}`);
  assert.ok(!html.includes('undefined'), `لا قيم مفقودة في ${page}`);
  assert.ok(!html.includes('NaN'), `لا أرقام خاطئة في ${page}`);
}
const profile = renderAdmin(db, { page: 'tenant', id: sara.id }, ctx);
assert.ok(profile.includes('سارة محمد العتيبي'));
assert.ok(profile.includes('أشهر متأخرة'));
assert.ok(!profile.includes('undefined'));

const emptyCtx = { ...ctx, db: createEmptyDb() };
const onboarding = renderAdmin(emptyCtx.db, { page: 'dashboard' }, emptyCtx);
assert.ok(onboarding.includes('مرحباً بك في عقار'));

console.log('— رسم كشف المستأجر —');
const { renderTenantView } = await import('../assets/tenant.js');
const view = await renderTenantView({ id: sara.publicId, payload: encoded }, db);
assert.ok(view.html.includes('سارة محمد العتيبي'));
assert.ok(view.html.includes('سجل الدفعات'));
assert.ok(view.html.includes('5,600'));
assert.ok(!view.html.includes('admin-shell'), 'لا تظهر لوحة الإدارة في الرابط العام');
assert.ok(!view.html.includes('undefined'));
assert.equal(view.bind instanceof Function, true);

const missing = await renderTenantView({ id: 'nope', payload: '' }, db);
assert.ok(missing.html.includes('هذا الرابط غير مكتمل'));

console.log('— رسم السند العام —');
const { renderPublicReceipt } = await import('../assets/receipt.js');
const receiptView = await renderPublicReceipt({ payload: await encodePayload(receiptPayload) });
assert.ok(receiptView.html.includes('سند استلام دفعة إيجار'));
assert.ok(receiptView.html.includes(sara.name));
assert.ok(receiptView.html.includes('تم الاستلام'));
assert.ok(receiptView.html.includes('إجمالي المسدد'));
assert.ok(!receiptView.html.includes('admin-shell'));
assert.ok(!receiptView.html.includes('undefined'));

console.log('\n✓ جميع الاختبارات نجحت');
