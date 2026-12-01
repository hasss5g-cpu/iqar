/* =====================================================================
   عقار — سند استلام الدفعة (مشترك بين الإدارة والرابط العام)
   ===================================================================== */

import {
  dateLabel, decodePayload, escapeHTML as e, formatMoney, formatUnitLabel, monthLabel, payloadToReceipt,
} from './core.js';
import { fetchShortReceipt } from './cloud.js';
import { badge, brandLockup, brandMark, icon, printHTML } from './ui.js';

const SHORT_RECEIPT_ID = /^[A-Za-z0-9]{6,32}$/;

async function loadReceiptData(payload) {
  const value = String(payload || '').trim();
  if (!value) throw new Error('رابط السند لا يحتوي على بيانات');
  if (SHORT_RECEIPT_ID.test(value)) {
    const cacheKey = `iqar.receipt.${value}`;
    try {
      const result = await fetchShortReceipt(value);
      try {
        localStorage.setItem(cacheKey, JSON.stringify(result.data));
      } catch { /* ignore cache */ }
      return payloadToReceipt(result.data);
    } catch (err) {
      try {
        const cached = localStorage.getItem(cacheKey);
        if (cached) return payloadToReceipt(JSON.parse(cached));
      } catch { /* ignore cache */ }
      throw err;
    }
  }
  return payloadToReceipt(await decodePayload(value));
}

export function renderReceiptSheet(data) {
  const { tenant, property, payment, settings, receiptNo, summary } = data;
  const currency = settings.currency;
  const nextDue = summary.nextDueISO
    ? `${dateLabel(summary.nextDueISO)} — ${formatMoney(summary.nextAmount || 0, currency)}`
    : '—';
  const issued = data.issuedAt ? dateLabel(String(data.issuedAt).slice(0, 10)) : dateLabel(payment.paidAt);

  return `<div class="receipt-sheet">
    <div class="receipt-head">
      <div style="display:flex;align-items:center;gap:12px">
        ${brandMark(44)}
        <div>
          <div class="receipt-brand">${e(settings.managementName || 'عقار')}</div>
          <div class="receipt-sub">${e(settings.ownerName || 'إدارة العقارات')}</div>
        </div>
      </div>
      <div style="text-align:left">
        <div class="receipt-title">سند استلام دفعة إيجار</div>
        <div class="receipt-sub">رقم ${e(receiptNo)} · ${e(issued)}</div>
      </div>
    </div>

    <div class="receipt-grid">
      <div class="receipt-row"><span>المستأجر</span><b>${e(tenant.name)}</b></div>
      <div class="receipt-row"><span>العقار</span><b>${e(property.name || '—')}</b></div>
      <div class="receipt-row"><span>الوحدة</span><b>${e(formatUnitLabel(tenant.unit, property) || '—')}</b></div>
      <div class="receipt-row"><span>عن شهر</span><b>${e(monthLabel(payment.period))}</b></div>
      <div class="receipt-row"><span>طريقة السداد</span><b>${e(payment.method || '—')}</b></div>
      <div class="receipt-row"><span>المرجع / الإيصال</span><b>${e(payment.ref || '—')}</b></div>
      <div class="receipt-row"><span>تاريخ السداد</span><b>${e(dateLabel(payment.paidAt))}</b></div>
      <div class="receipt-row"><span>الإيجار الشهري</span><b>${e(formatMoney(tenant.rent || 0, currency))}</b></div>
    </div>

    <div class="receipt-amount">
      <div>
        <span>المبلغ المستلم</span>
        <b>${e(formatMoney(payment.amount, currency))}</b>
      </div>
      <span class="receipt-paid">${icon('check')} تم الاستلام</span>
    </div>

    <div class="receipt-summary">
      <div class="receipt-sum-cell">
        <span>المتبقي عن الشهر</span>
        <b class="${summary.remaining > 0 ? 'text-danger' : 'text-success'}">${e(formatMoney(summary.remaining || 0, currency))}</b>
      </div>
      <div class="receipt-sum-cell">
        <span>إجمالي المسدد</span>
        <b>${e(formatMoney(summary.totalPaid || 0, currency))}</b>
      </div>
      <div class="receipt-sum-cell">
        <span>المتأخرات الحالية</span>
        <b class="${summary.arrears > 0 ? 'text-danger' : ''}">${summary.arrears > 0 ? e(formatMoney(summary.arrears, currency)) : 'لا توجد'}</b>
      </div>
      <div class="receipt-sum-cell">
        <span>الاستحقاق القادم</span>
        <b>${e(nextDue)}</b>
      </div>
    </div>

    ${payment.notes ? `<p class="receipt-note">ملاحظات: ${e(payment.notes)}</p>` : ''}
    <p class="receipt-note">يُعد هذا السند إقراراً باستلام المبلغ المذكور أعلاه عن الشهر المحدد. في حال وجود أي اختلاف يرجى التواصل مع الإدارة خلال ٣ أيام.</p>
    <p class="receipt-thanks">شكراً لكم على سدادكم والتزامكم — ${e(settings.managementName || 'الإدارة')}</p>
    <div class="receipt-sign">
      <div>توقيع المستأجر</div>
      <div>توقيع الإدارة</div>
    </div>
  </div>`;
}

export async function renderPublicReceipt(route) {
  let data;
  let message = '';
  try {
    data = await loadReceiptData(route.payload);
  } catch (err) {
    console.warn('receipt load failed', err);
    message = err?.message || 'تعذر تحميل السند. تأكد من اكتمال الرابط أو اطلب من الإدارة إرساله مرة أخرى.';
    return {
      html: `<div class="public-page">
        <header class="public-top">${brandLockup('سند استلام دفعة')}</header>
        <main class="public-main">
          <div class="card" style="margin-top:40px">
            <div class="empty">
              <div class="empty-icon">${icon('receipt')}</div>
              <h3>تعذر عرض السند</h3>
              <p>${e(message)}</p>
              <p class="small muted">تأكد من فتح الرابط كاملاً ووجود اتصال بالإنترنت، أو اطلب من الإدارة إرسال السند من جديد.</p>
            </div>
          </div>
        </main>
      </div>`,
      bind: null,
    };
  }

  const html = `<div class="public-page">
    <header class="public-top">
      ${brandLockup('سند استلام دفعة إيجار')}
      ${badge('سند إلكتروني', 'success', true)}
    </header>
    <main class="public-main">
      <div class="card receipt-public-card">${renderReceiptSheet(data)}</div>
      <div class="public-actions receipt-public-actions">
        <span class="small muted">صادر من ${e(data.settings.managementName || 'إدارة عقار')}</span>
        <button class="btn btn-primary" type="button" data-receipt-print>${icon('printer')} طباعة / حفظ PDF</button>
      </div>
      <footer class="public-foot">
        <p>سند إلكتروني صادر من <strong>${e(data.settings.managementName || 'إدارة عقار')}</strong> — عقار</p>
        <p>يمكنك حفظ هذا السند أو طباعته، وهو يخص الدفعة المذكورة أعلاه فقط.</p>
      </footer>
    </main>
  </div>`;

  return {
    html,
    bind(root) {
      const button = root.querySelector('[data-receipt-print]');
      if (!button) return;
      button.addEventListener('click', () => {
        const sheet = root.querySelector('.receipt-sheet');
        if (sheet) printHTML(sheet.outerHTML);
      });
    },
  };
}
