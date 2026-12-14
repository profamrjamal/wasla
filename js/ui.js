// Shared UI helpers: icons, element builder, toasts, modals, top bar, permission flows.
import { t } from './i18n.js';
import { flag } from './store.js';

const P = (d) => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;

export const icons = {
  back: P('<path d="M15 18l-6-6 6-6"/>'),
  home: P('<path d="M3 11l9-8 9 8"/><path d="M5 10v10h5v-6h4v6h5V10"/>'),
  settings: P('<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/>'),
  hand: P('<path d="M18 11V6a2 2 0 0 0-4 0v5"/><path d="M14 10V4a2 2 0 0 0-4 0v6"/><path d="M10 10.5V6a2 2 0 0 0-4 0v8"/><path d="M18 8a2 2 0 1 1 4 0v6a8 8 0 0 1-8 8h-2c-2.8 0-4.5-.9-5.9-2.4L3.3 16.8a2 2 0 0 1 2.8-2.8L8 16"/>'),
  speaker: P('<path d="M11 5L6 9H2v6h4l5 4V5z"/><path d="M15.5 8.5a5 5 0 0 1 0 7"/><path d="M19 5a10 10 0 0 1 0 14"/>'),
  mic: P('<rect x="9" y="2" width="6" height="12" rx="3"/><path d="M5 10a7 7 0 0 0 14 0"/><path d="M12 17v4"/><path d="M8 21h8"/>'),
  text: P('<path d="M4 6h16"/><path d="M4 12h16"/><path d="M4 18h10"/>'),
  signer: P('<circle cx="12" cy="5" r="2.5"/><path d="M12 8v6"/><path d="M12 10l-5-3"/><path d="M12 10l5 2"/><path d="M9 21l3-7 3 7"/><path d="M4.5 5.5l1.5 1.5"/><path d="M19.5 10.5l-1 2"/>'),
  camera: P('<path d="M23 7l-7 5 7 5V7z"/><rect x="1" y="5" width="15" height="14" rx="2"/>'),
  play: P('<path d="M6 4l14 8-14 8V4z" fill="currentColor"/>'),
  stop: P('<rect x="6" y="6" width="12" height="12" rx="2" fill="currentColor"/>'),
  check: P('<path d="M20 6L9 17l-5-5"/>'),
  trash: P('<path d="M3 6h18"/><path d="M8 6V4h8v2"/><path d="M19 6l-1 14H6L5 6"/>'),
  copy: P('<rect x="9" y="9" width="13" height="13" rx="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/>'),
  user: P('<circle cx="12" cy="8" r="4"/><path d="M4 21a8 8 0 0 1 16 0"/>'),
  globe: P('<circle cx="12" cy="12" r="10"/><path d="M2 12h20"/><path d="M12 2a15 15 0 0 1 0 20a15 15 0 0 1 0-20z"/>'),
  heart: P('<path d="M20.8 4.6a5.5 5.5 0 0 0-7.8 0L12 5.7l-1-1.1a5.5 5.5 0 0 0-7.8 7.8l1 1.1L12 21l7.8-7.5 1-1.1a5.5 5.5 0 0 0 0-7.8z"/>'),
  shield: P('<path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/>'),
  info: P('<circle cx="12" cy="12" r="10"/><path d="M12 16v-4"/><path d="M12 8h.01"/>'),
  alert: P('<path d="M10.3 3.9L1.8 18a2 2 0 0 0 1.7 3h17a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0z"/><path d="M12 9v4"/><path d="M12 17h.01"/>'),
  plus: P('<path d="M12 5v14"/><path d="M5 12h14"/>'),
  undo: P('<path d="M9 14L4 9l5-5"/><path d="M4 9h10.5a5.5 5.5 0 0 1 0 11H11"/>'),
  download: P('<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><path d="M7 10l5 5 5-5"/><path d="M12 15V3"/>'),
  upload: P('<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><path d="M17 8l-5-5-5 5"/><path d="M12 3v12"/>'),
  refresh: P('<path d="M23 4v6h-6"/><path d="M1 20v-6h6"/><path d="M3.5 9a9 9 0 0 1 14.9-3.4L23 10M1 14l4.6 4.4A9 9 0 0 0 20.5 15"/>'),
  book: P('<path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20V3H6.5A2.5 2.5 0 0 0 4 5.5v14z"/><path d="M6.5 17A2.5 2.5 0 0 0 4 19.5 2.5 2.5 0 0 0 6.5 22H20v-5"/>'),
  access: P('<circle cx="12" cy="4" r="2"/><path d="M4 8l8 2 8-2"/><path d="M12 10v5"/><path d="M8 22l4-7 4 7"/>'),
  save: P('<path d="M19 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11l5 5v11a2 2 0 0 1-2 2z"/><path d="M17 21v-8H7v8"/><path d="M7 3v5h8"/>'),
  lock: P('<rect x="3" y="11" width="18" height="11" rx="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/>'),
};

/** Tiny element builder: h('div', {class:'x', onclick}, child, ...) */
export function h(tag, attrs = {}, ...children) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs || {})) {
    if (v === false || v == null) continue;
    if (k === 'class') el.className = v;
    else if (k === 'html') el.innerHTML = v;
    else if (k.startsWith('on') && typeof v === 'function') el.addEventListener(k.slice(2), v);
    else if (k === 'style' && typeof v === 'object') Object.assign(el.style, v);
    else el.setAttribute(k, v === true ? '' : v);
  }
  for (const c of children.flat()) {
    if (c == null || c === false) continue;
    el.append(c instanceof Node ? c : document.createTextNode(String(c)));
  }
  return el;
}

export function iconEl(name) {
  const s = document.createElement('span');
  s.style.display = 'contents';
  s.innerHTML = icons[name] || '';
  return s;
}

export function btn(label, { icon, cls = 'btn-primary', onclick, attrs = {} } = {}) {
  return h('button', { type: 'button', class: 'btn ' + cls, onclick, ...attrs }, icon ? iconEl(icon) : null, h('span', {}, label));
}

/* ---------- Toasts ---------- */
export function toast(msg, type = 'success', ms = 3200) {
  const root = document.getElementById('toasts');
  const ic = type === 'error' ? 'alert' : type === 'info' ? 'info' : 'check';
  const el = h('div', { class: 'toast ' + type, role: type === 'error' ? 'alert' : 'status' }, iconEl(ic), h('span', {}, msg));
  root.append(el);
  while (root.children.length > 3) root.firstChild.remove();
  setTimeout(() => el.remove(), ms);
}

/* ---------- Modal ---------- */
export function modal({ title, body, icon = 'info', danger = false, actions = [] }) {
  return new Promise(resolve => {
    const root = document.getElementById('modal-root');
    const prevFocus = document.activeElement;
    const close = (val) => { bd.remove(); document.removeEventListener('keydown', onKey); prevFocus?.focus?.(); resolve(val); };
    const onKey = (e) => { if (e.key === 'Escape') close(null); };
    const titleId = 'm' + Math.random().toString(36).slice(2);
    const box = h('div', { class: 'modal', role: 'dialog', 'aria-modal': 'true', 'aria-labelledby': titleId },
      h('div', { class: 'modal-icon' + (danger ? ' danger' : ''), html: icons[icon] }),
      h('h2', { id: titleId }, title),
      typeof body === 'string' ? h('p', {}, body) : body,
      h('div', { class: 'btn-row' }, actions.map(a => btn(a.label, { cls: a.cls || 'btn-primary', icon: a.icon, onclick: () => close(a.value) }))),
    );
    const bd = h('div', { class: 'modal-backdrop', onclick: (e) => { if (e.target === bd) close(null); } }, box);
    root.append(bd);
    document.addEventListener('keydown', onKey);
    box.querySelector('button')?.focus();
  });
}

export function confirmDialog(title, body, { danger = false, okLabel } = {}) {
  return modal({
    title, body, icon: danger ? 'alert' : 'info', danger,
    actions: [
      { label: okLabel || t('confirm'), value: true, cls: danger ? 'btn-danger' : 'btn-primary' },
      { label: t('cancel'), value: false, cls: 'btn-ghost' },
    ],
  }).then(v => v === true);
}

/* ---------- Top bar (Back + Home on every inner page) ---------- */
export function topbar(title, { showSettings = true } = {}) {
  return h('header', { class: 'topbar' },
    h('button', { type: 'button', class: 'icon-btn', 'aria-label': t('back'), onclick: () => window.wasla.back() },
      h('span', { class: 'flip-rtl', style: { display: 'inline-flex' }, html: icons.back }), h('span', { class: 'lbl' }, t('back'))),
    h('h1', {}, title),
    h('a', { class: 'icon-btn', href: '#/home', 'aria-label': t('home') }, iconEl('home'), h('span', { class: 'lbl' }, t('home'))),
    showSettings ? h('a', { class: 'icon-btn advanced', href: '#/settings', 'aria-label': t('settings') }, iconEl('settings')) : null,
  );
}

export function notice(type, iconName, ...content) {
  return h('div', { class: 'notice ' + type }, iconEl(iconName), h('div', {}, ...content));
}

/* ---------- Permissions ---------- */
/** Explains why the camera/mic is needed before the browser prompt (first time only). */
export async function explainPermission(kind) {
  const fl = 'explained.' + kind;
  if (flag(fl)) return true;
  let state = 'prompt';
  try { state = (await navigator.permissions.query({ name: kind })).state; } catch {}
  if (state === 'granted') { flag(fl, true); return true; }
  const isCam = kind === 'camera';
  const ok = await modal({
    title: t(isCam ? 'camWhyTitle' : 'micWhyTitle'),
    icon: isCam ? 'camera' : 'mic',
    body: h('div', {}, h('p', {}, t(isCam ? 'camWhy' : 'micWhy')), h('p', { class: 'muted' }, t(isCam ? 'camWhy2' : 'micWhy2'))),
    actions: [{ label: t('allow'), value: true, icon: 'check' }, { label: t('notNow'), value: false, cls: 'btn-ghost' }],
  });
  if (ok) flag(fl, true);
  return !!ok;
}

export function mediaErrorMessage(err, kind) {
  const name = err?.name || '';
  if (!window.isSecureContext) return t('insecure');
  if (name === 'NotAllowedError' || name === 'SecurityError') return t(kind === 'camera' ? 'camDenied' : 'micDenied');
  if (name === 'NotFoundError' || name === 'OverconstrainedError') return t(kind === 'camera' ? 'noCamera' : 'noMic');
  if (name === 'NotReadableError') return t('camInUse');
  return (err && err.message) || String(err);
}

export function deniedHelp() {
  return h('div', {},
    h('p', { style: { margin: '6px 0 4px', fontWeight: 700 } }, t('howToAllow')),
    h('ul', { style: { margin: 0, paddingInlineStart: '1.2em' } }, h('li', {}, t('howIOS')), h('li', {}, t('howChrome')), h('li', {}, t('howMac'))),
  );
}

export async function copyText(text) {
  if (!text.trim()) { toast(t('nothingToCopy'), 'error'); return; }
  try {
    await navigator.clipboard.writeText(text);
    toast(t('copied'));
  } catch {
    const ta = h('textarea', { style: { position: 'fixed', opacity: 0 } });
    ta.value = text; document.body.append(ta); ta.select();
    let ok = false; try { ok = document.execCommand('copy'); } catch {}
    ta.remove();
    toast(ok ? t('copied') : t('copyFailed'), ok ? 'success' : 'error');
  }
}
