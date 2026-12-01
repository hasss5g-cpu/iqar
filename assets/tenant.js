/* =====================================================================
   عقار — كشف حساب المستأجر (رابط عام بدون رقم سري)
   ===================================================================== */

import {
  addMonths, APP_NAME, computeTenant, currentMonth, dateLabel, dateTimeLabel, decodePayload,
  escapeHTML as e, formatMoney, formatNumber, formatPercent, isCompactViewport, monthLabel, monthLabelShort,
  payloadToData, regularity, tenantRows, todayISO,
} from './core.js';
import { avatar, badge, brandLockup, brandMark, icon, printHTML } from './ui.js';
import { barChart, gauge, miniLegend } from './charts.js';

export async function renderTenantView(route, db) {
  let data = null;
  let error = '';

  if (route.payload) {
    try {
      const decoded = await decodePayload(route.payload);
      data = payloadToData(decoded);
    } catch (err) {
      console.warn('تعذر فك الرابط', err);
      error = 'تعذر قراءة بيانات هذا الرابط. تأكد من نسخ الرابط كاملاً، أو اطلب رابطاً محدثاً من الإدارة.';
    }
  }

  if (!data) {
    const tenant = db.tenants.find((t) => t.publicId === route.id);
    if (tenant) {
      const property = db.properties.find((p) => p.id === tenant.propertyId) || null;
      data = {
        tenant,
        property,
        payments: db.payments.filter((p) => p.tenantId === tenant.id),
        settings: db.settings,
        generatedAt: new Date().toISOString(),
        publicId: tenant.publicId,
      };
    }
  }

  if (!data) return { html: missingView(error), bind: null };

  const { tenant, property, payments, settings, generatedAt } = data;
  const fin = computeTenant(tenant, payments, settings);
  const verdict = regularity(fin);
  const tone = fin.status === 'late' ? 'late' : fin.status === 'due' ? 'due' : 'ok';
  const currency = settings.currency;

  const heroTitle = fin.status === 'late' ? 'متأخر عن السداد' : fin.status === 'due' ? 'دفعة على وشك الاستحقاق' : tenant.status === 'ended' ? 'عقد منتهي' : 'منتظم في السداد';
  const heroIcon = fin.status === 'late' ? 'alert' : fin.status === 'due' ? 'clock' : 'check';
  const heroText = fin.status === 'late'
    ? `يوجد مبلغ مستحق غير مسدد بقيمة ${formatMoney(fin.arrears, currency)} عن ${fin.arrearsMonths} ${fin.arrearsMonths === 1 ? 'شهر' : 'أشهر'}. يرجى التكرم بالسداد في أقرب وقت.`
    : fin.status === 'due'
      ? `دفعتك القادمة مستحقة بتاريخ ${dateLabel(fin.nextDue.dueISO)}. نرجو السداد قبل انتهاء المهلة لتجنب التأخر.`
      : `جميع الدفعات المستحقة مسددة. شكراً لالتزامك — ${verdict.detail}`;

  const amountLabel = fin.status === 'late' ? 'المبلغ المستحق الآن' : 'الدفعة القادمة';
  const amountValue = fin.status === 'late' ? fin.arrears : fin.nextDue.amount;
  const amountHint = fin.status === 'late'
    ? `${fin.arrearsMonths} ${fin.arrearsMonths === 1 ? 'شهر متأخر' : 'أشهر متأخرة'}`
    : dateLabel(fin.nextDue.dueISO);

  const facts = `<div class="public-facts">
    <div class="fact"><span>${icon('wallet')} الإيجار الشهري</span><b>${formatMoney(tenant.rent, currency)}</b><small>يستحق يوم ${tenant.dueDay} من الشهر</small></div>
    <div class="fact"><span>${icon('receipt')} إجمالي المدفوع</span><b>${formatMoney(fin.totalPaid, currency)}</b><small>${fin.paymentsCount} دفعة مسجلة</small></div>
    <div class="fact"><span>${icon('chart')} نسبة الانتظام</span><b>${fin.onTimeRate == null ? '—' : formatPercent(fin.onTimeRate)}</b><small>${fin.paidDueCount} من ${fin.dueCount} دفعة مستحقة</small></div>
    <div class="fact"><span>${icon('calendar')} بداية العقد</span><b>${tenant.startDate ? dateLabel(tenant.startDate) : '—'}</b><small>${e(property?.name || 'العقار')}</small></div>
  </div>`;

  const series = buildSeries(tenant, payments, settings, isCompactViewport() ? 6 : 12);
  const seriesMonths = series.length;
  const gaugeCard = `<section class="card">
    <div class="card-head"><div><h3>انتظام السداد</h3><p>مقارنة الدفعات المستحقة بالمسددة</p></div>${badge(verdict.label, verdict.tone === 'danger' ? 'danger' : verdict.tone === 'warning' ? 'warning' : verdict.tone === 'neutral' ? 'neutral' : 'success')}</div>
    <div class="card-body">
      ${gauge({
        ratio: fin.onTimeRate || 0,
        caption: fin.dueCount ? 'نسبة الانتظام' : 'لا دفعات مستحقة',
        valueText: fin.dueCount ? formatPercent(fin.onTimeRate) : '—',
        sub: `${fin.paidDueCount} من ${fin.dueCount}`,
        tone: verdict.tone === 'danger' ? 'danger' : verdict.tone === 'warning' ? 'warning' : 'success',
        size: 186,
      })}
      ${miniLegend([
        { color: 'var(--green-600)', label: 'أشهر مسددة', value: fin.rows.filter((r) => r.status === 'paid').length },
        { color: 'var(--gold)', label: 'جزئية', value: fin.rows.filter((r) => r.status === 'partial').length },
        { color: '#d7cbb6', label: 'غير مسددة', value: fin.rows.filter((r) => r.status === 'unpaid').length },
      ])}
      <p class="small muted" style="text-align:center;margin-top:8px;line-height:1.8">${e(verdict.detail)}</p>
    </div>
  </section>`;

  const chartCard = `<section class="card">
    <div class="card-head"><div><h3>حركة الدفعات</h3><p>آخر ${seriesMonths} ${seriesMonths === 6 ? 'أشهر' : 'شهراً'} — المدفوع مقابل المطلوب</p></div><span class="badge badge-neutral">${e(monthLabel(currentMonth()))}</span></div>
    <div class="card-body">${barChart(series, { currency, compact: seriesMonths === 6 })}</div>
  </section>`;

  const arrearsCard = fin.overdueRows.length ? `<section class="card public-card" style="border-color:#eccdc3">
    <div class="card-head"><div><h3 class="text-danger">تفاصيل المبالغ المتأخرة</h3><p>الأشهر التي لم تُسدد بالكامل</p></div><span class="badge badge-danger">${formatMoney(fin.arrears, currency)}</span></div>
    <div class="table-wrap"><table class="table">
      <thead><tr><th>الشهر</th><th class="num">المطلوب</th><th class="num">المدفوع</th><th class="num">المتبقي</th><th>تاريخ الاستحقاق</th></tr></thead>
      <tbody>${fin.overdueRows.map((r) => `<tr>
        <td class="row-strong">${monthLabel(r.month)}</td>
        <td class="num">${formatNumber(r.expected)}</td>
        <td class="num">${formatNumber(r.paid)}</td>
        <td class="num"><b class="text-danger">${formatNumber(r.remaining)}</b></td>
        <td>${dateLabel(r.dueISO)}</td>
      </tr>`).join('')}</tbody>
    </table></div>
  </section>` : '';

  const sortedPayments = payments.slice().sort((a, b) => (a.period === b.period ? (a.paidAt < b.paidAt ? 1 : -1) : a.period < b.period ? 1 : -1));
  const paymentsTable = `<section class="card">
    <div class="card-head"><div><h3>سجل الدفعات (${sortedPayments.length})</h3><p>كل الدفعات المسجلة لدى الإدارة</p></div>
      <button class="btn btn-sm btn-ghost no-print" type="button" data-public-print>${icon('printer')} طباعة الكشف</button></div>
    <div class="table-wrap"><table class="table">
      <thead><tr><th>عن شهر</th><th class="num">المبلغ</th><th>تاريخ السداد</th><th class="hide-sm">طريقة السداد</th><th class="hide-sm">رقم الإيصال</th></tr></thead>
      <tbody>${sortedPayments.length ? sortedPayments.map((p) => `<tr>
        <td class="row-strong">${monthLabel(p.period)}</td>
        <td class="num">${formatMoney(p.amount, currency)}</td>
        <td>${dateLabel(p.paidAt)}</td>
        <td class="hide-sm">${e(p.method)}</td>
        <td class="hide-sm"><span class="hash">${e(p.ref || '—')}</span></td>
      </tr>`).join('') : `<tr><td colspan="5" class="table-empty">لم يتم تسجيل أي دفعة بعد. ستظهر الدفعات هنا مباشرة بعد تسجيلها من الإدارة.</td></tr>`}</tbody>
    </table></div>
    <div class="link-note">${icon('alert')}<span>الرابط يعكس البيانات حتى ${generatedAt ? dateLabel(generatedAt.slice(0, 10)) : dateLabel(todayISO())}. إذا سجلت الإدارة دفعات جديدة، اطلب منها رابطاً محدثاً.</span></div>
  </section>`;

  const html = `<div class="public-page">
    <header class="public-top">
      ${brandLockup('كشف حساب المستأجر')}
      <span class="badge badge-success">${icon('shield')} رابط خاص بك</span>
    </header>
    <main class="public-main">
      <section class="public-hero is-${tone}">
        <div class="public-hero-top">
          <div class="public-hero-id">
            ${avatar(tenant.name, 'avatar-lg')}
            <div>
              <h1>${e(tenant.name)}</h1>
              <p>${e(property?.name || 'العقار')} · ${e(tenant.unit || 'بدون وحدة')}${property?.city ? ` · ${e(property.city)}` : ''}</p>
            </div>
          </div>
          <span class="badge badge-gold">${tenant.status === 'ended' ? 'عقد منتهي' : 'مستأجر حالي'}</span>
        </div>
        <div class="public-hero-verdict">
          <div>
            <div class="verdict-kicker">حالة السداد</div>
            <div class="verdict-title">${icon(heroIcon)} ${heroTitle}</div>
            <p class="verdict-text">${e(heroText)}</p>
          </div>
          <div class="verdict-amount">
            <span>${amountLabel}</span>
            <b>${formatMoney(amountValue, currency)}</b>
            <small>${amountHint}</small>
          </div>
        </div>
      </section>
      ${facts}
      ${arrearsCard}
      <div class="dash-grid">${chartCard}${gaugeCard}</div>
      ${paymentsTable}
      <footer class="public-foot">
        <p>كشف حساب صادر من <strong>${e(settings.managementName || 'إدارة عقار')}</strong> — ${APP_NAME}</p>
        <p>هذا الرابط مخصص لصاحب الحساب فقط. للاستفسار أو تصحيح أي بيانات، تواصل مع الإدارة.</p>
      </footer>
    </main>
  </div>`;

  return {
    html,
    bind(root) {
      const btn = root.querySelector('[data-public-print]');
      if (btn) btn.addEventListener('click', () => printHTML(statementPrintHTML({ tenant, property, payments, settings, fin, generatedAt })));
    },
    data,
  };
}

function buildSeries(tenant, payments, settings, count) {
  const now = currentMonth();
  const rows = new Map(tenantRows(tenant, payments, settings).map((r) => [r.month, r]));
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

function statementPrintHTML({ tenant, property, payments, settings, fin, generatedAt }) {
  const sorted = payments.slice().sort((a, b) => (a.period < b.period ? 1 : -1));
  return `<div class="receipt-sheet">
    <div class="receipt-head">
      <div style="display:flex;align-items:center;gap:12px">${brandMark(44)}<div><div style="font-weight:700;font-size:18px">${e(settings.managementName || 'عقار')}</div><div class="receipt-sub">كشف حساب مستأجر</div></div></div>
      <div style="text-align:left"><div class="receipt-title">كشف حساب</div><div class="receipt-sub">تاريخ الإصدار: ${dateLabel(todayISO())}</div></div>
    </div>
    <div class="receipt-grid">
      <div class="receipt-row"><span>المستأجر</span><b>${e(tenant.name)}</b></div>
      <div class="receipt-row"><span>العقار</span><b>${e(property?.name || '—')}</b></div>
      <div class="receipt-row"><span>الوحدة</span><b>${e(tenant.unit || '—')}</b></div>
      <div class="receipt-row"><span>الإيجار الشهري</span><b>${formatMoney(tenant.rent, settings.currency)}</b></div>
      <div class="receipt-row"><span>الحالة</span><b>${fin.arrears > 0 ? `متأخر — ${formatMoney(fin.arrears, settings.currency)}` : 'منتظم'}</b></div>
      <div class="receipt-row"><span>نسبة الانتظام</span><b>${fin.onTimeRate == null ? '—' : formatPercent(fin.onTimeRate)}</b></div>
    </div>
    <h3 style="margin:22px 0 10px;font-size:15px">سجل الدفعات</h3>
    <table class="print-table">
      <thead><tr><th>عن شهر</th><th>المبلغ</th><th>تاريخ السداد</th><th>الطريقة</th><th>المرجع</th></tr></thead>
      <tbody>${sorted.length ? sorted.map((p) => `<tr><td>${monthLabel(p.period)}</td><td>${formatMoney(p.amount, settings.currency)}</td><td>${dateLabel(p.paidAt)}</td><td>${e(p.method)}</td><td>${e(p.ref || '—')}</td></tr>`).join('') : '<tr><td colspan="5">لا توجد دفعات مسجلة</td></tr>'}</tbody>
    </table>
    <p class="receipt-note">إجمالي المدفوع: ${formatMoney(fin.totalPaid, settings.currency)} — عدد الدفعات: ${fin.paymentsCount}.${generatedAt ? ` آخر تحديث للبيانات: ${dateTimeLabel(generatedAt)}.` : ''}</p>
    <div class="receipt-sign"><div>توقيع الإدارة</div><div>توقيع المستأجر</div></div>
  </div>`;
}

function missingView(message) {
  return `<div class="public-page">
    <header class="public-top">${brandLockup('كشف حساب المستأجر')}</header>
    <main class="public-main">
      <div class="card" style="margin-top:40px">
        <div class="empty">
          <div class="empty-icon">${icon('link')}</div>
          <h3>هذا الرابط غير مكتمل</h3>
          <p>${e(message || 'يبدو أن الرابط اختُصر أو لم يُنسخ كاملاً. اطلب من الإدارة إرسال الرابط الصحيح.')}</p>
          <p class="small muted">إن كنت تستعرض الموقع من جهاز الإدارة، افتح الرابط من صفحة «روابط المستأجرين».</p>
        </div>
      </div>
      <footer class="public-foot"><p>${APP_NAME} — إدارة العقارات وتحصيل الإيجارات</p></footer>
    </main>
  </div>`;
}
