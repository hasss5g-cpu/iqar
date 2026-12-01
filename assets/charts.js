/* =====================================================================
   عقار — رسوم بيانية SVG خفيفة بدون أي مكتبات خارجية
   ===================================================================== */

import { escapeHTML as esc, formatMoney, formatPercent, formatNumber } from './core.js';

function niceMax(value) {
  if (!Number.isFinite(value) || value <= 0) return 1000;
  const exp = Math.pow(10, Math.floor(Math.log10(value)));
  const f = value / exp;
  const steps = [1, 1.5, 2, 2.5, 3, 4, 5, 6, 8, 10];
  const nf = steps.find((s) => f <= s) || 10;
  return nf * exp;
}

function axisLabel(value) {
  if (value >= 1000000) return `${formatNumber(value / 1000000)} مليون`;
  if (value >= 1000) return `${formatNumber(value / 1000)} ألف`;
  return formatNumber(value);
}

/**
 * رسم أعمدة مجمّع: المطلوب مقابل المحصّل
 * data: [{ label, fullLabel, expected, collected }]
 */
export function barChart(data, opts = {}) {
  const { currency = 'SAR', showLegend = true, compact = false } = opts;
  if (!Array.isArray(data) || !data.length) {
    return `<div class="chart-empty">لا توجد بيانات كافية لعرض الرسم البياني بعد.</div>`;
  }
  const W = compact ? 440 : 800;
  const H = compact ? 228 : opts.height || 300;
  const pad = compact ? { top: 18, right: 48, bottom: 34, left: 8 } : { top: 24, right: 66, bottom: 40, left: 12 };
  const plotW = W - pad.left - pad.right;
  const plotH = H - pad.top - pad.bottom;
  const maxValue = niceMax(Math.max(...data.map((d) => Math.max(d.expected || 0, d.collected || 0))));
  const groupW = plotW / data.length;
  const barW = compact ? Math.max(6, Math.min(16, groupW * 0.28)) : Math.max(7, Math.min(22, groupW * 0.27));
  const gap = Math.max(2, Math.min(6, groupW * 0.05));
  const ticks = 4;

  const grid = [];
  for (let i = 0; i <= ticks; i++) {
    const value = (maxValue / ticks) * i;
    const y = pad.top + plotH - (value / maxValue) * plotH;
    grid.push(`<line x1="${pad.left}" y1="${y.toFixed(1)}" x2="${W - pad.right}" y2="${y.toFixed(1)}" class="grid-line"/>`);
    grid.push(`<text x="${W - pad.right + 8}" y="${(y + 3.5).toFixed(1)}" class="axis-text" text-anchor="start">${esc(axisLabel(value))}</text>`);
  }

  const bars = [];
  const labels = [];
  data.forEach((d, i) => {
    const cx = pad.left + groupW * (i + 0.5);
    const expectedH = ((d.expected || 0) / maxValue) * plotH;
    const collectedH = ((d.collected || 0) / maxValue) * plotH;
    const baseY = pad.top + plotH;
    const xExpected = cx - barW - gap / 2;
    const xCollected = cx + gap / 2;
    bars.push(`<rect x="${xExpected.toFixed(1)}" y="${(baseY - expectedH).toFixed(1)}" width="${barW.toFixed(1)}" height="${Math.max(expectedH, 1).toFixed(1)}" rx="2.5" class="bar bar-expected"><title>${esc(d.fullLabel || d.label)} — المطلوب: ${esc(formatMoney(d.expected, currency))}</title></rect>`);
    bars.push(`<rect x="${xCollected.toFixed(1)}" y="${(baseY - collectedH).toFixed(1)}" width="${barW.toFixed(1)}" height="${Math.max(collectedH, 1).toFixed(1)}" rx="2.5" class="bar bar-collected"><title>${esc(d.fullLabel || d.label)} — المحصّل: ${esc(formatMoney(d.collected, currency))}</title></rect>`);
    if (collectedH > 0 && data.length <= 7) {
      bars.push(`<text x="${(cx + gap / 2 + barW / 2).toFixed(1)}" y="${(baseY - collectedH - 6).toFixed(1)}" class="bar-value" text-anchor="middle">${esc(formatNumber(d.collected))}</text>`);
    }
    if (data.length > 1 && i % (data.length > 8 ? 1 : 1) === 0) {
      labels.push(`<text x="${cx.toFixed(1)}" y="${H - 14}" class="axis-text ${i === data.length - 1 ? 'is-current' : ''}" text-anchor="middle">${esc(d.label)}</text>`);
    }
  });

  const svg = `<svg class="chart-svg ${compact ? 'chart-compact' : ''}" viewBox="0 0 ${W} ${H}" role="img" aria-label="رسم بياني للمبالغ المطلوبة والمحصّلة" preserveAspectRatio="xMidYMid meet">
    ${grid.join('')}
    <line x1="${pad.left}" y1="${pad.top + plotH}" x2="${W - pad.right}" y2="${pad.top + plotH}" class="axis-line"/>
    ${bars.join('')}
    ${labels.join('')}
  </svg>`;

  const legend = showLegend
    ? `<div class="chart-legend">
        <span><i class="swatch swatch-expected"></i>المطلوب</span>
        <span><i class="swatch swatch-collected"></i>المحصّل</span>
      </div>`
    : '';

  return `<div class="chart-box">${legend}${svg}</div>`;
}

/**
 * عدّاد دائري لنسبة مئوية
 */
export function gauge({ ratio = 0, caption = '', valueText = '', sub = '', tone = 'success', size = 210 }) {
  const r = 78;
  const stroke = 16;
  const cx = 110;
  const cy = 110;
  const circumference = 2 * Math.PI * r;
  const safe = Math.max(0, Math.min(1, Number(ratio) || 0));
  const dash = circumference * safe;
  const percent = valueText || formatPercent(safe);
  return `<div class="gauge gauge-${tone}" style="--gauge-size:${size}px">
    <svg viewBox="0 0 220 220" role="img" aria-label="${esc(caption)} ${esc(percent)}">
      <circle cx="${cx}" cy="${cy}" r="${r}" class="gauge-track" stroke-width="${stroke}"/>
      <circle cx="${cx}" cy="${cy}" r="${r}" class="gauge-value" stroke-width="${stroke}"
        stroke-dasharray="${dash.toFixed(2)} ${circumference.toFixed(2)}" stroke-linecap="round"
        transform="rotate(-90 ${cx} ${cy})"/>
      <text x="${cx}" y="${cy + 2}" class="gauge-percent" text-anchor="middle">${esc(percent)}</text>
      <text x="${cx}" y="${cy + 28}" class="gauge-caption" text-anchor="middle">${esc(caption)}</text>
      ${sub ? `<text x="${cx}" y="${cy + 48}" class="gauge-sub" text-anchor="middle">${esc(sub)}</text>` : ''}
    </svg>
  </div>`;
}

/**
 * مقياس أفقي صغير (للبطاقات)
 */
export function progressBar(ratio, tone = 'success') {
  const safe = Math.max(0, Math.min(1, Number(ratio) || 0));
  return `<div class="progress progress-${tone}" role="progressbar" aria-valuenow="${Math.round(safe * 100)}" aria-valuemin="0" aria-valuemax="100"><span style="width:${(safe * 100).toFixed(1)}%"></span></div>`;
}

export function miniLegend(items) {
  return `<div class="mini-legend">${items
    .map((it) => `<span><i class="dot" style="background:${it.color}"></i>${esc(it.label)} <b>${esc(String(it.value))}</b></span>`)
    .join('')}</div>`;
}
