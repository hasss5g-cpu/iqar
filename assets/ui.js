/* =====================================================================
   عقار — مكونات الواجهة المشتركة (أيقونات، نوافذ، تنبيهات، حقول)
   ===================================================================== */

import { escapeHTML as esc, initials, formatMoney } from './core.js';

const ICON_PATHS = {
  dashboard: '<rect x="3" y="3" width="7" height="9" rx="1.6"/><rect x="14" y="3" width="7" height="5" rx="1.6"/><rect x="14" y="12" width="7" height="9" rx="1.6"/><rect x="3" y="16" width="7" height="5" rx="1.6"/>',
  building: '<path d="M3 21h18M5 21V5a2 2 0 0 1 2-2h6a2 2 0 0 1 2 2v16M15 9h2a2 2 0 0 1 2 2v10"/><path d="M9 7h2M9 11h2M9 15h2"/>',
  users: '<path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M22 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75"/>',
  wallet: '<path d="M21 12V7H5a2 2 0 0 1 0-4h14v4"/><path d="M3 5v14a2 2 0 0 0 2 2h16v-5"/><path d="M18 12a2 2 0 0 0 0 4h4v-4Z"/>',
  link: '<path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71"/><path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71"/>',
  settings: '<path d="M4 21v-7M4 10V3M12 21v-9M12 8V3M20 21v-5M20 12V3"/><path d="M1 14h6M9 8h6M17 16h6"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  search: '<circle cx="11" cy="11" r="7"/><path d="m21 21-4.3-4.3"/>',
  whatsapp: '<path d="M12.04 2a9.9 9.9 0 0 0-8.46 15.06L2 22l5.06-1.53A9.9 9.9 0 1 0 12.04 2Z" fill="currentColor" stroke="none"/><path d="M8.6 7.3c.2-.45.42-.46.62-.47h.53c.17 0 .44-.06.67.5.23.58.8 1.96.87 2.1.07.14.12.3.02.48-.1.18-.15.3-.3.46-.14.16-.3.36-.43.48-.14.14-.29.29-.13.57.16.28.72 1.18 1.54 1.9 1.06.94 1.95 1.23 2.23 1.37.28.14.44.12.6-.07.17-.19.7-.82.89-1.1.19-.28.38-.23.64-.14.26.1 1.64.77 1.92.91.28.14.47.21.54.33.07.12.07.7-.16 1.37-.23.67-1.36 1.27-1.86 1.34-.5.07-1.13.1-3.6-.93-2.98-1.25-4.86-4.35-5-4.55-.15-.2-1.2-1.6-1.2-3.05 0-1.45.76-2.16 1.03-2.46Z" fill="#fff" stroke="none"/>',
  copy: '<rect x="9" y="9" width="13" height="13" rx="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/>',
  check: '<path d="M20 6 9 17l-5-5"/>',
  x: '<path d="M18 6 6 18M6 6l12 12"/>',
  edit: '<path d="M12 20h9"/><path d="M16.5 3.5a2.12 2.12 0 0 1 3 3L7 19l-4 1 1-4Z"/>',
  trash: '<path d="M3 6h18M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"/><path d="M10 11v6M14 11v6"/>',
  'chevron-right': '<path d="m9 18 6-6-6-6"/>',
  'chevron-left': '<path d="m15 18-6-6 6-6"/>',
  lock: '<rect x="3" y="11" width="18" height="11" rx="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/>',
  logout: '<path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/><path d="m16 17 5-5-5-5M21 12H9"/>',
  download: '<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4M7 10l5 5 5-5M12 15V3"/>',
  upload: '<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4M17 8l-5-5-5 5M12 3v12"/>',
  printer: '<path d="M6 9V2h12v7M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2"/><rect x="6" y="14" width="12" height="8" rx="1"/>',
  phone: '<path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72c.12.9.33 1.78.62 2.63a2 2 0 0 1-.45 2.11L8 9.73a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45c.85.29 1.73.5 2.63.62A2 2 0 0 1 22 16.92Z"/>',
  calendar: '<rect x="3" y="4" width="18" height="18" rx="2"/><path d="M16 2v4M8 2v4M3 10h18"/>',
  alert: '<path d="m21.73 18-8-14a2 2 0 0 0-3.46 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.73-3Z"/><path d="M12 9v4M12 17h.01"/>',
  clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
  chart: '<path d="M3 3v18h18"/><path d="M7 15v3M12 10v8M17 6v12"/>',
  home: '<path d="m3 10 9-7 9 7v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2Z"/><path d="M9 21v-7h6v7"/>',
  menu: '<path d="M4 6h16M4 12h16M4 18h16"/>',
  external: '<path d="M15 3h6v6M10 14 21 3"/><path d="M21 14v5a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h5"/>',
  send: '<path d="m22 2-7 20-4-9-9-4Z"/><path d="M22 2 11 13"/>',
  shield: '<path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10Z"/><path d="m9 12 2 2 4-4"/>',
  database: '<ellipse cx="12" cy="5" rx="9" ry="3"/><path d="M3 5v6c0 1.66 4 3 9 3s9-1.34 9-3V5"/><path d="M3 11v6c0 1.66 4 3 9 3s9-1.34 9-3v-6"/>',
  cloud: '<path d="M17.5 19a4.5 4.5 0 0 0 .5-8.97A6 6 0 0 0 6.2 9.4 4.5 4.5 0 0 0 7 19Z"/>',
  refresh: '<path d="M21 12a9 9 0 1 1-2.64-6.36"/><path d="M21 3v6h-6"/>',
  'cloud-off': '<path d="m2 2 20 20"/><path d="M17.5 19H7a4.5 4.5 0 0 1-.8-8.93A6 6 0 0 1 8 6.6"/><path d="M9.2 5.3A6 6 0 0 1 18 10a4.5 4.5 0 0 1 2.9 4.2"/>',
  'cloud-check': '<path d="M17.5 19H7a4.5 4.5 0 0 1-.8-8.93A6 6 0 0 1 18 10a4.5 4.5 0 0 1-.5 9Z"/><path d="m9 13 2 2 4-4"/>',
  file: '<path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8Z"/><path d="M14 2v6h6M8 13h8M8 17h5"/>',
  sparkles: '<path d="m12 3 1.9 5.1L19 10l-5.1 1.9L12 17l-1.9-5.1L5 10l5.1-1.9Z"/><path d="M19 15l.9 2.1L22 18l-2.1.9L19 21l-.9-2.1L16 18l2.1-.9Z"/>',
  'arrow-up': '<path d="M12 19V5M5 12l7-7 7 7"/>',
  'arrow-down': '<path d="M12 5v14M19 12l-7 7-7-7"/>',
  more: '<circle cx="12" cy="12" r="1"/><circle cx="19" cy="12" r="1"/><circle cx="5" cy="12" r="1"/>',
  key: '<circle cx="7.5" cy="15.5" r="4.5"/><path d="m11 12 9-9M17 6l3 3M14 9l2 2"/>',
  receipt: '<path d="M4 2v20l2-1.5L8 22l2-1.5L12 22l2-1.5L16 22l2-1.5L20 22V2l-2 1.5L16 2l-2 1.5L12 2l-2 1.5L8 2 6 3.5Z"/><path d="M8 7h8M8 11h8M8 15h5"/>',
};

export function icon(name, cls = '') {
  const path = ICON_PATHS[name] || ICON_PATHS.more;
  return `<svg class="ico ${cls}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${path}</svg>`;
}

export function brandMark(size = 44) {
  return `<span class="brand-mark" style="--mark:${size}px" aria-hidden="true">
    <svg viewBox="0 0 48 48" fill="none">
      <path d="M13 31.5V22.4L24 14l11 8.4v9.1" stroke="#fff" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round"/>
      <path d="M20 33h8" stroke="#fff" stroke-width="2.3" stroke-linecap="round"/>
      <path d="M30.5 29.2h4.2M34.7 29.2v4.4" stroke="#e7c778" stroke-width="2.3" stroke-linecap="round"/>
    </svg>
  </span>`;
}

export function brandLockup(sub = '') {
  return `<div class="brand-lockup">
    ${brandMark(42)}
    <div class="brand-text"><strong>عقار</strong>${sub ? `<span>${esc(sub)}</span>` : ''}</div>
  </div>`;
}

export function avatar(name, extra = '') {
  return `<span class="avatar ${extra}" aria-hidden="true">${esc(initials(name))}</span>`;
}

export function badge(text, tone = 'neutral', withDot = false) {
  return `<span class="badge badge-${tone}">${withDot ? '<i class="dot"></i>' : ''}${esc(text)}</span>`;
}

export function statusBadge(fin, tenant) {
  if (tenant?.status === 'ended') return badge('منتهي', 'neutral', true);
  if (fin.status === 'late') return badge('متأخر', 'danger', true);
  if (fin.status === 'due') return badge('مستحق قريباً', 'warning', true);
  return badge('منتظم', 'success', true);
}

export function money(value, currency) {
  return `<span class="money" dir="ltr">${esc(formatMoney(value, currency))}</span>`;
}

export function emptyState(iconName, title, text, actionHTML = '') {
  return `<div class="empty">
    <div class="empty-icon">${icon(iconName)}</div>
    <h3>${esc(title)}</h3>
    <p>${esc(text)}</p>
    ${actionHTML}
  </div>`;
}

/* ------------------------------ التنبيهات ------------------------------ */

export function toast(message, type = 'success', timeout = 4200) {
  const root = document.getElementById('toasts');
  if (!root) return;
  const el = document.createElement('div');
  el.className = `toast toast-${type}`;
  el.setAttribute('role', 'status');
  el.innerHTML = `<span class="toast-ico">${icon(type === 'error' ? 'alert' : type === 'info' ? 'sparkles' : 'check')}</span><span>${esc(message)}</span>`;
  root.appendChild(el);
  requestAnimationFrame(() => el.classList.add('is-in'));
  setTimeout(() => {
    el.classList.remove('is-in');
    setTimeout(() => el.remove(), 260);
  }, timeout);
}

/* ------------------------------ النوافذ ------------------------------ */

let modalCleanup = null;

export function openModal({ title = '', subtitle = '', body = '', footer = '', size = '', onMount = null, closeLabel = 'إغلاق' }) {
  const root = document.getElementById('modal-root');
  if (!root) return null;
  closeModal();
  root.innerHTML = `<div class="modal-backdrop" data-close="1"></div>
    <div class="modal ${size ? `modal-${size}` : ''}" role="dialog" aria-modal="true" aria-label="${esc(title)}">
      <header class="modal-head">
        <div><h2>${esc(title)}</h2>${subtitle ? `<p>${esc(subtitle)}</p>` : ''}</div>
        <button class="icon-btn" type="button" data-close="1" aria-label="${esc(closeLabel)}">${icon('x')}</button>
      </header>
      <div class="modal-body">${body}</div>
      ${footer ? `<footer class="modal-foot">${footer}</footer>` : ''}
    </div>`;
  document.body.classList.add('modal-open');
  const modal = root.querySelector('.modal');
  root.querySelectorAll('[data-close="1"]').forEach((el) => el.addEventListener('click', closeModal));
  requestAnimationFrame(() => root.classList.add('is-open'));
  const onKey = (ev) => {
    if (ev.key === 'Escape') closeModal();
    if (ev.key === 'Tab' && modal) trapFocus(ev, modal);
  };
  document.addEventListener('keydown', onKey);
  modalCleanup = () => {
    document.removeEventListener('keydown', onKey);
    document.body.classList.remove('modal-open');
  };
  if (typeof onMount === 'function' && modal) onMount(modal);
  const first = modal?.querySelector('input:not([type=hidden]), select, textarea, button');
  if (first) setTimeout(() => first.focus({ preventScroll: true }), 60);
  return modal;
}

function trapFocus(ev, container) {
  const nodes = [...container.querySelectorAll('a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])')].filter((el) => el.offsetParent !== null);
  if (!nodes.length) return;
  const first = nodes[0];
  const last = nodes[nodes.length - 1];
  if (ev.shiftKey && document.activeElement === first) {
    ev.preventDefault();
    last.focus();
  } else if (!ev.shiftKey && document.activeElement === last) {
    ev.preventDefault();
    first.focus();
  }
}

export function closeModal() {
  const root = document.getElementById('modal-root');
  if (!root) return;
  root.classList.remove('is-open');
  root.innerHTML = '';
  if (modalCleanup) {
    modalCleanup();
    modalCleanup = null;
  }
}

export function confirmDialog({ title = 'تأكيد', message = '', confirmText = 'تأكيد', cancelText = 'إلغاء', danger = false }) {
  return new Promise((resolve) => {
    let settled = false;
    const finish = (value) => {
      if (settled) return;
      settled = true;
      closeModal();
      resolve(value);
    };
    openModal({
      title,
      body: `<p class="confirm-text">${esc(message)}</p>`,
      footer: `<button class="btn btn-ghost" type="button" data-answer="0">${esc(cancelText)}</button>
        <button class="btn ${danger ? 'btn-danger' : 'btn-primary'}" type="button" data-answer="1">${esc(confirmText)}</button>`,
      onMount(modal) {
        modal.querySelectorAll('[data-answer]').forEach((btn) =>
          btn.addEventListener('click', () => finish(btn.dataset.answer === '1'))
        );
      },
    });
  });
}

/* ------------------------------ الحقول ------------------------------ */

export function field({ label, name, type = 'text', value = '', required = false, hint = '', placeholder = '', attrs = '', span = 1 }) {
  return `<label class="field" ${span > 1 ? `style="grid-column:span ${span}"` : ''}>
    <span class="field-label">${esc(label)}${required ? '<em>*</em>' : ''}</span>
    <input class="input" type="${type}" name="${esc(name)}" value="${esc(value)}" ${placeholder ? `placeholder="${esc(placeholder)}"` : ''} ${required ? 'required' : ''} ${attrs}>
    ${hint ? `<span class="field-hint">${esc(hint)}</span>` : ''}
  </label>`;
}

export function selectField({ label, name, options = [], value = '', required = false, hint = '', span = 1, attrs = '' }) {
  return `<label class="field" ${span > 1 ? `style="grid-column:span ${span}"` : ''}>
    <span class="field-label">${esc(label)}${required ? '<em>*</em>' : ''}</span>
    <select class="input" name="${esc(name)}" ${required ? 'required' : ''} ${attrs}>
      ${options.map((o) => {
        const opt = typeof o === 'string' ? { value: o, label: o } : o;
        return `<option value="${esc(opt.value)}" ${String(opt.value) === String(value) ? 'selected' : ''}>${esc(opt.label)}</option>`;
      }).join('')}
    </select>
    ${hint ? `<span class="field-hint">${esc(hint)}</span>` : ''}
  </label>`;
}

export function textareaField({ label, name, value = '', rows = 3, hint = '', span = 1, placeholder = '' }) {
  return `<label class="field" ${span > 1 ? `style="grid-column:span ${span}"` : ''}>
    <span class="field-label">${esc(label)}</span>
    <textarea class="input textarea" name="${esc(name)}" rows="${rows}" ${placeholder ? `placeholder="${esc(placeholder)}"` : ''}>${esc(value)}</textarea>
    ${hint ? `<span class="field-hint">${esc(hint)}</span>` : ''}
  </label>`;
}

export function formToObject(form) {
  const out = {};
  const data = new FormData(form);
  for (const [key, value] of data.entries()) out[key] = typeof value === 'string' ? value.trim() : value;
  return out;
}

/* ------------------------------ ملفات ------------------------------ */

export function copyText(text) {
  const value = String(text || '');
  if (!value) return Promise.resolve(false);
  if (navigator.clipboard && window.isSecureContext) {
    return navigator.clipboard.writeText(value).then(() => true).catch(() => fallbackCopy(value));
  }
  return Promise.resolve(fallbackCopy(value));
}

function fallbackCopy(value) {
  try {
    const ta = document.createElement('textarea');
    ta.value = value;
    ta.setAttribute('readonly', '');
    ta.style.position = 'fixed';
    ta.style.opacity = '0';
    document.body.appendChild(ta);
    ta.select();
    const ok = document.execCommand('copy');
    ta.remove();
    return ok;
  } catch {
    return false;
  }
}

export function downloadFile(filename, content, mime = 'application/json') {
  const blob = new Blob([content], { type: `${mime};charset=utf-8` });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1200);
}

export function printHTML(html) {
  let area = document.getElementById('print-area');
  if (!area) {
    area = document.createElement('div');
    area.id = 'print-area';
    document.body.appendChild(area);
  }
  area.innerHTML = html;
  const cleanup = () => {
    area.innerHTML = '';
    window.removeEventListener('afterprint', cleanup);
  };
  window.addEventListener('afterprint', cleanup);
  setTimeout(() => {
    window.print();
    setTimeout(cleanup, 600);
  }, 60);
}

export function readFileText(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(reader.error || new Error('تعذر قراءة الملف'));
    reader.readAsText(file, 'utf-8');
  });
}

export function debounce(fn, wait = 180) {
  let timer = null;
  return (...args) => {
    clearTimeout(timer);
    timer = setTimeout(() => fn(...args), wait);
  };
}
